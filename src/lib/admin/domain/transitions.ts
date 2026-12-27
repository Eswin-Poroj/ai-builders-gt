// Qué estado sigue después de cada decisión. La migración repite estas reglas
// y responde CONFLICT a cualquier otra.
import { PROJECT_STATUS, type ProjectStatus } from "../../status.ts"
import { PROJECT_DECISION, type ProjectDecision } from "./constants.ts"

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
