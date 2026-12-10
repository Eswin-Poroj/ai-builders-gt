// Validación del perfil (/bienvenida y, después, /perfil). Refleja las reglas de
// public.complete_onboarding. Sin imports a propósito: se prueba con `npm test`
// (Node sin bundler). La pertenencia de cada tema a la lista la revisa quien
// llama con `parseTopics` (src/lib/topics.ts); aquí solo el conteo.

export const RESERVED_HANDLES = [
  "entrar",
  "salir",
  "perfil",
  "bienvenida",
  "nuevo",
  "editar",
  "admin",
  "api",
  "auth",
  "builders",
  "proyectos",
] as const

export const PROFILE_LIMITS = {
  nameMin: 2,
  nameMax: 80,
  handleMax: 40,
  headlineMax: 80,
  locationMax: 60,
  topicsMax: 3,
  urlMax: 300,
} as const

export const DEPARTAMENTOS = [
  "Alta Verapaz",
  "Baja Verapaz",
  "Chimaltenango",
  "Chiquimula",
  "El Progreso",
  "Escuintla",
  "Guatemala",
  "Huehuetenango",
  "Izabal",
  "Jalapa",
  "Jutiapa",
  "Petén",
  "Quetzaltenango",
  "Quiché",
  "Retalhuleu",
  "Sacatepéquez",
  "San Marcos",
  "Santa Rosa",
  "Sololá",
  "Suchitepéquez",
  "Totonicapán",
  "Zacapa",
] as const

export type ProfileContacts = {
  whatsapp: string
  linkedin_url: string
  share_email: boolean
  share_whatsapp: boolean
  share_linkedin: boolean
}

export type ProfileInput = {
  display_name: string
  handle: string
  headline: string
  location: string
  topics: string[]
  avatar_path: string
  contacts: ProfileContacts
}

export type ProfileErrors = Partial<Record<keyof ProfileInput, string>>

export type ProfileResult = { ok: true; value: ProfileInput } | { ok: false; errors: ProfileErrors }

const HANDLE_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/
const WHATSAPP_RE = /^\+?[0-9][0-9 ()-]{4,28}[0-9]$/

const squash = (v: string) => v.replace(/\s+/g, " ").trim()
const isReserved = (h: string) => (RESERVED_HANDLES as readonly string[]).includes(h)

/** "Sofía Ajú" -> "sofia-aju". Siempre devuelve un handle válido y no reservado. */
export function toHandle(name: string): string {
  let base = (name ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, PROFILE_LIMITS.handleMax)
    .replace(/-+$/g, "")
  if (!base) return "builder"
  if (base.length < 3 || isReserved(base)) base = `${base}-gt`
  return base
}

export function validateProfile(
  input: ProfileInput,
  opts: { requireHandle: boolean; requirePhoto: boolean },
): ProfileResult {
  const errors: ProfileErrors = {}

  const display_name = squash(input.display_name ?? "")
  if (display_name.length < PROFILE_LIMITS.nameMin || display_name.length > PROFILE_LIMITS.nameMax) {
    errors.display_name = "Tu nombre tiene que tener entre 2 y 80 caracteres."
  }

  const handle = (input.handle ?? "").trim().toLowerCase()
  if (handle === "" && !opts.requireHandle) {
    // sin cambio de usuario
  } else if (isReserved(handle)) {
    errors.handle = "Elegí otro usuario: ese está reservado."
  } else if (!HANDLE_RE.test(handle)) {
    errors.handle = "El usuario va en minúsculas, sin tildes ni espacios: de 3 a 40 letras, números o guiones."
  }

  const headline = squash(input.headline ?? "")
  if (headline.length > PROFILE_LIMITS.headlineMax) {
    errors.headline = "La línea puede tener hasta 80 caracteres."
  }

  const location = squash(input.location ?? "")
  if (location.length > PROFILE_LIMITS.locationMax) {
    errors.location = "El departamento puede tener hasta 60 caracteres."
  } else if (location && !(DEPARTAMENTOS as readonly string[]).includes(location)) {
    errors.location = "Elegí un departamento de la lista."
  }

  const topics = [...new Set(input.topics ?? [])]
  if (topics.length > PROFILE_LIMITS.topicsMax) errors.topics = "Elegí hasta 3 temas."

  const avatar_path = (input.avatar_path ?? "").trim()
  if (opts.requirePhoto && !avatar_path) errors.avatar_path = "Falta tu foto."

  const c = input.contacts
  const whatsapp = squash(c?.whatsapp ?? "")
  const linkedin_url = (c?.linkedin_url ?? "").trim()
  const share_email = c?.share_email === true
  const share_whatsapp = c?.share_whatsapp === true
  const share_linkedin = c?.share_linkedin === true
  if (whatsapp && !WHATSAPP_RE.test(whatsapp)) {
    errors.contacts = "Revisá el número de WhatsApp (por ejemplo +502 5555 5555)."
  } else if (linkedin_url && (!/^https:\/\/\S+$/.test(linkedin_url) || linkedin_url.length > PROFILE_LIMITS.urlMax)) {
    errors.contacts = "El link de LinkedIn tiene que empezar con https://"
  } else if (!(share_email || share_whatsapp || share_linkedin)) {
    errors.contacts = "Elegí al menos un contacto para compartir."
  } else if (share_whatsapp && !whatsapp) {
    errors.contacts = "Escribí tu número de WhatsApp o desmarcalo."
  } else if (share_linkedin && !linkedin_url) {
    errors.contacts = "Pegá el link de tu LinkedIn o desmarcalo."
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: {
      display_name,
      handle,
      headline,
      location,
      topics,
      avatar_path,
      contacts: { whatsapp, linkedin_url, share_email, share_whatsapp, share_linkedin },
    },
  }
}
