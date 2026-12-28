"use server"

import { createHmac, randomUUID } from "crypto"
import { headers } from "next/headers"
import { CHARLAS_SEASON } from "@/content/home"
import { openTuesdays, speakerSlug } from "@/lib/charlas/feed"
import { getTalks } from "@/lib/charlas/luma-feed"
import { getScheduledDates } from "@/lib/charlas/scheduled-dates"
import { parseProposal, type ProposalField } from "@/lib/charlas/proposal"
import { createAdminClient } from "@/lib/supabase/admin"

export type ProposeTalkState =
  | { status: "idle" }
  | { status: "error"; message: string; field?: ProposalField }
  | { status: "success" }

const SEND_ERROR = "No se pudo mandar la propuesta. Probá de nuevo o escribinos en el grupo de WhatsApp."
const RATE_LIMIT_ERROR = "Ya mandaste varias propuestas en la última hora. Probá más tarde."
const PHOTO_BUCKET = "talk-proposal-photos"
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" }

/** HMAC de la IP con la clave secreta: el rate-limit nunca guarda la IP en claro. */
async function requestIpHash() {
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error("Falta SUPABASE_SECRET_KEY")
  const h = await headers()
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown"
  return createHmac("sha256", secret).update(`charlas:${ip}`).digest("hex")
}

const text = (fd: FormData, key: string) => {
  const v = fd.get(key)
  return typeof v === "string" ? v : ""
}
const texts = (fd: FormData, key: string) =>
  fd.getAll(key).filter((v): v is string => typeof v === "string")

export async function proposeTalk(_prev: ProposeTalkState, formData: FormData): Promise<ProposeTalkState> {
  const photoValue = formData.get("photo")
  const photo = photoValue instanceof File && photoValue.size > 0 ? photoValue : null

  const [talks, scheduled] = await Promise.all([getTalks(), getScheduledDates()])
  const allowedDates = openTuesdays(talks, new Date(), CHARLAS_SEASON, 8, scheduled)
  const parsed = parseProposal(
    {
      title: text(formData, "title"),
      takeaways: texts(formData, "takeaway"),
      level: text(formData, "level"),
      format: text(formData, "format"),
      name: text(formData, "name"),
      role: text(formData, "role"),
      bio: text(formData, "bio"),
      link: text(formData, "link"),
      prev: text(formData, "prev"),
      dates: texts(formData, "date"),
      contact: text(formData, "contact"),
      consent: text(formData, "consent") === "on",
      photo: photo ? { type: photo.type, size: photo.size } : null,
    },
    allowedDates,
  )
  if (!parsed.ok || !photo) {
    return parsed.ok
      ? { status: "error", message: "Subí una foto tuya para el anuncio.", field: "photo" }
      : { status: "error", message: parsed.message, field: parsed.field }
  }

  try {
    const admin = createAdminClient()
    const ipHash = await requestIpHash()
    const photoPath = `${new Date().toISOString().slice(0, 7)}/${randomUUID()}-${speakerSlug(parsed.data.speaker_name) || "speaker"}.${EXT[photo.type]}`

    const upload = await admin.storage.from(PHOTO_BUCKET).upload(photoPath, photo, {
      contentType: photo.type,
      upsert: false,
    })
    if (upload.error) {
      console.error("[charlas] subida de foto falló", upload.error.message)
      return { status: "error", message: SEND_ERROR }
    }

    const { error } = await admin.rpc("submit_talk_proposal", {
      p_ip_hash: ipHash,
      p_payload: { ...parsed.data, photo_path: photoPath },
    })
    if (error) {
      await admin.storage.from(PHOTO_BUCKET).remove([photoPath])
      if (error.message?.includes("RATE_LIMIT")) return { status: "error", message: RATE_LIMIT_ERROR }
      console.error("[charlas] submit_talk_proposal falló", error.code, error.message)
      return { status: "error", message: SEND_ERROR }
    }
  } catch (error) {
    console.error("[charlas] envío falló", error)
    return { status: "error", message: SEND_ERROR }
  }

  return { status: "success" }
}
