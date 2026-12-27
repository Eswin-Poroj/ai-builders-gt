import { NOTE_LIMITS } from "./constants.ts"

export const NOTE_PROBLEM = {
  required: "required",
  tooShort: "too_short",
  tooLong: "too_long",
} as const
export type NoteProblem = (typeof NOTE_PROBLEM)[keyof typeof NOTE_PROBLEM]

export type NoteCheck = { ok: true; note: string | null } | { ok: false; reason: NoteProblem }

/**
 * El motivo recortado. Obligatorio: de 10 a 500 caracteres. Opcional: vacío
 * queda en null, y si viene, hasta 500.
 */
export function validateNote(text: string, required: boolean): NoteCheck {
  const note = text.trim()
  if (!note) return required ? { ok: false, reason: NOTE_PROBLEM.required } : { ok: true, note: null }
  if (note.length > NOTE_LIMITS.max) return { ok: false, reason: NOTE_PROBLEM.tooLong }
  if (required && note.length < NOTE_LIMITS.min) return { ok: false, reason: NOTE_PROBLEM.tooShort }
  return { ok: true, note }
}
