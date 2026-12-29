import "server-only"
import { unstable_cache } from "next/cache"
import { PHASE_PRODUCTION_BUILD } from "next/constants"
import { avatarUrl } from "@/lib/builders/avatar"
import { rankForSky, SKY_SLOTS } from "@/lib/builders/constellation"
import type { Builder, BuilderCard, BuilderRow } from "@/lib/builders/types"
import { gtDateKey, longDateLabel, pastSpeakers, type Talk } from "@/lib/charlas/feed"
import { parseBooks } from "@/lib/builders/books"
import { linkList, parseLinks } from "@/lib/builders/links"
import { PROJECTS_TAG, projectPath } from "@/lib/projects/constants"
import { createPublicClient } from "@/lib/supabase/public"
import { getSupabasePublicEnv } from "@/lib/supabase/env"
import { BUILDER_STATUS, PROJECT_STATUS } from "@/lib/status"

const CACHE = { tags: [PROJECTS_TAG], revalidate: 3600 }

// Columnas que anon puede leer (ver grants de la migración). Nunca "*" ni auth_user_id.
const CARD_COLUMNS = "id, handle, display_name, headline, avatar_path, topics, pinned_rank, last_active_at"
const SKY_COLUMNS = `${CARD_COLUMNS}, books, links, speaker_key,
  builder_milestones ( happened_on, label, source ),
  project_builders ( projects ( slug, title, one_liner, status, published_at ) )`

type RawSkyBuilder = Pick<
  BuilderRow,
  "id" | "handle" | "display_name" | "headline" | "avatar_path" | "topics" | "pinned_rank" | "last_active_at" | "books" | "links" | "speaker_key"
> & {
  builder_milestones: { happened_on: string; label: string; source: string }[] | null
  project_builders:
    | {
        projects: {
          slug: string
          title: string
          one_liner: string
          status: string
          published_at: string | null
        } | null
      }[]
    | null
}

type RawCard = Pick<
  BuilderRow,
  "id" | "handle" | "display_name" | "headline" | "avatar_path" | "topics" | "pinned_rank" | "last_active_at"
>

const EMPTY_SKY = { builders: [] as Builder[], total: 0 }

/**
 * Misma forma que `guard` de projects/data.ts: en `next build` una base vacía,
 * sin la migración o sin variables de entorno no rompe el deploy (se devuelve
 * vacío y se registra). En runtime se lanza, así ISR conserva la última
 * versión buena en vez de cachear una página vacía.
 */
async function guard<T>(label: string, empty: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) {
      console.error(`[builders] ${label} falló durante el build; se usa vacío.`, error)
      return empty
    }
    throw error
  }
}

/** Quita la hora de un timestamp o fecha: YYYY-MM-DD en Guatemala. */
function dateKeyOf(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : gtDateKey(new Date(value))
}

// Una sola lectura, sin argumentos: las charlas se mezclan afuera para que la
// llave de la caché no dependa de ellas.
const fetchSkyRows = unstable_cache(
  async (): Promise<RawSkyBuilder[]> => {
    const { data, error } = await createPublicClient()
      .from("builders")
      .select(SKY_COLUMNS)
      .eq("status", BUILDER_STATUS.published)
      // Sin foto no hay perfil público (spec §7.1): ni estrella ni cuenta en el total.
      .not("avatar_path", "is", null)
    if (error) throw new Error(error.message)
    return (data ?? []) as unknown as RawSkyBuilder[]
  },
  ["builders:sky"],
  CACHE,
)

/**
 * Hasta 24 builders (publicados y con foto) con su lugar en la constelación, y
 * cuántos hay en total.
 * Durante el build, ante cualquier error devuelve vacío para que la home
 * construya (los perfiles siguen en /builders); en runtime lanza.
 */
export function getConstellation(
  now: Date,
  talks: Talk[],
): Promise<{ builders: Builder[]; total: number }> {
  return guard("getConstellation", EMPTY_SKY, () => buildConstellation(now, talks))
}

async function buildConstellation(
  now: Date,
  talks: Talk[],
): Promise<{ builders: Builder[]; total: number }> {
  {
    const rows = await fetchSkyRows()
    const supabaseUrl = getSupabasePublicEnv().url
    const order = rankForSky(
      rows.map((r) => ({ id: r.id, pinnedRank: r.pinned_rank, lastActiveAt: r.last_active_at })),
    )
    const byId = new Map(rows.map((r) => [r.id, r]))
    const speakers = new Map(pastSpeakers(talks, now).map((s) => [s.slug, s]))

    const builders: Builder[] = []
    order.forEach((id, index) => {
      const row = byId.get(id)
      const slot = SKY_SLOTS[index]
      if (!row || !slot) return

      const steps: { date: string; what: string }[] = []
      for (const m of row.builder_milestones ?? []) {
        // Los hitos de proyecto salen de los proyectos publicados, abajo.
        if (m.source === "project") continue
        steps.push({ date: dateKeyOf(m.happened_on), what: m.label })
      }
      for (const t of (row.speaker_key ? speakers.get(row.speaker_key)?.talks : undefined) ?? []) {
        steps.push({ date: t.dateKey, what: t.topic })
      }
      const projects = (row.project_builders ?? [])
        .map((link) => link.projects)
        .filter((p): p is NonNullable<typeof p> => Boolean(p) && p!.status === PROJECT_STATUS.published)
        .sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? ""))
      for (const p of projects) {
        if (p.published_at) steps.push({ date: dateKeyOf(p.published_at), what: `Publicó ${p.title}` })
      }
      steps.sort((a, b) => a.date.localeCompare(b.date))
      const latest = projects[0]

      builders.push({
        id: row.handle,
        handle: row.handle,
        name: row.display_name,
        role: row.headline ?? "",
        tags: row.topics ?? [],
        ...slot,
        photo: avatarUrl(row.avatar_path, supabaseUrl) ?? "",
        trail: steps.map((s) => ({ when: longDateLabel(s.date), what: s.what })),
        books: parseBooks(row.books).map((b) => b.title),
        links: linkList(parseLinks(row.links)).map(({ label, href }) => ({ label, href })),
        project: latest
          ? { title: latest.title, line: latest.one_liner, href: projectPath(latest.slug) }
          : null,
      })
    })
    return { builders, total: rows.length }
  }
}

const fetchCards = unstable_cache(
  async (): Promise<BuilderCard[]> => {
    const { data, error } = await createPublicClient()
      .from("builders")
      .select(CARD_COLUMNS)
      .eq("status", BUILDER_STATUS.published)
      .not("avatar_path", "is", null)
    if (error) throw new Error(error.message)
    const url = getSupabasePublicEnv().url
    return ((data ?? []) as unknown as RawCard[])
      .sort((a, b) => {
        if ((a.pinned_rank === null) !== (b.pinned_rank === null)) return a.pinned_rank === null ? 1 : -1
        if (a.pinned_rank !== null && b.pinned_rank !== null) return a.pinned_rank - b.pinned_rank
        return b.last_active_at.localeCompare(a.last_active_at)
      })
      .map((r) => ({
        handle: r.handle,
        name: r.display_name,
        headline: r.headline,
        topics: r.topics ?? [],
        avatarUrl: avatarUrl(r.avatar_path, url),
      }))
  },
  ["builders:cards"],
  CACHE,
)

export type SpeakerProfile = { handle: string; name: string; headline: string | null; avatarUrl: string | null }

const fetchSpeakerProfiles = unstable_cache(
  async (): Promise<Record<string, SpeakerProfile>> => {
    const { data, error } = await createPublicClient()
      .from("builders")
      .select("speaker_key, handle, display_name, headline, avatar_path")
      .eq("status", BUILDER_STATUS.published)
      .not("speaker_key", "is", null)
    if (error) throw new Error(error.message)
    const url = getSupabasePublicEnv().url
    const out: Record<string, SpeakerProfile> = {}
    type Row = Pick<BuilderRow, "speaker_key" | "handle" | "display_name" | "headline" | "avatar_path">
    for (const row of (data ?? []) as Row[]) {
      if (!row.speaker_key) continue
      out[row.speaker_key] = {
        handle: row.handle,
        name: row.display_name,
        headline: row.headline,
        avatarUrl: avatarUrl(row.avatar_path, url),
      }
    }
    return out
  },
  ["builders:speaker-profiles"],
  CACHE,
)

const fetchRecordings = unstable_cache(
  async (): Promise<Record<string, string>> => {
    const { data, error } = await createPublicClient()
      .from("talk_recordings")
      .select("date_key, youtube_url")
    if (error) throw new Error(error.message)
    const out: Record<string, string> = {}
    for (const row of (data ?? []) as { date_key: string; youtube_url: string }[]) {
      out[row.date_key] = row.youtube_url
    }
    return out
  },
  ["builders:talk-recordings"],
  CACHE,
)

/** Todos los perfiles publicados con foto, para /builders. Vacío si la base no responde. */
export function listPublicBuilders(): Promise<BuilderCard[]> {
  return guard("listPublicBuilders", [] as BuilderCard[], () => fetchCards())
}

/** speaker_key → URL de foto. Vacío si la base no responde. */
export async function getSpeakerPhotoMap(): Promise<Record<string, string>> {
  const profiles = await getSpeakerProfiles()
  const out: Record<string, string> = {}
  for (const [key, profile] of Object.entries(profiles)) {
    if (profile.avatarUrl) out[key] = profile.avatarUrl
  }
  return out
}

/** speaker_key → su perfil publicado, para enlazar cada charla con quien la dio. */
export function getSpeakerProfiles(): Promise<Record<string, SpeakerProfile>> {
  return guard("getSpeakerProfiles", {} as Record<string, SpeakerProfile>, () => fetchSpeakerProfiles())
}

/** Fecha de la charla (YYYY-MM-DD) → link de YouTube. Vacío si la base no responde. */
export function getTalkRecordings(): Promise<Record<string, string>> {
  return guard("getTalkRecordings", {} as Record<string, string>, () => fetchRecordings())
}
