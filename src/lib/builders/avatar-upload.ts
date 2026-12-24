// Solo en el navegador: achica la foto y la sube al bucket de avatares o de portadas.
import { AVATAR_BUCKET } from "@/lib/builders/avatar"
import { PROJECTS_BUCKET } from "@/lib/projects/constants"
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

/** Sube a `<uid>/<uuid>.jpg` en `bucket` y devuelve la ruta, o null si falló. */
async function uploadPhoto(bucket: string, userId: string, photo: Blob): Promise<string | null> {
  try {
    const target = `${userId}/${crypto.randomUUID()}.jpg`
    const { error } = await createClient().storage.from(bucket).upload(target, photo, {
      contentType: "image/jpeg",
      upsert: false,
    })
    return error ? null : target
  } catch {
    return null
  }
}

export function uploadAvatar(userId: string, photo: Blob): Promise<string | null> {
  return uploadPhoto(AVATAR_BUCKET, userId, photo)
}

/** Portada de un proyecto: mismas reglas que la foto de perfil (800 px, JPEG 0.86, 2 MB), bucket `project-covers`. */
export function uploadCover(userId: string, photo: Blob): Promise<string | null> {
  return uploadPhoto(PROJECTS_BUCKET, userId, photo)
}
