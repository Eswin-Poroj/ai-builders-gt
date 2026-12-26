import "server-only"
import { unstable_cache } from "next/cache"
import type { ProjectStats } from "@/lib/interaction/rules"
import { PHASE_PRODUCTION_BUILD } from "next/constants"
import { avatarUrl } from "@/lib/builders/avatar"
import { parseBooks } from "@/lib/builders/books"
import { parseLinks } from "@/lib/builders/links"
import { PROJECTS_BUCKET, PROJECTS_TAG } from "@/lib/projects/constants"
import type {
  BuilderProfile,
  ProjectBuilderRef,
  ProjectDetail,
  ProjectSummary,
} from "@/lib/projects/types"
import type { ProjectStage } from "@/lib/projects/validate"
import { getSupabasePublicEnv } from "@/lib/supabase/env"
import { createPublicClient, publicStorageUrl } from "@/lib/supabase/public"
import { NEED_STATUS, PROJECT_STATUS } from "@/lib/status"
import { isTopic } from "@/lib/topics"

const CACHE = { tags: [PROJECTS_TAG], revalidate: 3600 }

// Columnas que anon puede leer (ver grants de la migración). Nunca "*" en builders.
const BUILDER_REF = "handle, display_name, headline"
const PROJECT_SUMMARY = `slug, title, one_liner, stage, topics, models, cover_path, featured, published_at,
  project_builders ( position, role, builders ( ${BUILDER_REF} ) ),
  project_needs ( title, detail, status, position )`

type RawBuilderRef = { handle: string; display_name: string; headline: string | null }

type RawProjectBuilder = {
  position: number
  role: string | null
  builders: RawBuilderRef | null
}

type RawNeed = { title: string; detail: string | null; status: string; position: number }

type RawProject = {
  slug: string
  title: string
  one_liner: string
  stage: ProjectStage
  topics: string[] | null
  models: string[] | null
  cover_path: string | null
  featured: boolean
  published_at: string | null
  project_builders: RawProjectBuilder[] | null
  project_needs: RawNeed[] | null
  problem?: string
  stack?: string[] | null
  repo_url?: string | null
  demo_url?: string | null
  video_url?: string | null
  press_url?: string | null
  edition_slug?: string | null
}

type RawBuilder = {
  handle: string
  display_name: string
  headline: string | null
  location: string | null
  bio: string | null
  avatar_path: string | null
  links: unknown
  topics: string[] | null
  books: unknown
  speaker_key: string | null
  builder_milestones: { happened_on: string; label: string; source: string }[] | null
  project_builders: { projects: RawProject | null }[] | null
}

function toBuilders(rows: RawProjectBuilder[] | null): ProjectBuilderRef[] {
  return (rows ?? [])
    .filter((row) => row.builders)
    .sort((a, b) => a.position - b.position)
    .map((row) => ({
      handle: row.builders!.handle,
      name: row.builders!.display_name,
      headline: row.builders!.headline,
      role: row.role,
    }))
}

/** Solo las búsquedas abiertas, en el orden que les dio el equipo. */
function openNeeds(rows: RawNeed[] | null): { title: string; detail: string | null }[] {
  return (rows ?? [])
    .filter((need) => need.status === NEED_STATUS.open)
    .sort((a, b) => a.position - b.position)
    .map((need) => ({ title: need.title, detail: need.detail }))
}

function toSummary(row: RawProject): ProjectSummary {
  return {
    slug: row.slug,
    title: row.title,
    oneLiner: row.one_liner,
    stage: row.stage,
    topics: (row.topics ?? []).filter(isTopic),
    models: row.models ?? [],
    coverUrl: publicStorageUrl(PROJECTS_BUCKET, row.cover_path),
    featured: row.featured,
    builders: toBuilders(row.project_builders),
    needs: openNeeds(row.project_needs).map(({ title }) => ({ title })),
  }
}

function byFeaturedThenRecent(a: RawProject, b: RawProject) {
  if (a.featured !== b.featured) return a.featured ? -1 : 1
  return (b.published_at ?? "").localeCompare(a.published_at ?? "")
}

/**
 * En `next build` una base sin la migración (o sin variables de entorno) no
 * debe romper el deploy: se devuelve vacío y se registra. En runtime se lanza,
 * así ISR conserva la última versión buena en vez de cachear una página vacía.
 */
async function guard<T>(label: string, empty: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run()
  } catch (error) {
    if (process.env.NEXT_PHASE === PHASE_PRODUCTION_BUILD) {
      console.error(`[proyectos] ${label} falló durante el build; se usa vacío.`, error)
      return empty
    }
    throw error
  }
}

const fetchProjects = unstable_cache(
  async (): Promise<ProjectSummary[]> => {
    const { data, error } = await createPublicClient()
      .from("projects")
      .select(PROJECT_SUMMARY)
      .eq("status", PROJECT_STATUS.published)
    if (error) throw new Error(error.message)
    return ((data ?? []) as unknown as RawProject[]).sort(byFeaturedThenRecent).map(toSummary)
  },
  ["projects:list"],
  CACHE,
)

const fetchProject = unstable_cache(
  async (slug: string): Promise<ProjectDetail | null> => {
    const { data, error } = await createPublicClient()
      .from("projects")
      .select(
        `${PROJECT_SUMMARY}, problem, stack, repo_url, demo_url, video_url, press_url, edition_slug`,
      )
      .eq("status", PROJECT_STATUS.published)
      .eq("slug", slug)
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return null
    const row = data as unknown as RawProject
    return {
      ...toSummary(row),
      needs: openNeeds(row.project_needs),
      problem: row.problem ?? "",
      stack: row.stack ?? [],
      repoUrl: row.repo_url ?? null,
      demoUrl: row.demo_url ?? null,
      videoUrl: row.video_url ?? null,
      pressUrl: row.press_url ?? null,
      editionSlug: row.edition_slug ?? null,
      publishedAt: row.published_at,
    }
  },
  ["projects:detail"],
  CACHE,
)

const fetchBuilder = unstable_cache(
  async (handle: string): Promise<BuilderProfile | null> => {
    const { data, error } = await createPublicClient()
      .from("builders")
      .select(
        `handle, display_name, headline, location, bio, avatar_path, links, topics, books, speaker_key,
         builder_milestones ( happened_on, label, source ),
         project_builders ( projects ( ${PROJECT_SUMMARY} ) )`,
      )
      .eq("handle", handle)
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return null
    const row = data as unknown as RawBuilder
    const rawProjects = (row.project_builders ?? [])
      .map((link) => link.projects)
      .filter((project): project is RawProject => Boolean(project))
      .sort(byFeaturedThenRecent)
    const projects = rawProjects.map(toSummary)
    return {
      handle: row.handle,
      name: row.display_name,
      headline: row.headline,
      location: row.location,
      bio: row.bio,
      avatarUrl: avatarUrl(row.avatar_path, getSupabasePublicEnv().url),
      links: parseLinks(row.links),
      topics: (row.topics ?? []).filter(isTopic),
      books: parseBooks(row.books),
      speakerKey: row.speaker_key,
      // Los hitos de proyecto salen de los proyectos publicados, abajo.
      milestones: (row.builder_milestones ?? [])
        .filter((m) => m.source !== "project")
        .map((m) => ({ happenedOn: m.happened_on, label: m.label })),
      projectDates: rawProjects
        .filter((p) => p.published_at)
        .map((p) => ({ slug: p.slug, title: p.title, publishedAt: p.published_at as string })),
      projects,
    }
  },
  ["projects:builder"],
  CACHE,
)

const fetchBuilderHandles = unstable_cache(
  async (): Promise<string[]> => {
    const { data, error } = await createPublicClient().from("builders").select("handle")
    if (error) throw new Error(error.message)
    return ((data ?? []) as { handle: string }[]).map((row) => row.handle)
  },
  ["projects:builder-handles"],
  CACHE,
)

export const PROJECT_STATS_TAG = "project-stats"

const fetchProjectStats = unstable_cache(
  async (): Promise<Record<string, ProjectStats>> => {
    const { data, error } = await createPublicClient().from("project_stats").select("slug, probe_count, usaria_count")
    if (error) throw new Error(error.message)
    const out: Record<string, ProjectStats> = {}
    for (const row of (data ?? []) as { slug: string; probe_count: number; usaria_count: number }[]) {
      out[row.slug] = { probe: Number(row.probe_count), usaria: Number(row.usaria_count) }
    }
    return out
  },
  ["projects:stats"],
  // Los conteos no tienen webhook: se refrescan cada 10 minutos.
  { tags: [PROJECT_STATS_TAG], revalidate: 600 },
)

/** Conteos de reacciones por slug. Si la vista falta (migración pendiente) o falla, las tarjetas se ven como antes. */
export async function listProjectStats(): Promise<Record<string, ProjectStats>> {
  try {
    return await fetchProjectStats()
  } catch (error) {
    console.error("[proyectos] conteos no disponibles", error instanceof Error ? error.message : "desconocido")
    return {}
  }
}

export function listPublishedProjects() {
  return guard("listPublishedProjects", [] as ProjectSummary[], () => fetchProjects())
}

export function getPublishedProject(slug: string) {
  return guard("getPublishedProject", null, () => fetchProject(slug))
}

export function getPublishedBuilder(handle: string) {
  return guard("getPublishedBuilder", null, () => fetchBuilder(handle))
}

export function listPublishedBuilderHandles() {
  return guard("listPublishedBuilderHandles", [] as string[], () => fetchBuilderHandles())
}
