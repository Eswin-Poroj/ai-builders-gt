import type { ProjectStatus } from "../../status.ts"
import type { ReportOutcome, TalkStatus } from "./constants.ts"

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
  /** El nombre de quien lo creó (puede no estar en el equipo). */
  creatorName: string | null
}

export type ProjectReviewOutcome = { actionId: string; status: ProjectStatus }

/** Una propuesta de charla, con todo lo que hace falta para decidir. */
export type TalkProposal = {
  id: string
  title: string
  takeaways: string[]
  level: string
  format: string
  speakerName: string
  speakerRole: string | null
  bio: string
  profileUrl: string | null
  previousTalkUrl: string | null
  /** Ruta en el bucket privado; la URL firmada la arma la página. */
  photoPath: string | null
  /** Fechas ISO (aaaa-mm-dd). */
  preferredDates: string[]
  contact: string
  notes: string | null
  createdAt: string
  status: TalkStatus
  /** El martes asignado (YYYY-MM-DD), o null. */
  scheduledOn: string | null
  /** El usuario del perfil del speaker, si ya lo tiene. */
  builderHandle: string | null
}

export type SpeakerProfileOutcome = { actionId: string; handle: string; created: boolean; claimed: boolean }

export type ReportedComment = {
  id: string
  body: string
  status: string
  authorName: string
  authorFirstComment: boolean
}

export type Report = {
  id: string
  reason: string | null
  createdAt: string
  resolvedAt: string | null
  resolution: ReportOutcome | null
  reporterName: string | null
  /** null si el reporte es de un proyecto. */
  comment: ReportedComment | null
  project: { slug: string; title: string; status: string }
  sameTargetCount: number
}

export type SearchResults = {
  builders: { id: string; handle: string; name: string; status: string }[]
  projects: { id: string; slug: string; title: string; status: string }[]
  comments: { id: string; body: string; projectSlug: string; status: string }[]
}

export type HistoryEntry = {
  id: string
  action: string
  targetType: string
  targetId: string
  note: string | null
  createdAt: string
  adminName: string
  targetLabel: string
}
