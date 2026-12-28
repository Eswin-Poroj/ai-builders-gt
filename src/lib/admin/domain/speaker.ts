// El perfil del speaker: el usuario que se propone y si su contacto es un correo.
import { speakerSlug } from "../../charlas/feed.ts"

/** El formato de `builders.handle` y `builders.speaker_key`. */
const HANDLE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/

export const isHandle = (value: string) => HANDLE.test(value)

/** Un usuario válido a partir del nombre: "Rocío Magaña" → "rocio-magana". */
export function handleFromName(name: string): string {
  const slug = speakerSlug(name).slice(0, 40).replace(/-+$/, "")
  if (slug.length >= 3) return slug
  return slug ? `${slug}-speaker` : "speaker"
}

/**
 * El `speaker_key`: el nombre como lo lee el feed de Luma (speakerSlug), que
 * liga el perfil a sus charlas. null si el nombre no da para uno válido.
 */
export function lumaSpeakerKey(name: string): string | null {
  const key = speakerSlug(name).slice(0, 40).replace(/-+$/, "")
  return isHandle(key) ? key : null
}

/** El contacto en minúsculas si es un correo; si no, null (igual que private.contact_email). */
export function contactEmail(contact: string): string | null {
  const value = contact.trim().toLowerCase()
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) ? value : null
}

const AVATAR_EXT: Record<string, string> = { jpg: "jpg", jpeg: "jpg", png: "png", webp: "webp" }

/** Dónde queda la foto del speaker en `builder-avatars`: speakers/<usuario>.<ext>. null si el formato no sirve. */
export function speakerAvatarPath(photoPath: string, handle: string): string | null {
  const ext = AVATAR_EXT[photoPath.split(".").pop()?.toLowerCase() ?? ""]
  return ext && isHandle(handle) ? `speakers/${handle}.${ext}` : null
}
