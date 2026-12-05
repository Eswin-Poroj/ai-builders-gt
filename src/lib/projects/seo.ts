import type { Metadata } from "next"
import { projectsLaunch } from "@/content/projects"
import { SITE_URL } from "@/lib/site"

/** Metadata común; noindex hasta el lanzamiento (projectsLaunch.navVisible). */
export function projectsMetadata(input: {
  title: string
  description: string
  path: string
}): Metadata {
  const url = `${SITE_URL}${input.path}`
  return {
    title: input.title,
    description: input.description,
    alternates: { canonical: url },
    robots: projectsLaunch.navVisible ? undefined : { index: false, follow: false },
    openGraph: {
      title: input.title,
      description: input.description,
      url,
      siteName: "AI Builders GT",
      locale: "es_GT",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: input.title,
      description: input.description,
    },
  }
}
