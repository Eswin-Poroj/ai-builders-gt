// Las lecturas del panel que validan su entrada antes de ir a la base.
import { ADMIN_ERROR, HISTORY_LIMITS, SEARCH_LIMITS, isTalkStatus } from "../domain/constants.ts"
import { fail, type AdminResult } from "../domain/result.ts"
import type { HistoryEntry, Report, SearchResults, TalkProposal } from "../domain/types.ts"
import type { HistoryPort, ModerationPort, ReportPort, TalkProposalPort } from "./ports.ts"

/** Las propuestas de un estado (nueva, aceptada o descartada). */
export function listTalks(ports: { talks: TalkProposalPort }, status: string): Promise<AdminResult<TalkProposal[]>> {
  if (!isTalkStatus(status)) return Promise.resolve(fail(ADMIN_ERROR.validation))
  return ports.talks.list(status)
}

/** Los reportes abiertos, o los últimos resueltos. */
export function listReports(ports: { reports: ReportPort }, open: boolean): Promise<AdminResult<Report[]>> {
  return ports.reports.list(open)
}

/** Busca perfiles, proyectos y comentarios. De 2 a 80 caracteres, recortada. */
export function search(ports: { moderation: ModerationPort }, query: string): Promise<AdminResult<SearchResults>> {
  const q = query.trim()
  if (q.length < SEARCH_LIMITS.min || q.length > SEARCH_LIMITS.max) return Promise.resolve(fail(ADMIN_ERROR.validation))
  return ports.moderation.search(q)
}

/** Las últimas decisiones, de la más nueva a la más vieja. */
export function history(ports: { history: HistoryPort }, limit: number = HISTORY_LIMITS.default): Promise<AdminResult<HistoryEntry[]>> {
  if (!Number.isInteger(limit) || limit < 1 || limit > HISTORY_LIMITS.max) return Promise.resolve(fail(ADMIN_ERROR.validation))
  return ports.history.history(limit)
}
