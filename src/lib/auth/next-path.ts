const FALLBACK = "/proyectos"

/** Solo rutas internas ("/algo"); cualquier otra cosa cae a /proyectos. Sin imports a propósito. */
export function safeNextPath(raw: string | null): string {
  if (typeof raw !== "string") return FALLBACK
  if (!raw.startsWith("/") || raw.startsWith("//")) return FALLBACK
  // Barra invertida y caracteres de control: algunos navegadores los normalizan a "//".
  if (/[\\\u0000-\u001f\u007f]/.test(raw)) return FALLBACK
  return raw
}
