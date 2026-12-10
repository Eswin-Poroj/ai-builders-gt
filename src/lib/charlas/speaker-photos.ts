import { getSpeakerPhotoMap } from "@/lib/builders/data"
import { createAdminClient } from "@/lib/supabase/admin"

const BUCKET = "speaker-photos"

/**
 * Fotos de speakers por `speakerSlug`: las del bucket público `speaker-photos`
 * (`<speakerSlug>.jpg`) más las de los perfiles con `speaker_key` (gana la base).
 * Si Supabase no está configurado o falla el bucket, quedan las de los perfiles.
 */
export async function getSpeakerPhotos(): Promise<Record<string, string>> {
  const photos: Record<string, string> = {}
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.storage.from(BUCKET).list("", { limit: 1000 })
    if (!error && data) {
      for (const file of data) {
        const m = /^([a-z0-9-]+)\.(jpe?g|png|webp)$/.exec(file.name)
        if (!m || photos[m[1]]) continue
        photos[m[1]] = admin.storage.from(BUCKET).getPublicUrl(file.name).data.publicUrl
      }
    }
  } catch {
    // Sin variables de Supabase (por ejemplo en un build local): solo las de los perfiles.
  }
  return { ...photos, ...(await getSpeakerPhotoMap()) }
}
