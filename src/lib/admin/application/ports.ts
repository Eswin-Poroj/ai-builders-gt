// Los puertos del panel: lo que los casos de uso necesitan del mundo, sin
// saber quién lo hace. Los adaptadores de Supabase y de correo viven en
// infrastructure/; las pruebas usan adaptadores en memoria.
import type { ProjectDecision } from "../domain/constants.ts"
import type { AdminResult } from "../domain/result.ts"
import type { Overview, ProjectReviewOutcome, QueueProject } from "../domain/types.ts"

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
