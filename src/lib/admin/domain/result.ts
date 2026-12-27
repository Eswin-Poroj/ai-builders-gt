import type { AdminError } from "./constants.ts"

/** El resultado de todo puerto y caso de uso del panel: nunca lanza. */
export type AdminResult<T> = { ok: true; value: T } | { ok: false; error: AdminError }

export const ok = <T>(value: T): AdminResult<T> => ({ ok: true, value })
export const fail = <T = never>(error: AdminError): AdminResult<T> => ({ ok: false, error })
