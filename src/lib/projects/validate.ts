// Validación del formulario de proyectos (/proyectos/nuevo y /editar).
// Sin imports de valores a propósito: se prueba con `npm test` (Node sin
// bundler). Los de tipos se borran al correr.
// Espeja las reglas de public.create_project / update_project / set_project_needs;
// la base vuelve a validar todo.
import type { NeedStatus } from "@/lib/status"

/** Los temas (igual que TOPICS en src/lib/topics.ts; una prueba los compara). */
export const PROJECT_TOPICS = [
  "robots",
  "agentes",
  "producto",
  "infraestructura",
  "educacion",
  "startups",
  "lenguas-mayas",
  "agro",
  "salud",
  "pymes",
] as const

export const STAGES = ["idea", "prototipo", "en-uso", "negocio"] as const
export type ProjectStage = (typeof STAGES)[number]

export const LIMITS = {
  title: 80,
  oneLiner: 120,
  problemMin: 20,
  problem: 800,
  listItems: 8,
  listItem: 30,
  url: 300,
  topicsMin: 1,
  topicsMax: 3,
  needsMax: 5,
  needTitleMin: 3,
  needTitle: 80,
  needDetail: 200,
  teamMax: 6,
  perDay: 3,
} as const

export type LinkKind = "github" | "linkedin" | "website"

export type ProjectInput = {
  title: string
  one_liner: string
  problem: string
  stage: ProjectStage
  topics: string[]
  models: string[]
  stack: string[]
  repo_url: string | null
  demo_url: string | null
  video_url: string | null
  press_url: string | null
  /** Ruta del bucket `project-covers`; sin portada nueva no viaja (la RPC conserva la actual). */
  cover_path?: string
}

export type ProjectField =
  | "title"
  | "one_liner"
  | "problem"
  | "stage"
  | "topics"
  | "models"
  | "stack"
  | "repo_url"
  | "demo_url"
  | "video_url"
  | "press_url"
  | "links"

export type ProjectErrors = Partial<Record<ProjectField, string>>

export type ProjectParse = { ok: true; value: ProjectInput } | { ok: false; errors: ProjectErrors }

function clean(value: FormDataEntryValue | null | undefined): string {
  return String(value ?? "").trim().replace(/\s+/g, " ")
}

function optional(value: string): string | null {
  return value === "" ? null : value
}

export function isHttpsUrl(value: string): boolean {
  if (value.length > LIMITS.url || !/^https:\/\/\S+$/.test(value)) return false
  try {
    return new URL(value).protocol === "https:"
  } catch {
    return false
  }
}

export function isYouTubeUrl(value: string): boolean {
  return isHttpsUrl(value) && /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(value)
}

export function classifyLink(url: string): LinkKind {
  const host = new URL(url).hostname.toLowerCase()
  if (host === "github.com" || host.endsWith(".github.com")) return "github"
  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) return "linkedin"
  return "website"
}

/** Lista separada por comas → items únicos (sin distinguir mayúsculas). null si excede límites. */
export function splitList(value: string): string[] | null {
  const out: string[] = []
  for (const raw of value.split(",")) {
    const item = raw.trim().replace(/\s+/g, " ")
    if (!item) continue
    if (item.length > LIMITS.listItem) return null
    if (!out.some((existing) => existing.toLowerCase() === item.toLowerCase())) out.push(item)
  }
  return out.length > LIMITS.listItems ? null : out
}

const URL_FIELDS = ["repo_url", "demo_url", "video_url", "press_url"] as const

/** Lee el formulario del proyecto (temas como varios `topic`). Devuelve todos los errores a la vez. */
export function parseProject(formData: FormData): ProjectParse {
  const errors: ProjectErrors = {}

  const title = clean(formData.get("title"))
  if (title.length < 2 || title.length > LIMITS.title) {
    errors.title = "Poné el nombre del proyecto (2 a 80 caracteres)."
  }

  const oneLiner = clean(formData.get("one_liner"))
  if (!oneLiner || oneLiner.length > LIMITS.oneLiner) {
    errors.one_liner = "Contá en una línea qué hace (máximo 120 caracteres)."
  }

  const problem = String(formData.get("problem") ?? "").trim()
  if (problem.length < LIMITS.problemMin || problem.length > LIMITS.problem) {
    errors.problem = "Contá qué problema resuelve y para quién (20 a 800 caracteres)."
  }

  const stage = clean(formData.get("stage"))
  if (!(STAGES as readonly string[]).includes(stage)) {
    errors.stage = "Elegí en qué etapa está."
  }

  const rawTopics = formData.getAll("topic").map((value) => clean(value))
  const topics = [...new Set(rawTopics)]
  if (
    topics.length < LIMITS.topicsMin ||
    topics.length > LIMITS.topicsMax ||
    topics.some((topic) => !(PROJECT_TOPICS as readonly string[]).includes(topic))
  ) {
    errors.topics = "Elegí de 1 a 3 temas de la lista."
  }

  const models = splitList(clean(formData.get("models")))
  if (!models) errors.models = "Hasta 8 modelos, de máximo 30 caracteres cada uno."
  const stack = splitList(clean(formData.get("stack")))
  if (!stack) errors.stack = "Hasta 8 tecnologías, de máximo 30 caracteres cada una."

  const urls = {} as Record<(typeof URL_FIELDS)[number], string | null>
  for (const field of URL_FIELDS) {
    const value = optional(String(formData.get(field) ?? "").trim())
    if (value && !isHttpsUrl(value)) errors[field] = "Los links tienen que empezar con https://"
    urls[field] = value
  }
  if (urls.video_url && !errors.video_url && !isYouTubeUrl(urls.video_url)) {
    errors.video_url = "Por ahora solo aceptamos videos de YouTube."
  }
  if (!urls.repo_url && !urls.demo_url && !urls.video_url && !urls.press_url) {
    errors.links = "Poné al menos un link: repo, demo, video o nota de prensa."
  }

  if (Object.keys(errors).length > 0 || !models || !stack) return { ok: false, errors }

  const cover = String(formData.get("cover_path") ?? "").trim()
  return {
    ok: true,
    value: {
      title,
      one_liner: oneLiner,
      problem,
      stage: stage as ProjectStage,
      topics,
      models,
      stack,
      ...urls,
      ...(cover ? { cover_path: cover } : {}),
    },
  }
}

/* ---------- ¿Qué buscás? ---------- */

/** Los valores de NEED_STATUS (src/lib/status.ts), tipados contra él; validate.test.ts los compara. */
export const NEED_OPEN = "open" satisfies NeedStatus
export const NEED_RESOLVED = "resolved" satisfies NeedStatus

export type NeedInput = { id?: string; title: string; detail: string | null; status?: NeedStatus }

export type NeedsParse = { ok: true; value: NeedInput[] } | { ok: false; error: string }

/**
 * Filas del formulario → búsquedas. Las filas totalmente vacías se ignoran. Al
 * editar, cada fila trae su `id` y `status` y se conservan; el máximo de 5 es de
 * búsquedas abiertas.
 */
export function parseNeeds(
  values: { title: string; detail: string; id?: string; status?: string }[],
): NeedsParse {
  const out: NeedInput[] = []
  let open = 0
  for (const row of values) {
    const title = String(row.title ?? "").trim().replace(/\s+/g, " ")
    const detail = String(row.detail ?? "").trim()
    if (!title && !detail) continue
    if (title.length < LIMITS.needTitleMin || title.length > LIMITS.needTitle) {
      return { ok: false, error: "Cada búsqueda necesita un título de 3 a 80 caracteres." }
    }
    if (detail.length > LIMITS.needDetail) {
      return { ok: false, error: "El detalle de una búsqueda puede tener hasta 200 caracteres." }
    }
    const status: NeedStatus | undefined =
      row.status === NEED_RESOLVED ? NEED_RESOLVED : row.status === NEED_OPEN ? NEED_OPEN : undefined
    if (status !== NEED_RESOLVED) open += 1
    const id = row.id ? String(row.id) : undefined
    out.push({
      ...(id ? { id } : {}),
      title,
      detail: detail || null,
      ...(status ? { status } : {}),
    })
  }
  if (open > LIMITS.needsMax) {
    return { ok: false, error: "Podés tener hasta 5 búsquedas abiertas." }
  }
  return { ok: true, value: out }
}
