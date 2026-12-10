import type { ProjectStage } from "@/lib/projects/validate"

export const PROJECTS_PATH = "/proyectos"
export const PROJECTS_SUBMIT_PATH = "/proyectos/nuevo"
export const PROJECTS_TAG = "projects"
export const PROJECTS_BUCKET = "project-covers"

export function projectPath(slug: string) {
  return `${PROJECTS_PATH}/${slug}`
}

export function projectEditPath(slug: string) {
  return `${PROJECTS_PATH}/${slug}/editar`
}

export function builderPath(handle: string) {
  return `/builders/${handle}`
}

export const STAGE_LABEL: Record<ProjectStage, string> = {
  idea: "Idea",
  prototipo: "Prototipo",
  "en-uso": "En uso",
  negocio: "Negocio",
}

export const LINK_LABEL: Record<string, string> = {
  github: "GitHub",
  linkedin: "LinkedIn",
  website: "Sitio",
  x: "X",
  instagram: "Instagram",
}
