import { ADMIN_ERROR, isModerationTarget } from "../domain/constants.ts"
import { fail, ok, type AdminResult } from "../domain/result.ts"
import type { ModerationPort } from "./ports.ts"

export type ModerateInput = { type: string; id: string; visible: boolean }

/** Oculta o vuelve a mostrar un perfil, un proyecto o un comentario. */
export async function moderate(ports: { moderation: ModerationPort }, input: ModerateInput): Promise<AdminResult<{ status: string }>> {
  const id = input.id.trim()
  if (!id || !isModerationTarget(input.type)) return fail(ADMIN_ERROR.validation)
  const result = await ports.moderation.moderate(input.type, id, input.visible)
  return result.ok ? ok({ status: result.value.status }) : result
}
