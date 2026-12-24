// Sin imports a propósito: se prueba con `npm test` (Node sin bundler).

/** Códigos que llegan a /entrar en `?error=`. Un solo lugar para quien los manda y quien los lee. */
export const ENTRY_ERROR = {
  /** No se pudo completar la entrada (enlace vencido, intercambio fallido, etc.). */
  failed: "1",
  /** El perfil está oculto por moderación: se cierra la sesión. */
  hidden: "oculto",
} as const

export type EntryError = (typeof ENTRY_ERROR)[keyof typeof ENTRY_ERROR]

/** Valor de `?cuenta=` después de borrar la cuenta. */
export const ACCOUNT_DELETED = "borrada"

export const ENTRAR_PATH = "/entrar"

/** `/entrar?error=<code>` con `next` opcional (ya validado con safeNextPath). */
export function entrarErrorPath(code: EntryError, next?: string): string {
  const params = new URLSearchParams({ error: code })
  if (next) params.set("next", next)
  return `${ENTRAR_PATH}?${params.toString()}`
}

export const ENTRAR_DELETED_PATH = `${ENTRAR_PATH}?cuenta=${ACCOUNT_DELETED}`

export function isEntryError(value: string | undefined): value is EntryError {
  return Object.values(ENTRY_ERROR).some((code) => code === value)
}

/** `/entrar?next=<ruta>`: después de entrar, la persona vuelve donde estaba. */
export function entrarNextPath(next: string): string {
  return `${ENTRAR_PATH}?next=${encodeURIComponent(next)}`
}
