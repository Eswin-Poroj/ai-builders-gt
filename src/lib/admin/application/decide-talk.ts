import { ADMIN_ERROR, isTalkDecision, type TalkStatus } from "../domain/constants.ts"
import { validateNote } from "../domain/note.ts"
import { fail, ok, type AdminResult } from "../domain/result.ts"
import type { TalkProposalPort } from "./ports.ts"

export type DecideTalkInput = { id: string; decision: string; note: string }

/** Acepta, descarta o deshace la decisión sobre una propuesta de charla. La nota es opcional. */
export async function decideTalk(ports: { talks: TalkProposalPort }, input: DecideTalkInput): Promise<AdminResult<{ status: TalkStatus }>> {
  const id = input.id.trim()
  if (!id || !isTalkDecision(input.decision)) return fail(ADMIN_ERROR.validation)
  const note = validateNote(input.note, false)
  if (!note.ok) return fail(ADMIN_ERROR.validation)
  const result = await ports.talks.decide(id, input.decision, note.note)
  return result.ok ? ok({ status: result.value.status }) : result
}
