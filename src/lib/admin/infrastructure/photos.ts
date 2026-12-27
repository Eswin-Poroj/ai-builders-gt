import "server-only"
// Fotos de las propuestas de charla: el bucket es privado, así que el panel
// pide URLs firmadas que vencen a los 10 minutos. Solo se llama desde páginas
// que ya pasaron por requireAdmin.
import { createAdminClient } from "@/lib/supabase/admin"

/** `talk-proposal-photos` (20261205120000_talk_proposals.sql). */
const BUCKET = "talk-proposal-photos"
const TEN_MINUTES = 600

/** { ruta: URL firmada }. Si algo falla, sin fotos (la tarjeta muestra iniciales). */
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter(Boolean))]
  if (unique.length === 0) return {}
  try {
    const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUrls(unique, TEN_MINUTES)
    if (error || !data) return {}
    const urls: Record<string, string> = {}
    for (const item of data) {
      if (item.path && item.signedUrl && !item.error) urls[item.path] = item.signedUrl
    }
    return urls
  } catch {
    return {}
  }
}
