// Qué estado sigue después de cada decisión. La migración repite estas reglas
// y responde CONFLICT a cualquier otra.
import { PROJECT_STATUS, type ProjectStatus } from "../../status.ts"
import {
  PROJECT_DECISION,
  REPORT_OUTCOME,
  REPORT_RESOLUTION,
  TALK_DECISION,
  TALK_STATUS,
  type ProjectDecision,
  type ReportOutcome,
  type ReportResolution,
  type TalkDecision,
  type TalkStatus,
} from "./constants.ts"

/**
 * El estado de un proyecto después de una decisión, o null si no vale:
 * pending → published | rejected; published | rejected → pending (deshacer).
 */
export function nextProjectStatus(from: ProjectStatus, decision: ProjectDecision): ProjectStatus | null {
  switch (decision) {
    case PROJECT_DECISION.publish:
      return from === PROJECT_STATUS.pending ? PROJECT_STATUS.published : null
    case PROJECT_DECISION.reject:
      return from === PROJECT_STATUS.pending ? PROJECT_STATUS.rejected : null
    case PROJECT_DECISION.undo:
      return from === PROJECT_STATUS.published || from === PROJECT_STATUS.rejected ? PROJECT_STATUS.pending : null
  }
}

/** nueva → aceptada | descartada; aceptada | descartada → nueva (deshacer). */
export function nextTalkStatus(from: TalkStatus, decision: TalkDecision): TalkStatus | null {
  switch (decision) {
    case TALK_DECISION.accept:
      return from === TALK_STATUS.nueva ? TALK_STATUS.aceptada : null
    case TALK_DECISION.discard:
      return from === TALK_STATUS.nueva ? TALK_STATUS.descartada : null
    case TALK_DECISION.undo:
      return from === TALK_STATUS.nueva ? null : TALK_STATUS.nueva
  }
}

/**
 * Cómo queda un reporte: abierto (null) → hidden | dismissed; resuelto →
 * abierto (deshacer). null si no vale.
 */
export function nextReportOutcome(
  current: ReportOutcome | null,
  resolution: ReportResolution,
): { resolution: ReportOutcome | null } | null {
  switch (resolution) {
    case REPORT_RESOLUTION.hide:
      return current === null ? { resolution: REPORT_OUTCOME.hidden } : null
    case REPORT_RESOLUTION.dismiss:
      return current === null ? { resolution: REPORT_OUTCOME.dismissed } : null
    case REPORT_RESOLUTION.undo:
      return current === null ? null : { resolution: null }
  }
}
