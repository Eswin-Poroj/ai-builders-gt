import { SPEAKER_PHOTOS } from "@/content/home"
import { createAdminClient } from "@/lib/supabase/admin"

const BUCKET = "speaker-photos"

/**
 * Fotos de speakers: las del repo (SPEAKER_PHOTOS) más las que el comité
 * copió al bucket público `speaker-photos` como `<speakerSlug>.jpg`.
 * Si Supabase no está configurado o falla, quedan solo las del repo.
 */
export async function getSpeakerPhotos(): Promise<Record<string, string>> {
  const photos: Record<string, string> = { ...SPEAKER_PHOTOS }
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.storage.from(BUCKET).list("", { limit: 1000 })
    if (error || !data) return photos
    for (const file of data) {
      const m = /^([a-z0-9-]+)\.(jpe?g|png|webp)$/.exec(file.name)
      if (!m || photos[m[1]]) continue
      photos[m[1]] = admin.storage.from(BUCKET).getPublicUrl(file.name).data.publicUrl
    }
  } catch {
    // Sin variables de Supabase (por ejemplo en un build local): solo las del repo.
  }
  return photos
}
