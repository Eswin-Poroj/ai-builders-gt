import { isCronAuthorized } from "@/lib/email/cron-auth"
import { sendCommentDigest } from "@/lib/email/notify"

// Lo llama Vercel Cron una vez al día (vercel.json, 13:00 UTC = 7:00 en
// Guatemala). Vercel manda `Authorization: Bearer ${CRON_SECRET}` cuando la
// variable existe en el proyecto.
export const dynamic = "force-dynamic"

export async function GET(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false }, { status: 401 })
  }
  try {
    const result = await sendCommentDigest()
    return Response.json({ ok: true, ...result })
  } catch {
    return Response.json({ ok: false }, { status: 500 })
  }
}
