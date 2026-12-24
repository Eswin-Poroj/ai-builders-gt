import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { InvitesList, type Invite } from "@/components/auth/invites-list"
import { MyProjectsList, type MyProject } from "@/components/auth/my-projects-list"
import { DeleteAccountForm, ProfileForm, SettingsForm, type SettingsInitial } from "@/components/auth/profile-form"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import type { SupabaseServer } from "@/lib/actions/rpc"
import { requireUser } from "@/lib/auth/session"
import { avatarUrl } from "@/lib/builders/avatar"
import { getSupabasePublicEnv } from "@/lib/supabase/env"
import { isTopic } from "@/lib/topics"
import "@/components/auth/bienvenida.css"
import "@/components/auth/perfil.css"
import { ENTRY_ERROR, entrarErrorPath } from "@/lib/auth/entry"
import { BUILDER_STATUS, MEMBER_STATUS, isProjectStatus } from "@/lib/status"

export const metadata: Metadata = {
  title: "Mi perfil | AI Builders GT",
  robots: { index: false, follow: false },
}

type Row = {
  id: string
  handle: string
  display_name: string
  headline: string | null
  location: string | null
  bio: string | null
  topics: string[] | null
  books: string[] | null
  links: Record<string, string> | null
  avatar_path: string | null
}

type Settings = {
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

function Unavailable() {
  return (
    <div className="bv bv-center">
      <HomeNav base="/" />
      <main className="bv-main">
        <div className="bv-card bv-card-narrow">
          <h1 className="hm-serif bv-title">No pudimos abrir tu perfil</h1>
          <p className="bv-lede">Algo falló de nuestro lado. Probá de nuevo en un momento.</p>
          <Link href="/perfil" className="hm-btn hm-btn-mint">
            Reintentar
          </Link>
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}

type MemberRow = { projects: { slug: string; title: string; status: string; submitted_at: string | null } | null }

/**
 * Proyectos donde la persona es miembro aceptado, también los que están en
 * revisión: RLS (`projects_member_read`) deja leer los propios y nada ajeno.
 * null si la lectura falla (la sección no se muestra; el resto del perfil sí).
 */
async function loadMyProjects(
  supabase: SupabaseServer,
  builderId: string,
): Promise<MyProject[] | null> {
  try {
    const { data, error } = await supabase
      .from("project_builders")
      .select("projects!inner ( slug, title, status, submitted_at )")
      .eq("builder_id", builderId)
      .eq("status", MEMBER_STATUS.accepted)
    if (error) {
      console.error("[perfil] leer mis proyectos falló", error.code)
      return null
    }
    return ((data ?? []) as unknown as MemberRow[])
      .map((r) => r.projects)
      .filter((p): p is NonNullable<MemberRow["projects"]> => p !== null)
      .sort((a, b) => (b.submitted_at ?? "").localeCompare(a.submitted_at ?? ""))
      .flatMap((p): MyProject[] => (isProjectStatus(p.status) ? [{ slug: p.slug, title: p.title, status: p.status }] : []))
  } catch {
    return null
  }
}

export default async function PerfilPage() {
  const { supabase, user } = await requireUser("/perfil")

  // Una sesión puede existir sin fila de builder: link_or_create_profile es idempotente.
  let handle: string
  let status: string
  try {
    const { data, error } = await supabase.rpc("link_or_create_profile")
    const out = data as { handle?: string; status?: string } | null
    if (error || !out?.handle || !out.status) return <Unavailable />
    handle = out.handle
    status = out.status
  } catch {
    return <Unavailable />
  }
  if (status === BUILDER_STATUS.pending) redirect("/bienvenida?next=%2Fperfil")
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
    return <Unavailable />
  }
  if (!row) return <Unavailable />

  const projects = await loadMyProjects(supabase, row.id)

  const { url } = getSupabasePublicEnv()
  const links = row.links ?? {}
  const settingsInitial: SettingsInitial | null = settings
    ? {
        email: settings.email ?? user.email ?? "",
        whatsapp: settings.whatsapp ?? "",
        linkedinUrl: settings.linkedin_url ?? "",
        shareEmail: settings.share_email,
        shareWhatsapp: settings.share_whatsapp,
        shareLinkedin: settings.share_linkedin,
        notifyOffers: settings.notify_offers,
        notifyComments: settings.notify_comments,
        notifyInvites: settings.notify_invites,
      }
    : null

  return (
    <div className="bv">
      <HomeNav base="/" />
      <main className="bv-main">
        <header className="bv-head pf-head">
          <div>
            <h1 className="hm-serif bv-title">Mi perfil</h1>
            <p className="bv-lede">
              Lo que ve la comunidad de vos.{" "}
              <Link href={`/builders/${row.handle}`} className="bv-link">
                Ver mi perfil público
              </Link>
            </p>
          </div>
          <form method="post" action="/salir" className="pf-signout">
            <button type="submit" className="hm-btn hm-btn-ghost hm-btn-sm">
              Salir
            </button>
          </form>
        </header>

        <div className="pf-main">
          {invites.length > 0 ? <InvitesList invites={invites} /> : null}

          {projects ? <MyProjectsList projects={projects} /> : null}

          <ProfileForm
            userId={user.id}
            initial={{
              displayName: row.display_name ?? "",
              handle: row.handle,
              headline: row.headline ?? "",
              location: row.location ?? "",
              bio: row.bio ?? "",
              topics: (row.topics ?? []).filter(isTopic),
              books: row.books ?? [],
              github: links.github ?? "",
              linkedin: links.linkedin ?? "",
              website: links.website ?? "",
              avatarUrl: avatarUrl(row.avatar_path, url) ?? "",
            }}
          />

          {settingsInitial ? (
            <SettingsForm initial={settingsInitial} />
          ) : (
            <section id="contacto" className="bv-card pf-section">
              <h2 className="hm-serif pf-h2">Contacto y avisos</h2>
              <p className="bv-error" role="alert">
                No pudimos cargar tus contactos y avisos. Recargá la página para intentar de nuevo.
              </p>
            </section>
          )}

          <DeleteAccountForm />
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
