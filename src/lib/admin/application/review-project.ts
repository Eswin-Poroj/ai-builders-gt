import { ADMIN_ERROR, PROJECT_DECISION, isProjectDecision } from "../domain/constants.ts"
import { validateNote } from "../domain/note.ts"
import { fail, ok, type AdminResult } from "../domain/result.ts"
import type { ProjectStatus } from "../../status.ts"
import type { NotifierPort, ProjectReviewPort } from "./ports.ts"

export type ReviewProjectInput = { slug: string; decision: string; note: string }

/**
 * Publica, rechaza o deshace la decisión sobre un proyecto en revisión.
 * Rechazar pide motivo y, después de guardar, manda el correo con el motivo;
 * si el correo falla, la decisión igual queda.
 */
export async function reviewProject(
  ports: { reviews: ProjectReviewPort; notifier: NotifierPort },
  input: ReviewProjectInput,
): Promise<AdminResult<{ status: ProjectStatus }>> {
  const slug = input.slug.trim()
  if (!slug || !isProjectDecision(input.decision)) return fail(ADMIN_ERROR.validation)
  const decision = input.decision
  const rejecting = decision === PROJECT_DECISION.reject

  let note: string | null = null
  if (rejecting) {
    const check = validateNote(input.note, true)
    if (!check.ok) return fail(ADMIN_ERROR.validation)
    note = check.note
  }

  const result = await ports.reviews.review(slug, decision, note)
  if (!result.ok) return result

  if (rejecting) {
    try {
      await ports.notifier.projectRejected(result.value.actionId)
    } catch {
      // El motivo también se ve en "Mis proyectos": un correo que no sale no deshace nada.
    }
  }
  return ok({ status: result.value.status })
}
