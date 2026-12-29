import type { MetadataRoute } from "next"
import { editionIndex, editionPath } from "@/content/edition-index"
import { LEGAL_UPDATED_ISO, PRIVACY_PATH, TERMS_PATH } from "@/content/legal"
import { buildersLaunch, projectsLaunch } from "@/content/projects"
import { getTalks } from "@/lib/charlas/luma-feed"
import { CHARLAS_PATH, talkPath } from "@/lib/charlas/pages"
import { HACKATHON_REGISTER_PATH } from "@/lib/hackathon/constants"
import { BUILDERS_PATH, PROJECTS_PATH, builderPath, projectPath } from "@/lib/projects/constants"
import { listPublishedBuilderHandles, listPublishedProjects } from "@/lib/projects/data"
import { SITE_URL } from "@/lib/site"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Proyectos y perfiles se lanzan por separado (src/content/projects.ts).
  const [projectEntries, builderEntries, talkEntries] = await Promise.all([
    projectsLaunch.navVisible ? projectsSitemap() : [],
    buildersLaunch.indexable ? buildersSitemap() : [],
    talksSitemap(),
  ])

  return [
    { url: SITE_URL, lastModified: new Date("2026-09-21") },
    ...editionIndex.map((edition) => ({
      url: `${SITE_URL}${editionPath(edition.slug)}`,
      lastModified: new Date("2026-09-21"),
    })),
    { url: `${SITE_URL}/charlas/proponer`, lastModified: new Date("2026-12-05") },
    {
      url: `${SITE_URL}${HACKATHON_REGISTER_PATH}`,
      lastModified: new Date("2026-09-19"),
    },
    { url: `${SITE_URL}${PRIVACY_PATH}`, lastModified: new Date(LEGAL_UPDATED_ISO) },
    { url: `${SITE_URL}${TERMS_PATH}`, lastModified: new Date(LEGAL_UPDATED_ISO) },
    ...talkEntries,
    ...projectEntries,
    ...builderEntries,
  ]
}

/** /charlas y una página por charla de Luma. Si Luma no responde, solo el índice. */
async function talksSitemap(): Promise<MetadataRoute.Sitemap> {
  const talks = await getTalks()
  return [
    { url: `${SITE_URL}${CHARLAS_PATH}` },
    ...talks.map((talk) => ({ url: `${SITE_URL}${talkPath(talk)}` })),
  ]
}

async function projectsSitemap(): Promise<MetadataRoute.Sitemap> {
  const projects = await listPublishedProjects()
  return [
    { url: `${SITE_URL}${PROJECTS_PATH}` },
    ...projects.map((project) => ({ url: `${SITE_URL}${projectPath(project.slug)}` })),
  ]
}

async function buildersSitemap(): Promise<MetadataRoute.Sitemap> {
  const handles = await listPublishedBuilderHandles()
  return [
    { url: `${SITE_URL}${BUILDERS_PATH}` },
    ...handles.map((handle) => ({ url: `${SITE_URL}${builderPath(handle)}` })),
  ]
}
