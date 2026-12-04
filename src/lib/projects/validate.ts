// Validación del formulario «Mandá tu proyecto».
// Sin imports a propósito: se prueba con `npm test` (Node sin bundler).
// Espeja las reglas de private.submit_project; la base vuelve a validar todo.

export const CATEGORIES = [
  "lenguas-mayas",
  "rural-agricola",
  "pymes",
  "salud-educacion",
  "otro",
] as const
export type ProjectCategory = (typeof CATEGORIES)[number]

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
  teamMax: 5,
  name: 80,
  role: 40,
  headline: 80,
  contactMin: 5,
  contact: 120,
} as const

export type LinkKind = "github" | "linkedin" | "website"

export type ProjectInput = {
  title: string
  one_liner: string
  problem: string
  stage: ProjectStage
  categories: ProjectCategory[]
  models: string[]
  stack: string[]
  repo_url: string | null
  demo_url: string | null
  video_url: string | null
  press_url: string | null
}

export type TeamMemberInput = {
  name: string
  role: string | null
  headline: string | null
  links: Partial<Record<LinkKind, string>>
}

export type SubmissionPayload = {
  project: ProjectInput
  team: TeamMemberInput[]
  contact: string
}

export type ParseResult =
  | { ok: true; data: SubmissionPayload }
  | { ok: false; message: string; field?: string }

const GENERIC_ERROR = "No se pudo mandar el proyecto. Probá de nuevo."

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

export function isEmailOrWhatsApp(value: string): boolean {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return true
  return /^\+?[0-9]{8,15}$/.test(value.replace(/[\s()-]/g, ""))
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

export function parseSubmission(formData: FormData): ParseResult {
  if (clean(formData.get("website"))) {
    return { ok: false, message: GENERIC_ERROR }
  }

  const title = clean(formData.get("title"))
  if (title.length < 2 || title.length > LIMITS.title) {
    return { ok: false, field: "title", message: "Poné el nombre del proyecto (2 a 80 caracteres)." }
  }

  const oneLiner = clean(formData.get("one_liner"))
  if (!oneLiner || oneLiner.length > LIMITS.oneLiner) {
    return { ok: false, field: "one_liner", message: "Contá en una línea qué hace (máximo 120 caracteres)." }
  }

  const problem = String(formData.get("problem") ?? "").trim()
  if (problem.length < LIMITS.problemMin || problem.length > LIMITS.problem) {
    return {
      ok: false,
      field: "problem",
      message: "Contá qué problema resuelve y para quién (20 a 800 caracteres).",
    }
  }

  const stage = clean(formData.get("stage"))
  if (!(STAGES as readonly string[]).includes(stage)) {
    return { ok: false, field: "stage", message: "Elegí en qué etapa está." }
  }

  const categories = [...new Set(formData.getAll("categories").map((value) => clean(value)))]
  if (
    categories.length === 0 ||
    categories.some((category) => !(CATEGORIES as readonly string[]).includes(category))
  ) {
    return { ok: false, field: "categories", message: "Elegí al menos una categoría." }
  }

  const models = splitList(clean(formData.get("models")))
  if (!models) {
    return { ok: false, field: "models", message: "Hasta 8 modelos, de máximo 30 caracteres cada uno." }
  }
  const stack = splitList(clean(formData.get("stack")))
  if (!stack) {
    return { ok: false, field: "stack", message: "Hasta 8 tecnologías, de máximo 30 caracteres cada una." }
  }

  const urls = {} as Record<(typeof URL_FIELDS)[number], string | null>
  for (const field of URL_FIELDS) {
    const value = optional(String(formData.get(field) ?? "").trim())
    if (value && !isHttpsUrl(value)) {
      return { ok: false, field, message: "Los links tienen que empezar con https://" }
    }
    urls[field] = value
  }
  if (urls.video_url && !isYouTubeUrl(urls.video_url)) {
    return { ok: false, field: "video_url", message: "Por ahora solo aceptamos videos de YouTube." }
  }
  if (!urls.repo_url && !urls.demo_url && !urls.video_url && !urls.press_url) {
    return {
      ok: false,
      field: "links",
      message: "Poné al menos un link: repo, demo, video o nota de prensa.",
    }
  }

  const names = formData.getAll("member_name")
  const roles = formData.getAll("member_role")
  const headlines = formData.getAll("member_headline")
  const memberLinks = formData.getAll("member_link")
  const team: TeamMemberInput[] = []
  for (let index = 0; index < names.length; index += 1) {
    const name = clean(names[index])
    const role = clean(roles[index])
    const headline = clean(headlines[index])
    const link = String(memberLinks[index] ?? "").trim()
    if (!name && !role && !headline && !link) continue
    if (name.length < 2 || name.length > LIMITS.name) {
      return { ok: false, field: `member_name-${index}`, message: "Cada persona del equipo necesita su nombre." }
    }
    if (role.length > LIMITS.role) {
      return { ok: false, field: `member_role-${index}`, message: "Lo que hizo cada persona: máximo 40 caracteres." }
    }
    if (headline.length > LIMITS.headline) {
      return { ok: false, field: `member_headline-${index}`, message: "Rol u organización: máximo 80 caracteres." }
    }
    if (link && !isHttpsUrl(link)) {
      return { ok: false, field: `member_link-${index}`, message: "Los links tienen que empezar con https://" }
    }
    team.push({
      name,
      role: optional(role),
      headline: optional(headline),
      links: link ? { [classifyLink(link)]: link } : {},
    })
  }
  if (team.length === 0 || team.length > LIMITS.teamMax) {
    return { ok: false, field: "team", message: "El equipo es de 1 a 5 personas." }
  }

  const contact = clean(formData.get("contact"))
  if (contact.length < LIMITS.contactMin || contact.length > LIMITS.contact || !isEmailOrWhatsApp(contact)) {
    return { ok: false, field: "contact", message: "Dejá un correo o un WhatsApp para avisarte." }
  }

  if (formData.get("consent_publish") !== "on" || formData.get("consent_team") !== "on") {
    return { ok: false, field: "consent", message: "Necesitamos las dos confirmaciones para publicarlo." }
  }

  return {
    ok: true,
    data: {
      project: {
        title,
        one_liner: oneLiner,
        problem,
        stage: stage as ProjectStage,
        categories: categories as ProjectCategory[],
        models,
        stack,
        ...urls,
      },
      team,
      contact,
    },
  }
}
