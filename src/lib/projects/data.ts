import "server-only"
import { unstable_cache } from "next/cache"
import { PHASE_PRODUCTION_BUILD } from "next/constants"
import { PROJECTS_BUCKET, PROJECTS_TAG } from "@/lib/projects/constants"
import type {
  BuilderLinks,
  BuilderProfile,
  ProjectBuilderRef,
  ProjectDetail,
  ProjectSummary,
} from "@/lib/projects/types"
import type { ProjectCategory, ProjectStage } from "@/lib/projects/validate"
import { avatarUrl } from "@/lib/builders/avatar"
import { getSupabasePublicEnv } from "@/lib/supabase/env"
import { createPublicClient, publicStorageUrl } from "@/lib/supabase/public"
import { PROJECT_STATUS } from "@/lib/status"

const CACHE = { tags: [PROJECTS_TAG], revalidate: 3600 }

// Columnas que anon puede leer (ver grants de la migración). Nunca "*" en builders.
const BUILDER_REF = "handle, display_name, headline"
const PROJECT_SUMMARY = `slug, title, one_liner, stage, categories, models, cover_path, featured, published_at,
  project_builders ( position, role, builders ( ${BUILDER_REF} ) )`

type RawBuilderRef = { handle: string; display_name: string; headline: string | null }

type RawProjectBuilder = {
  position: number
  role: string | null
  builders: RawBuilderRef | null
}

type RawProject = {
  slug: string
  title: string
  one_liner: string
  stage: ProjectStage
  categories: ProjectCategory[] | null
  models: string[] | null
  cover_path: string | null
  featured: boolean
  published_at: string | null
  project_builders: RawProjectBuilder[] | null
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
  links: BuilderLinks | null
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

function toSummary(row: RawProject): ProjectSummary {
  return {
    slug: row.slug,
    title: row.title,
    oneLiner: row.one_liner,
    stage: row.stage,
    categories: row.categories ?? [],
    models: row.models ?? [],
    coverUrl: publicStorageUrl(PROJECTS_BUCKET, row.cover_path),
    featured: row.featured,
    builders: toBuilders(row.project_builders),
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
        `handle, display_name, headline, location, bio, avatar_path, links,
         project_builders ( projects ( ${PROJECT_SUMMARY} ) )`,
      )
      .eq("handle", handle)
      .maybeSingle()
    if (error) throw new Error(error.message)
    if (!data) return null
    const row = data as unknown as RawBuilder
    const projects = (row.project_builders ?? [])
      .map((link) => link.projects)
      .filter((project): project is RawProject => Boolean(project))
      .sort(byFeaturedThenRecent)
      .map(toSummary)
    return {
      handle: row.handle,
      name: row.display_name,
      headline: row.headline,
      location: row.location,
      bio: row.bio,
      avatarUrl: avatarUrl(row.avatar_path, getSupabasePublicEnv().url),
      links: row.links ?? {},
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
