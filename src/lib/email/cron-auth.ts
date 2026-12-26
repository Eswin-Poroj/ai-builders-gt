// Sin imports del proyecto: lo prueba `npm test`.
import { timingSafeEqual } from "node:crypto"

/** Vercel Cron manda `Authorization: Bearer ${CRON_SECRET}`. Sin secreto configurado, nunca. */
export function isCronAuthorized(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false
  const expected = Buffer.from(`Bearer ${secret}`)
  const given = Buffer.from(header)
  return given.length === expected.length && timingSafeEqual(given, expected)
}
