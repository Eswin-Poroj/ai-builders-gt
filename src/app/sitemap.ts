import type { MetadataRoute } from "next"
import { editionIndex, editionPath } from "@/content/edition-index"
import { LEGAL_UPDATED_ISO, PRIVACY_PATH, TERMS_PATH } from "@/content/legal"
import { projectsLaunch } from "@/content/projects"
import { HACKATHON_REGISTER_PATH } from "@/lib/hackathon/constants"
import { PROJECTS_PATH, builderPath, projectPath } from "@/lib/projects/constants"
import { listPublishedBuilderHandles, listPublishedProjects } from "@/lib/projects/data"
import { SITE_URL } from "@/lib/site"

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const projectEntries: MetadataRoute.Sitemap = projectsLaunch.navVisible
    ? await projectsSitemap()
    : []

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
    ...projectEntries,
  ]
}

async function projectsSitemap(): Promise<MetadataRoute.Sitemap> {
  const [projects, handles] = await Promise.all([
    listPublishedProjects(),
    listPublishedBuilderHandles(),
  ])
  return [
    { url: `${SITE_URL}${PROJECTS_PATH}` },
    ...projects.map((project) => ({ url: `${SITE_URL}${projectPath(project.slug)}` })),
    ...handles.map((handle) => ({ url: `${SITE_URL}${builderPath(handle)}` })),
  ]
}
