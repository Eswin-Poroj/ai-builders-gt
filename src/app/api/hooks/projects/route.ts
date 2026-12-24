import { publishedProject } from "@/lib/email/helpers"
import { notifyPublished } from "@/lib/email/notify"
import { isValidProjectsSecret } from "@/lib/projects/secret"

export const dynamic = "force-dynamic"

/**
 * Database Webhook de Supabase para `UPDATE` en `projects`. Cuando un proyecto
 * pasa de `pending` a `published`, avisa por correo a su equipo. Con el secreto
 * correcto siempre responde 200, también a lo que ignora.
 */
export async function POST(request: Request) {
  if (!isValidProjectsSecret(request.headers.get("x-projects-secret"))) {
    return Response.json({ ok: false }, { status: 401 })
  }

  const project = publishedProject(await request.json().catch(() => null))
  if (project) await notifyPublished(project)
  return Response.json({ ok: true })
}
