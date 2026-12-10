// Solo en el navegador: achica la foto y la sube al bucket de avatares.
import { AVATAR_BUCKET } from "@/lib/builders/avatar"
import { ImageReadError, resizeImage } from "@/lib/images/resize"
import { createClient } from "@/lib/supabase/client"

export const PHOTO_READ_ERROR = "No pudimos leer esa foto, probá con otra JPG o PNG."
export const PHOTO_UPLOAD_ERROR = "No pudimos subir tu foto. Revisá tu conexión y probá de nuevo."
const MAX_PHOTO_BYTES = 2 * 1024 * 1024

/** Achica a 800 px y JPEG 0.86. Lanza ImageReadError si no se puede leer o pesa más de 2 MB. */
export async function prepareAvatar(file: File): Promise<Blob> {
  const blob = await resizeImage(file, 800, 0.86)
  if (blob.size > MAX_PHOTO_BYTES) throw new ImageReadError("La foto pesa demasiado")
  return blob
}

/** Sube a `<uid>/<uuid>.jpg` y devuelve la ruta, o null si falló. */
export async function uploadAvatar(userId: string, photo: Blob): Promise<string | null> {
  try {
    const target = `${userId}/${crypto.randomUUID()}.jpg`
    const { error } = await createClient().storage.from(AVATAR_BUCKET).upload(target, photo, {
      contentType: "image/jpeg",
      upsert: false,
    })
    return error ? null : target
  } catch {
    return null
  }
}
