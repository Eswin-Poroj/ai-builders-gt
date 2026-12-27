// Los puertos del panel: lo que los casos de uso necesitan del mundo, sin
// saber quién lo hace. Los adaptadores de Supabase y de correo viven en
// infrastructure/; las pruebas usan adaptadores en memoria.
import type {
  ModerationTarget,
  ProjectDecision,
  ReportOutcome,
  ReportResolution,
  TalkDecision,
  TalkStatus,
} from "../domain/constants.ts"
import type { AdminResult } from "../domain/result.ts"
import type {
  HistoryEntry,
  Overview,
  ProjectReviewOutcome,
  QueueProject,
  Report,
  SearchResults,
  TalkProposal,
} from "../domain/types.ts"

export type OverviewPort = {
  overview(): Promise<AdminResult<Overview>>
}

export type ProjectReviewPort = {
  queue(): Promise<AdminResult<QueueProject[]>>
  review(slug: string, decision: ProjectDecision, note: string | null): Promise<AdminResult<ProjectReviewOutcome>>
}

export type NotifierPort = {
  /** El correo "Tu proyecto necesita cambios". Puede lanzar: quien llama lo absorbe. */
  projectRejected(actionId: string): Promise<void>
}

export type TalkProposalPort = {
  list(status: TalkStatus): Promise<AdminResult<TalkProposal[]>>
  decide(id: string, decision: TalkDecision, note: string | null): Promise<AdminResult<{ actionId: string; status: TalkStatus }>>
}

export type ReportPort = {
  list(open: boolean): Promise<AdminResult<Report[]>>
  resolve(id: string, resolution: ReportResolution): Promise<AdminResult<{ actionId: string; resolution: ReportOutcome | null }>>
}

export type ModerationPort = {
  search(query: string): Promise<AdminResult<SearchResults>>
  moderate(type: ModerationTarget, id: string, visible: boolean): Promise<AdminResult<{ actionId: string; status: string }>>
}

export type HistoryPort = {
  history(limit: number): Promise<AdminResult<HistoryEntry[]>>
}
