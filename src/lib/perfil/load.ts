import "server-only"
import { redirect } from "next/navigation"
import { cache } from "react"
import type { Invite } from "@/components/auth/invites-list"
import type { MyProject } from "@/components/auth/my-projects-list"
import type { SupabaseServer } from "@/lib/actions/rpc"
import { ENTRY_ERROR, entrarErrorPath } from "@/lib/auth/entry"
import { requireUser } from "@/lib/auth/session"
import { avatarUrl } from "@/lib/builders/avatar"
import { parseBooks, type Book } from "@/lib/builders/books"
import { linkList, parseLinks, type ProfileLinks } from "@/lib/builders/links"
import { PERFIL_PATH, profileChecklist } from "@/lib/perfil/sections"
import { rejectionNote } from "@/lib/projects/review-note"
import { getSupabasePublicEnv } from "@/lib/supabase/env"
import { BUILDER_STATUS, MEMBER_STATUS, PROJECT_STATUS, isProjectStatus } from "@/lib/status"
import { isTopic, type Topic } from "@/lib/topics"

type Row = {
  id: string
  handle: string
  display_name: string
  headline: string | null
  location: string | null
  bio: string | null
  topics: string[] | null
  books: unknown
  links: unknown
  avatar_path: string | null
}

/** Lo que devuelve get_my_settings(). */
export type Settings = {
  email: string | null
  whatsapp: string | null
  linkedin_url: string | null
  share_email: boolean
  share_whatsapp: boolean
  share_linkedin: boolean
  notify_offers: boolean
  notify_comments: boolean
  notify_invites: boolean
}

export type PerfilProfile = {
  id: string
  handle: string
  name: string
  headline: string
  location: string
  bio: string
  topics: Topic[]
  books: Book[]
  links: ProfileLinks
  avatarPath: string
  avatarUrl: string
}

export type PerfilData = {
  userId: string
  email: string
  profile: PerfilProfile
  /** null si no se pudieron leer (la sección lo dice; el resto del perfil sigue). */
  settings: Settings | null
  invites: Invite[]
  /** null si la lectura falla. */
  projects: MyProject[] | null
  checklist: ReturnType<typeof profileChecklist>
}

type MemberRow = { projects: { slug: string; title: string; status: string; submitted_at: string | null } | null }

/**
 * Proyectos donde la persona es miembro aceptado, también los que están en
 * revisión: RLS (`projects_member_read`) deja leer los propios y nada ajeno.
 */
async function loadMyProjects(supabase: SupabaseServer, builderId: string): Promise<MyProject[] | null> {
  try {
    const [{ data, error }, notes] = await Promise.all([
      supabase
        .from("project_builders")
        .select("projects!inner ( slug, title, status, submitted_at )")
        .eq("builder_id", builderId)
        .eq("status", MEMBER_STATUS.accepted),
      // El motivo de los rechazados. Si falla, la lista sale igual, sin motivos.
      supabase.rpc("my_rejection_notes"),
    ])
    if (error) {
      console.error("[perfil] leer mis proyectos falló", error.code)
      return null
    }
    const noteMap = notes.error ? null : notes.data
    return ((data ?? []) as unknown as MemberRow[])
      .map((r) => r.projects)
      .filter((p): p is NonNullable<MemberRow["projects"]> => p !== null)
      .sort((a, b) => (b.submitted_at ?? "").localeCompare(a.submitted_at ?? ""))
      .flatMap((p): MyProject[] =>
        isProjectStatus(p.status)
          ? [{ slug: p.slug, title: p.title, status: p.status, note: p.status === PROJECT_STATUS.rejected ? rejectionNote(noteMap, p.slug) : null }]
          : [],
      )
  } catch {
    return null
  }
}

/**
 * Todo lo que /perfil y sus secciones muestran, una vez por pedido (el layout y
 * la página lo comparten con `cache`). Sin sesión manda a /entrar; un perfil
 * pending a /bienvenida; uno oculto a /entrar con su aviso. null si la lectura
 * falla (la página muestra "No pudimos abrir tu perfil").
 */
export const loadPerfil = cache(async (): Promise<PerfilData | null> => {
  const { supabase, user } = await requireUser(PERFIL_PATH)

  // Una sesión puede existir sin fila de builder: link_or_create_profile es idempotente.
  let handle: string
  let status: string
  try {
    const { data, error } = await supabase.rpc("link_or_create_profile")
    const out = data as { handle?: string; status?: string } | null
    if (error || !out?.handle || !out.status) return null
    handle = out.handle
    status = out.status
  } catch {
    return null
  }
  if (status === BUILDER_STATUS.pending) redirect(`/bienvenida?next=${encodeURIComponent(PERFIL_PATH)}`)
  if (status === BUILDER_STATUS.hidden) redirect(entrarErrorPath(ENTRY_ERROR.hidden))

  let row: Row | null = null
  let settings: Settings | null = null
  let invites: Invite[] = []
  try {
    const [rowRes, settingsRes, invitesRes] = await Promise.all([
      supabase
        .from("builders")
        .select("id, handle, display_name, headline, location, bio, topics, books, links, avatar_path")
        .eq("handle", handle)
        .maybeSingle(),
      supabase.rpc("get_my_settings"),
      supabase.rpc("my_invites"),
    ])
    row = (rowRes.data as Row | null) ?? null
    settings = settingsRes.error ? null : (settingsRes.data as Settings | null)
    invites = invitesRes.error || !Array.isArray(invitesRes.data) ? [] : (invitesRes.data as Invite[])
  } catch {
    return null
  }
  if (!row) return null

  const projects = await loadMyProjects(supabase, row.id)
  const { url } = getSupabasePublicEnv()
  const profile: PerfilProfile = {
    id: row.id,
    handle: row.handle,
    name: row.display_name ?? "",
    headline: row.headline ?? "",
    location: row.location ?? "",
    bio: row.bio ?? "",
    topics: (row.topics ?? []).filter(isTopic),
    books: parseBooks(row.books),
    links: parseLinks(row.links),
    avatarPath: row.avatar_path ?? "",
    avatarUrl: avatarUrl(row.avatar_path, url) ?? "",
  }

  return {
    userId: user.id,
    email: settings?.email ?? user.email ?? "",
    profile,
    settings,
    invites,
    projects,
    checklist: profileChecklist({
      hasPhoto: Boolean(profile.avatarPath),
      name: profile.name,
      headline: profile.headline,
      location: profile.location,
      bio: profile.bio,
      topics: profile.topics.length,
      books: profile.books.length,
      links: linkList(profile.links).length,
    }),
  }
})
