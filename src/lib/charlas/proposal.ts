// Validación de /charlas/proponer. La usan el formulario (por paso) y la
// server action (todo junto). Sin imports a propósito: se prueba con `npm test`.

export const LEVELS = [
  { value: "empieza", label: "Para quien empieza" },
  { value: "construye", label: "Para quien ya construye" },
  { value: "avanzado", label: "Avanzado" },
] as const

export const FORMATS = [
  { value: "charla", label: "Charla con preguntas", hint: "Presentás y abrimos preguntas." },
  { value: "demo", label: "Demo en vivo", hint: "Construís algo en pantalla." },
  { value: "conversa", label: "Conversación", hint: "Te entrevistamos." },
] as const

export const PROPOSAL_LIMITS = {
  titleMin: 6,
  titleMax: 90,
  takeawayMax: 120,
  nameMax: 80,
  roleMax: 120,
  bioMin: 20,
  bioMax: 280,
  urlMax: 300,
  maxDates: 8,
  /** Foto ya reducida en el navegador. */
  photoMaxBytes: 1_500_000,
  photoTypes: ["image/jpeg", "image/png", "image/webp"],
} as const

export type ProposalField =
  | "title"
  | "takeaways"
  | "level"
  | "format"
  | "photo"
  | "name"
  | "role"
  | "bio"
  | "link"
  | "prev"
  | "dates"
  | "contact"
  | "consent"

export type ProposalInput = {
  title: string
  takeaways: string[]
  level: string
  format: string
  name: string
  role: string
  bio: string
  link: string
  prev: string
  dates: string[]
  contact: string
  consent: boolean
  photo: { type: string; size: number } | null
}

export type ProposalData = {
  title: string
  takeaways: string[]
  level: string
  format: string
  speaker_name: string
  speaker_role: string | null
  bio: string
  profile_url: string | null
  previous_talk_url: string | null
  dates: string[]
  contact: string
  recording_consent: true
}

export type ProposalError = { field: ProposalField; message: string }

/** Pasos del formulario y los campos que valida cada uno. */
export const PROPOSAL_STEPS: ProposalField[][] = [
  ["title", "takeaways", "level", "format"],
  ["photo", "name", "role", "bio", "link", "prev"],
  ["dates", "contact", "consent"],
]

const clean = (v: string) => v.trim().replace(/\s+/g, " ")

export function isHttpsUrl(v: string) {
  return /^https:\/\/[^\s]+\.[^\s]+$/.test(v) && v.length <= PROPOSAL_LIMITS.urlMax
}

export function isEmailOrWhatsApp(v: string) {
  const s = v.trim()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) || /^\+?[0-9]{8,15}$/.test(s.replace(/[\s()-]/g, ""))
}

function checkField(field: ProposalField, input: ProposalInput, allowedDates: string[] | null): string | null {
  const L = PROPOSAL_LIMITS
  switch (field) {
    case "title": {
      const t = clean(input.title)
      if (t.length < L.titleMin) return "Poné un título para la charla."
      if (t.length > L.titleMax) return `El título puede tener hasta ${L.titleMax} caracteres.`
      return null
    }
    case "takeaways": {
      const list = input.takeaways.map(clean).filter(Boolean)
      if (list.length === 0) return "Escribí al menos una cosa que se lleve la gente."
      if (list.length > 3) return "Hasta tres cosas."
      if (list.some((t) => t.length > L.takeawayMax)) return `Cada una puede tener hasta ${L.takeawayMax} caracteres.`
      return null
    }
    case "level":
      return LEVELS.some((l) => l.value === input.level) ? null : "Elegí para quién es la charla."
    case "format":
      return FORMATS.some((f) => f.value === input.format) ? null : "Elegí un formato."
    case "photo":
      if (!input.photo) return "Subí una foto tuya para el anuncio."
      if (!(L.photoTypes as readonly string[]).includes(input.photo.type)) return "La foto tiene que ser JPG, PNG o WebP."
      if (input.photo.size > L.photoMaxBytes) return "La foto pesa demasiado. Probá con otra."
      return null
    case "name": {
      const n = clean(input.name)
      if (n.length < 2) return "Poné tu nombre."
      if (n.length > L.nameMax) return `El nombre puede tener hasta ${L.nameMax} caracteres.`
      return null
    }
    case "role":
      return clean(input.role).length > L.roleMax ? `Hasta ${L.roleMax} caracteres.` : null
    case "bio": {
      const b = input.bio.trim()
      if (b.length < L.bioMin) return `Contanos un poco de vos (mínimo ${L.bioMin} caracteres).`
      if (b.length > L.bioMax) return `La bio puede tener hasta ${L.bioMax} caracteres.`
      return null
    }
    case "link":
    case "prev": {
      const v = (field === "link" ? input.link : input.prev).trim()
      return !v || isHttpsUrl(v) ? null : "Los links tienen que empezar con https://"
    }
    case "dates": {
      const d = [...new Set(input.dates)]
      if (d.length === 0) return "Marcá al menos un martes."
      if (d.length > L.maxDates) return "Marcá menos martes."
      if (d.some((x) => !/^\d{4}-\d{2}-\d{2}$/.test(x))) return "Hay una fecha que no reconocemos."
      if (allowedDates && d.some((x) => !allowedDates.includes(x)))
        return "Uno de los martes que marcaste ya no está libre. Revisá las fechas."
      return null
    }
    case "contact":
      return isEmailOrWhatsApp(input.contact) ? null : "Dejá un correo o un WhatsApp para coordinar."
    case "consent":
      return input.consent ? null : "Necesitamos tu visto bueno para grabarla."
  }
}

/** Primer error de un paso del formulario, o null. */
export function checkStep(step: number, input: ProposalInput, allowedDates: string[] | null = null): ProposalError | null {
  for (const field of PROPOSAL_STEPS[step] ?? []) {
    const message = checkField(field, input, allowedDates)
    if (message) return { field, message }
  }
  return null
}

/** Valida todo y devuelve lo que se guarda (sin la foto). */
export function parseProposal(
  input: ProposalInput,
  allowedDates: string[] | null,
): { ok: true; data: ProposalData } | ({ ok: false } & ProposalError) {
  for (let step = 0; step < PROPOSAL_STEPS.length; step++) {
    const error = checkStep(step, input, allowedDates)
    if (error) return { ok: false, ...error }
  }
  const role = clean(input.role)
  const link = input.link.trim()
  const prev = input.prev.trim()
  return {
    ok: true,
    data: {
      title: clean(input.title),
      takeaways: input.takeaways.map(clean).filter(Boolean),
      level: input.level,
      format: input.format,
      speaker_name: clean(input.name),
      speaker_role: role || null,
      bio: input.bio.trim(),
      profile_url: link || null,
      previous_talk_url: prev || null,
      dates: [...new Set(input.dates)].sort(),
      contact: input.contact.trim(),
      recording_consent: true,
    },
  }
}
