import "server-only"
import { canSendEmail } from "@/lib/email/environment"

const RESEND_URL = "https://api.resend.com/emails"
const TIMEOUT_MS = 5000

/**
 * Manda un correo por la API de Resend. Nunca lanza: fuera de producción (ver
 * `canSendEmail`), o sin `RESEND_API_KEY` o `EMAIL_FROM`, no manda nada. No registra direcciones ni el
 * contenido.
 */
export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string | string[]
  subject: string
  html: string
  text: string
}): Promise<{ ok: boolean }> {
  if (!canSendEmail({ VERCEL_ENV: process.env.VERCEL_ENV, EMAIL_ALLOW_PREVIEW: process.env.EMAIL_ALLOW_PREVIEW })) {
    console.warn("[correo] fuera de producción: no se mandó")
    return { ok: false }
  }
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM
  if (!apiKey || !from) {
    console.warn("[correo] sin RESEND_API_KEY o EMAIL_FROM: no se mandó")
    return { ok: false }
  }
  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to, subject, html, text }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    })
    // El cuerpo del error puede traer direcciones: solo se registra el estado.
    if (!response.ok) console.error("[correo] Resend respondió", response.status)
    return { ok: response.ok }
  } catch (error) {
    console.error("[correo] no se pudo mandar", error instanceof Error ? error.name : "desconocido")
    return { ok: false }
  }
}
