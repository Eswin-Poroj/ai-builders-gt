import "server-only"
// Copia la foto de una propuesta (bucket privado) al bucket público de
// avatares, para el perfil del speaker (ADR-0006). Postgres no puede mover
// archivos de Storage, así que lo hace la app con la clave de servicio.
import type { SpeakerPhotoPort } from "@/lib/admin/application/ports"
import { speakerAvatarPath } from "@/lib/admin/domain/speaker"
import { AVATAR_BUCKET } from "@/lib/builders/avatar"
import { createAdminClient } from "@/lib/supabase/admin"

const PROPOSAL_BUCKET = "talk-proposal-photos"

export const storageSpeakerPhotos: SpeakerPhotoPort = {
  async copy(photoPath, handle) {
    const target = speakerAvatarPath(photoPath, handle)
    if (!target) return null
    try {
      const storage = createAdminClient().storage
      const { data, error } = await storage.from(PROPOSAL_BUCKET).download(photoPath)
      if (error || !data) {
        console.error("[admin] no se pudo bajar la foto de la propuesta", error?.name)
        return null
      }
      const uploaded = await storage.from(AVATAR_BUCKET).upload(target, data, {
        contentType: data.type || undefined,
        upsert: true,
      })
      if (uploaded.error) {
        console.error("[admin] no se pudo subir la foto del speaker", uploaded.error.name)
        return null
      }
      return target
    } catch (error) {
      console.error("[admin] la copia de la foto no respondió", error instanceof Error ? error.name : "desconocido")
      return null
    }
  },
}
