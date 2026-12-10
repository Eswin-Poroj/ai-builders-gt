import type { LinkKind, ProjectStage } from "@/lib/projects/validate"
import type { Topic } from "@/lib/topics"

export type BuilderLinkKind = LinkKind | "x" | "instagram"
export type BuilderLinks = Partial<Record<BuilderLinkKind, string>>

export type ProjectBuilderRef = {
  handle: string
  name: string
  role: string | null
  headline: string | null
}

export type ProjectSummary = {
  slug: string
  title: string
  oneLiner: string
  stage: ProjectStage
  topics: Topic[]
  models: string[]
  coverUrl: string | null
  featured: boolean
  builders: ProjectBuilderRef[]
}

export type ProjectDetail = ProjectSummary & {
  problem: string
  stack: string[]
  repoUrl: string | null
  demoUrl: string | null
  videoUrl: string | null
  pressUrl: string | null
  editionSlug: string | null
  publishedAt: string | null
}

export type BuilderProfile = {
  handle: string
  name: string
  headline: string | null
  location: string | null
  bio: string | null
  avatarUrl: string | null
  links: BuilderLinks
  projects: ProjectSummary[]
}
