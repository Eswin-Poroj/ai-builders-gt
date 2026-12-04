import { revalidateTag } from "next/cache"
import { PROJECTS_TAG } from "@/lib/projects/constants"
import { isValidProjectsSecret } from "@/lib/projects/secret"

export const dynamic = "force-dynamic"

/**
 * Lo llama un Database Webhook de Supabase cuando cambian projects, builders
 * o project_builders (ver docs/proyectos-operacion.md). Expira el tag de
 * inmediato para que lo publicado aparezca en la siguiente visita.
 */
export async function POST(request: Request) {
  if (!isValidProjectsSecret(request.headers.get("x-projects-secret"))) {
    return Response.json({ revalidated: false }, { status: 401 })
  }

  revalidateTag(PROJECTS_TAG, { expire: 0 })
  return Response.json({ revalidated: true, now: Date.now() })
}
