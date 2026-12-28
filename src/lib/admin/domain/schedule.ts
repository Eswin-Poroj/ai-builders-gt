// La fecha de una charla: un martes, desde hoy (Guatemala) hasta un año.
import { addDays } from "../../charlas/feed.ts"
import { SCHEDULE_MAX_DAYS } from "./constants.ts"

export type TalkDateCheck =
  | { ok: true; date: string | null }
  | { ok: false; reason: "format" | "not_tuesday" | "past" | "too_far" }

/** `value` es YYYY-MM-DD, o vacío para quitar la fecha. `today` es hoy en Guatemala. */
export function validateTalkDate(value: string, today: string): TalkDateCheck {
  const date = value.trim()
  if (!date) return { ok: true, date: null }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, reason: "format" }
  const parsed = new Date(`${date}T12:00:00Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    return { ok: false, reason: "format" }
  }
  if (parsed.getUTCDay() !== 2) return { ok: false, reason: "not_tuesday" }
  if (date < today) return { ok: false, reason: "past" }
  if (date > addDays(today, SCHEDULE_MAX_DAYS)) return { ok: false, reason: "too_far" }
  return { ok: true, date }
}
