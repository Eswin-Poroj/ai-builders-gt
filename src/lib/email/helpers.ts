// Piezas puras de los correos (sin imports: las corre `node --test`).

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
  if (!record || !old || old.status !== "pending" || record.status !== "published") return null
  const id = asText(record.id)
  const slug = asText(record.slug)
  const title = asText(record.title)
  return id && slug && title ? { id, slug, title } : null
}

/** Cómo aprobar un proyecto desde Studio, para el correo a los organizadores. */
export function studioHint(slug: string, supabaseUrl: string | undefined): string {
  const ref = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(supabaseUrl ?? "")?.[1]
  const where = ref ? `https://supabase.com/dashboard/project/${ref}/editor` : "Supabase Studio"
  return `Para publicarlo, abrí la tabla projects, buscá el slug ${slug} y cambiá status a published: ${where}`
}
