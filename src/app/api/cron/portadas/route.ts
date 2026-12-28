import { revalidatePath, revalidateTag } from "next/cache"
import { fillCovers } from "@/lib/builders/cover-backfill"
import { openLibraryCover } from "@/lib/builders/cover-search"
import { isCronAuthorized } from "@/lib/email/cron-auth"
import { PROJECTS_TAG, builderPath } from "@/lib/projects/constants"
import { createAdminClient } from "@/lib/supabase/admin"

// Lo llama Vercel Cron una vez al día (vercel.json). Busca la portada de los
// libros guardados sin ISBN que todavía no la tienen (20261231120000_portadas_libros.sql).
export const dynamic = "force-dynamic"

/** Por corrida: Open Library se consulta uno por uno, con 3 s de tope cada uno. */
const BATCH = 20

export async function GET(request: Request) {
  if (!isCronAuthorized(request.headers.get("authorization"), process.env.CRON_SECRET)) {
    return Response.json({ ok: false }, { status: 401 })
  }
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.rpc("book_cover_backlog", { p_limit: BATCH })
    if (error) {
      console.error("[portadas] book_cover_backlog falló", error.code)
      return Response.json({ ok: false }, { status: 500 })
    }
    const result = await fillCovers(Array.isArray(data) ? data : [], openLibraryCover, async (builderId, title, cover) => {
      const saved = await admin.rpc("set_book_cover", { p_builder_id: builderId, p_title: title, p_cover: cover })
      if (saved.error) console.error("[portadas] set_book_cover falló", saved.error.code)
      return !saved.error && saved.data === true
    })
    if (result.handles.length > 0) {
      revalidateTag(PROJECTS_TAG, { expire: 0 })
      for (const handle of result.handles) revalidatePath(builderPath(handle))
    }
    console.info("[portadas]", JSON.stringify({ ...result, handles: result.handles.length }))
    return Response.json({ ok: true, ...result, handles: result.handles.length })
  } catch (error) {
    console.error("[portadas] no respondió", error instanceof Error ? error.name : "desconocido")
    return Response.json({ ok: false }, { status: 500 })
  }
}
