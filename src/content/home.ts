import { COMMUNITY_WHATSAPP_URL } from "@/content/community"
import { longDateLabel, speakerSlug, type PastSpeaker, type SeasonConfig } from "@/lib/charlas/feed"

/* ---------- Enlaces ---------- */

export const HOME_LINKS = {
  proposeTalk: "/charlas/proponer",
  submitProject: "/proyectos/enviar",
  recordings: "https://www.youtube.com/@AIBuildersGT",
  whatsapp: COMMUNITY_WHATSAPP_URL,
}

/* ---------- Charlas ---------- */

/** Pausas y fechas apartadas de Builders en Vivo. Editar cada temporada. */
export const CHARLAS_SEASON: SeasonConfig = {
  reserved: [{ date: "2026-12-15", label: "Cierre de temporada" }],
  breaks: [
    { from: "2026-12-16", to: "2027-01-04", label: "Pausa de fin de año. Volvemos el martes 5 de enero." },
  ],
}

/**
 * Foto de cada speaker, por el nombre tal como va en el título de Luma
 * ("Builders en Vivo: [Tema] con [Speaker]"). La clave es speakerSlug(nombre).
 * Las nuevas no hace falta agregarlas acá: basta con subirlas al bucket
 * público `speaker-photos` de Supabase como `<speakerSlug>.jpg`.
 */
export const SPEAKER_PHOTOS: Record<string, string> = {
  "ludwing-ixcayau": "/home/builders/ludwing-ixcayau.jpg",
  "victor-marroquin": "/home/builders/victor-marroquin.jpg",
  "marvin-mazariegos": "/home/builders/marvin-mazariegos.jpg",
  "jossemar-cordero": "/home/builders/jossemar-cordero.jpg",
  "kenneth-martinez": "/home/builders/kenneth-martinez.jpg",
  "oscar-barajas": "/home/builders/oscar-barajas.jpg",
  "julio-morales": "/home/builders/julio-morales.jpg",
  "rocio-magana": "/home/builders/rocio-magana.jpg",
  "cristian-lavarreda": "/home/builders/cristian-lavarreda.jpg",
}

/**
 * Grabaciones en YouTube por fecha de la charla (YYYY-MM-DD, hora de Guatemala).
 * Para las nuevas no hace falta tocar esto: basta con pegar el link de YouTube
 * en la descripción del evento en Luma y la franja lo toma sola.
 */
export const TALK_RECORDINGS: Record<string, string> = {
  "2026-10-13": "https://www.youtube.com/watch?v=_Y1rS3lDpDE",
  "2026-10-20": "https://www.youtube.com/watch?v=F9QWZ7SRf8U",
  "2026-10-27": "https://www.youtube.com/watch?v=gXzQXcZhrQw",
  "2026-11-03": "https://www.youtube.com/watch?v=G0CYc40BWK4",
  "2026-11-10": "https://www.youtube.com/watch?v=b6bY0bTZ8AQ",
}

/* ---------- Builders (hero y ficha) ---------- */

export type Builder = {
  id: string
  name: string
  role: string
  tags: string[]
  /** Posición en la constelación, en % del área, y diámetro en px. */
  x: number
  y: number
  size: number
  photo: string
  trail: { when: string; what: string }[]
  books: string[]
  links: { label: string; href: string }[]
  project: { title: string; line: string } | null
}

const XELA = { when: "19 y 20 de septiembre de 2026", what: "Speaker en el Building with AI Summit, en Xela" }

export const TOPICS = ["robots", "agentes", "producto", "infraestructura", "educación", "startups"]

export const BUILDERS: Builder[] = [
  {
    id: "yeffri",
    name: "Yeffri Salazar",
    role: "Arduino Guatemala",
    tags: ["robots", "hardware", "educación"],
    x: 28, y: 30, size: 108,
    photo: "/home/builders/yeffri-salazar.jpg",
    trail: [XELA, { when: "Diciembre de 2026", what: "Compartió Hermes en el grupo" }],
    books: [],
    links: [{ label: "LinkedIn", href: "https://www.linkedin.com/in/yeffrimic" }],
    project: { title: "Hermes", line: "Robot humanoide con IA hecho en Guatemala, para enseñar robótica." },
  },
  {
    id: "giovanni",
    name: "Giovanni Castillo",
    role: "CREABOT",
    tags: ["robots", "educación"],
    x: 14, y: 64, size: 78,
    photo: "/home/builders/giovanni-castillo.jpg",
    trail: [XELA], books: [], links: [], project: null,
  },
  {
    id: "diego",
    name: "Diego Rosales",
    role: "SpaceX Ambassador, cofundador de DDR Innova",
    tags: ["agentes", "startups"],
    x: 62, y: 16, size: 86,
    photo: "/home/builders/diego-rosales.jpg",
    trail: [XELA], books: [], links: [], project: null,
  },
  {
    id: "cristina",
    name: "Cristina Coutiño",
    role: "Docente universitaria",
    tags: ["educación"],
    x: 40, y: 82, size: 72,
    photo: "/home/builders/cristina-coutino.jpg",
    trail: [XELA], books: [], links: [], project: null,
  },
  {
    id: "ludwing",
    name: "Ludwing Ixcayau",
    role: "Speaker de Builders en Vivo",
    tags: ["producto", "startups"],
    x: 82, y: 40, size: 92,
    photo: "/home/builders/ludwing-ixcayau.jpg",
    trail: [{ when: "13 de octubre de 2026", what: "Un problema compartido, una oportunidad de negocio" }],
    books: ["The Design of Everyday Things", "The Lean Startup", "The Innovator’s Dilemma", "Scaling Up"],
    links: [], project: null,
  },
  {
    id: "victor",
    name: "Victor Marroquin",
    role: "Speaker de Builders en Vivo",
    tags: ["infraestructura"],
    x: 70, y: 80, size: 80,
    photo: "/home/builders/victor-marroquin.jpg",
    trail: [{ when: "20 de octubre de 2026", what: "Tu infraestructura miente, y la IA le cree" }],
    books: ["El Negociador", "Site Reliability Engineering"],
    links: [], project: null,
  },
  {
    id: "marvin",
    name: "Marvin Mazariegos",
    role: "Speaker de Builders en Vivo",
    tags: ["agentes", "producto"],
    x: 50, y: 48, size: 96,
    photo: "/home/builders/marvin-mazariegos.jpg",
    trail: [{ when: "27 de octubre de 2026", what: "¿Por qué la IA acierta… y por qué se equivoca con tanta seguridad?" }],
    books: ["Co-Intelligence"],
    links: [], project: null,
  },
  {
    id: "jossemar",
    name: "Jossemar Cordero",
    role: "Speaker de Builders en Vivo",
    tags: ["infraestructura"],
    x: 90, y: 68, size: 70,
    photo: "/home/builders/jossemar-cordero.jpg",
    trail: [{ when: "3 de noviembre de 2026", what: "Harness Engineering ABC con KAgent, ADK y AWS Bedrock" }],
    books: ["The Phoenix Project"],
    links: [], project: null,
  },
]

/* ---------- Speakers de Builders en Vivo en la constelación ---------- */

/**
 * Lo que Luma no trae de cada speaker: rol y temas (los temas son los que
 * conectan las líneas de la constelación). Quien no esté acá entra igual, solo
 * como "Speaker de Builders en Vivo" y sin líneas.
 */
export const SPEAKER_PROFILES: Record<string, { role?: string; tags?: string[]; books?: string[] }> = {
  "kenneth-martinez": { tags: ["producto", "agentes"] },
  "oscar-barajas": { tags: ["producto", "infraestructura"] },
  "julio-morales": { tags: ["producto", "startups"] },
  "rocio-magana": { tags: ["startups"] },
  "cristian-lavarreda": { tags: ["infraestructura"] },
}

// Lugares libres de la constelación para los speakers que llegan desde Luma.
const SKY_SLOTS = [
  { x: 12, y: 16, size: 64 },
  { x: 45, y: 22, size: 68 },
  { x: 86, y: 14, size: 62 },
  { x: 30, y: 58, size: 66 },
  { x: 61, y: 65, size: 60 },
  { x: 18, y: 90, size: 58 },
  { x: 57, y: 92, size: 56 },
  { x: 92, y: 90, size: 54 },
  { x: 72, y: 28, size: 52 },
  { x: 6, y: 42, size: 52 },
]

/**
 * BUILDERS más cada persona que ya dio una charla en Luma. Si ya está en
 * BUILDERS, se le suman a su paso por la comunidad las charlas que falten.
 */
export function buildersWithSpeakers(speakers: PastSpeaker[], photos: Record<string, string>): Builder[] {
  const byName = new Map(BUILDERS.map((b) => [speakerSlug(b.name), b]))
  const out = BUILDERS.map((b) => ({ ...b, trail: [...b.trail] }))
  let slot = 0
  for (const sp of speakers) {
    const trail = sp.talks.map((t) => ({ when: longDateLabel(t.dateKey), what: t.topic }))
    const known = byName.get(sp.slug)
    if (known) {
      const target = out.find((b) => b.id === known.id)!
      for (const t of trail) if (!target.trail.some((x) => x.what === t.what)) target.trail.push(t)
      continue
    }
    const place = SKY_SLOTS[slot++]
    if (!place) break
    const profile = SPEAKER_PROFILES[sp.slug] ?? {}
    out.push({
      id: sp.slug,
      name: sp.name,
      role: profile.role ?? "Speaker de Builders en Vivo",
      tags: profile.tags ?? [],
      ...place,
      photo: photos[sp.slug] ?? "",
      trail,
      books: profile.books ?? [],
      links: [],
      project: null,
    })
  }
  return out
}

/* ---------- Aliados ---------- */

export type Ally = {
  name: string
  href: string | null
  logo: string
  width: number
  height: number
  /** Altura a la que se muestra el logo, en px. */
  h: number
  badge?: boolean
}

export const ALLIES: Ally[] = [
  { name: "Universidad Mesoamericana", href: null, logo: "/home/allies/mesoamericana.png", width: 161, height: 160, h: 52 },
  { name: "Arduino Guatemala", href: "https://www.facebook.com/ArduinoGuatemala", logo: "/home/allies/arduino.png", width: 196, height: 160, h: 52 },
  { name: "Python Guatemala", href: "https://www.meetup.com/python-guatemala/", logo: "/home/allies/python.png", width: 160, height: 160, h: 60, badge: true },
  { name: "SpaceX", href: "https://www.spacex.com", logo: "/home/allies/spacex.png", width: 480, height: 59, h: 20 },
  { name: "SMOPS", href: "https://smops.ai/", logo: "/home/allies/smops.png", width: 480, height: 105, h: 30 },
  { name: "Carla Money", href: "https://carla.money", logo: "/home/allies/carla.png", width: 480, height: 172, h: 44 },
  { name: "CREABOT", href: "https://www.creabot.us/", logo: "/home/allies/creabot.png", width: 480, height: 74, h: 24 },
  // La Voz de Xela: fuera del carrusel por ahora. Para volver a mostrarla, quitá el comentario.
  // { name: "La Voz de Xela", href: null, logo: "/home/allies/vozxela.png", width: 480, height: 140, h: 42 },
]

/* ---------- Preguntas ---------- */

export const FAQ: [string, string][] = [
  ["¿Cuánto cuesta?", "Nada. Las charlas, el grupo y los eventos que organizamos hasta ahora han sido gratis."],
  ["¿Tengo que saber programar?", "No para entrar ni para escuchar las charlas."],
  [
    "¿Dónde son los eventos?",
    "Builders en Vivo es en línea por Google Meet, los martes a las 6:00 pm. Los presenciales, como Xela 2026, se anuncian primero en el grupo.",
  ],
  ["¿Cómo doy una charla?", "Proponela en el formulario de charlas: contás el tema, quién sos y qué martes te quedan bien. Armamos la agenda por temporadas."],
  ["¿Cómo aparezco en el mapa?", "Mandá un proyecto que hayás construido con IA. Cuando lo publicamos, aparecés con tu perfil."],
]
