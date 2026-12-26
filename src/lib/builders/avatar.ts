// Sin imports a propósito: se prueba con `npm test` (Node sin bundler).

export const AVATAR_BUCKET = "builder-avatars"

/** Evento de `window` que avisa que la foto del perfil cambió (lo escucha el botón de cuenta). */
export const AVATAR_CHANGED_EVENT = "aibgt:avatar-changed"

/**
 * `avatar_path` que empieza con "/" es un archivo de `public/`; cualquier otro
 * valor es una ruta del bucket público `builder-avatars`.
 */
export function avatarUrl(path: string | null, supabaseUrl: string): string | null {
  if (!path) return null
  if (path.startsWith("/")) return path
  const clean = path.split("/").map(encodeURIComponent).join("/")
  return `${supabaseUrl}/storage/v1/object/public/${AVATAR_BUCKET}/${clean}`
}
