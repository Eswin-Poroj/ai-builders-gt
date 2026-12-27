// Piezas puras de los correos. Solo imports de tipos (se borran al correr
// `node --test`): los estados se escriben aquí, tipados contra ProjectStatus, y
// helpers.test.ts los compara con PROJECT_STATUS.
import type { ProjectStatus } from "@/lib/status"

/** El paso que avisa "ya está publicado": de en revisión a publicado. */
export const PUBLISH_TRANSITION = {
  from: "pending" satisfies ProjectStatus,
  to: "published" satisfies ProjectStatus,
} as const

/** `ORGANIZER_EMAILS`: separados por coma, recortados, sin vacíos ni repetidos. */
export function parseEmailList(value: string | undefined): string[] {
  return [...new Set((value ?? "").split(",").map((v) => v.trim()).filter(Boolean))]
}

export type PublishedProject = { id: string; slug: string; title: string }

const asObject = (value: unknown): Record<string, unknown> | null =>
  typeof value === "object" && value !== null ? (value as Record<string, unknown>) : null

const asText = (value: unknown) => (typeof value === "string" && value ? value : null)

/**
 * El proyecto de un Database Webhook, solo si es el paso de `pending` a
 * `published` en `public.projects`; cualquier otra cosa devuelve null.
 */
export function publishedProject(payload: unknown): PublishedProject | null {
  const body = asObject(payload)
  if (!body || body.type !== "UPDATE" || body.table !== "projects" || body.schema !== "public") return null
  const record = asObject(body.record)
  const old = asObject(body.old_record)
  if (!record || !old || old.status !== PUBLISH_TRANSITION.from || record.status !== PUBLISH_TRANSITION.to) return null
  const id = asText(record.id)
  const slug = asText(record.slug)
  const title = asText(record.title)
  return id && slug && title ? { id, slug, title } : null
}

/** Cómo aprobar un proyecto desde Studio, para el correo a los organizadores. */
function studioUrl(supabaseUrl: string | undefined): string {
  const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(supabaseUrl ?? "")?.[1]
  return ref ? `https://supabase.com/dashboard/project/${ref}/editor` : "Supabase Studio"
}

export function studioHint(slug: string, supabaseUrl: string | undefined): string {
  return `Para publicarlo, abrí la tabla projects, buscá el slug ${slug} y cambiá status a published: ${studioUrl(supabaseUrl)}`
}

/** Para un reporte: cómo ocultar el comentario en Studio. */
export function moderationHint(commentId: string, supabaseUrl: string | undefined): string {
  return `Para ocultarlo, abrí la tabla comments, buscá el id ${commentId} y cambiá status a hidden. Los reportes están en private.reports: ${studioUrl(supabaseUrl)}`
}

type DigestRecipient = { email: string; projects: { comments: { id: string }[] }[] }

/**
 * Qué comentarios marcar como resumidos después de mandar el resumen diario:
 * los que les llegaron a todas las personas que los esperaban. Si a alguien no
 * le salió (tope del día, error), esos comentarios vuelven al día siguiente.
 */
export function digestIdsToMark(recipients: DigestRecipient[], sent: Set<string>): string[] {
  const pending = new Set<string>()
  const delivered = new Set<string>()
  for (const r of recipients) {
    const ids = r.projects.flatMap((p) => p.comments.map((c) => c.id))
    for (const id of ids) (sent.has(r.email) ? delivered : pending).add(id)
  }
  return [...delivered].filter((id) => !pending.has(id))
}
