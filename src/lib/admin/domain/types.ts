import type { ProjectStatus } from "../../status.ts"

/** Lo que muestra el inicio del panel. */
export type Overview = {
  projectsPending: number
  talksNew: number
  reportsOpen: number
  emailsToday: number
  emailCap: number
  /** ISO, o null si todavía no se decidió nada. */
  lastDecisionAt: string | null
}

export type TeamMember = { name: string; handle: string }

/** Un proyecto en revisión, con todo lo necesario para decidir. */
export type QueueProject = {
  id: string
  slug: string
  title: string
  oneLiner: string
  problem: string
  stage: string
  links: { repo: string | null; demo: string | null; video: string | null; press: string | null }
  submittedAt: string
  needs: string[]
  team: TeamMember[]
  /** Quien lo creó no tiene otro proyecto publicado. */
  firstProject: boolean
}

export type ProjectReviewOutcome = { actionId: string; status: ProjectStatus }
