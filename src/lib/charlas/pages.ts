// Páginas de Builders en Vivo: /charlas y /charlas/<fecha>-<tema>.
// Puro: lo corre `npm test`.
import { speakerSlug } from "./feed.ts"

export const CHARLAS_PATH = "/charlas"

/** Lo más largo que puede ser la parte del tema en el link. */
const TOPIC_SLUG_MAX = 60
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/

type Slugged = { dateKey: string; topic: string }

/**
 * "2026-11-10-rag-en-produccion". La fecha identifica la charla (hay una por
 * martes); el tema es para la gente y para Google, y puede cambiar en Luma.
 */
export function talkSlug(talk: Slugged): string {
  let topic = speakerSlug(talk.topic)
  if (topic.length > TOPIC_SLUG_MAX) {
    const cut = topic.slice(0, TOPIC_SLUG_MAX + 1)
    const lastDash = cut.lastIndexOf("-")
    topic = (lastDash > 0 ? cut.slice(0, lastDash) : cut.slice(0, TOPIC_SLUG_MAX)).replace(/-+$/, "")
  }
  return topic ? `${talk.dateKey}-${topic}` : talk.dateKey
}

export function talkPath(talk: Slugged): string {
  return `${CHARLAS_PATH}/${talkSlug(talk)}`
}

/**
 * La charla de ese link, por su fecha. `canonical: false` si el tema del link
 * ya no es el de Luma: la página redirige al link actual.
 */
export function findTalkBySlug<T extends Slugged>(talks: T[], slug: string): { talk: T; canonical: boolean } | null {
  const dateKey = slug.slice(0, 10)
  if (!DATE_KEY.test(dateKey) || (slug.length > 10 && slug[10] !== "-")) return null
  const sameDay = talks.filter((t) => t.dateKey === dateKey)
  const exact = sameDay.find((t) => talkSlug(t) === slug)
  if (exact) return { talk: exact, canonical: true }
  return sameDay[0] ? { talk: sameDay[0], canonical: false } : null
}

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be", "www.youtube-nocookie.com", "youtube-nocookie.com"])
const VIDEO_ID = /^[A-Za-z0-9_-]{6,20}$/

/** El id del video de un link de YouTube (watch, youtu.be, live, embed). "" si no es uno. */
export function youTubeId(url: string): string {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return ""
  }
  if (parsed.protocol !== "https:" || !YOUTUBE_HOSTS.has(parsed.hostname)) return ""
  const parts = parsed.pathname.split("/").filter(Boolean)
  let id = ""
  if (parsed.hostname === "youtu.be") id = parts[0] ?? ""
  else if (parts[0] === "watch") id = parsed.searchParams.get("v") ?? ""
  else if (parts[0] === "live" || parts[0] === "embed" || parts[0] === "shorts") id = parts[1] ?? ""
  return VIDEO_ID.test(id) ? id : ""
}

/** La grabación: la que trae la descripción en Luma o, si no, la que se cargó en el panel. */
export function talkRecording(talk: { dateKey: string; recording: string }, recordings: Record<string, string>): string {
  return talk.recording || recordings[talk.dateKey] || ""
}

/** La charla de antes y la de después, por fecha. */
export function neighbors<T extends { dateKey: string }>(talks: T[], current: T): { prev: T | null; next: T | null } {
  const sorted = [...talks].sort((a, b) => a.dateKey.localeCompare(b.dateKey))
  const index = sorted.indexOf(current)
  return {
    prev: index > 0 ? sorted[index - 1] : null,
    next: index >= 0 && index < sorted.length - 1 ? sorted[index + 1] : null,
  }
}

/** "Ana", "Ana y Luis", "Ana, Luis y Sofi". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? ""
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`
}

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]

/** "martes" a partir de YYYY-MM-DD (la fecha ya está en hora de Guatemala). */
export function weekdayName(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number)
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] ?? ""
}
