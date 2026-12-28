// Charlas de Builders en Vivo a partir del calendario público de Luma (iCal).
// Sin imports a propósito: se prueba con `npm test` (Node sin bundler).

export type LumaEvent = {
  uid: string
  summary: string
  start: Date
  description: string
  location: string
  /** Link a la página del evento en Luma, si se pudo encontrar. */
  url: string
}

export type Talk = {
  uid: string
  topic: string
  speakers: string[]
  start: Date
  /** Fecha en Guatemala, YYYY-MM-DD. */
  dateKey: string
  url: string
  /** Grabación en YouTube, si la descripción del evento en Luma la trae. */
  recording: string
}

export type SeasonConfig = {
  /** Martes con algo ya decidido que no se ofrece para proponer (ej. el cierre). */
  reserved: { date: string; label: string }[]
  /** Rangos sin charlas, ambos inclusive, YYYY-MM-DD. */
  breaks: { from: string; to: string; label: string }[]
}

export type StripItem =
  | { kind: "talk"; talk: Talk; upcoming: boolean }
  | { kind: "open"; dateKey: string }
  | { kind: "reserved"; dateKey: string; label: string }
  | { kind: "break"; label: string }
  | { kind: "divider" }

export const TALK_TITLE_PREFIX = "Builders en Vivo:"
const GT_TZ = "America/Guatemala"
// Guatemala no tiene horario de verano.
const GT_OFFSET = "-06:00"
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

/* ---------- iCal ---------- */

function unfold(text: string): string[] {
  return text.replace(/\r\n/g, "\n").replace(/\n[ \t]/g, "").split("\n")
}

function unescapeText(value: string): string {
  return value
    .replace(/\\n/gi, "\n")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
}

export function parseIcsDate(value: string): Date | null {
  const v = value.trim()
  const dateOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(v)
  if (dateOnly) {
    const [, y, m, d] = dateOnly
    return new Date(`${y}-${m}-${d}T00:00:00${GT_OFFSET}`)
  }
  const dt = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v)
  if (!dt) return null
  const [, y, m, d, hh, mm, ss, z] = dt
  // Luma publica en UTC (con Z). Sin Z (hora local o TZID) asumimos Guatemala.
  const offset = z ? "Z" : GT_OFFSET
  return new Date(`${y}-${m}-${d}T${hh}:${mm}:${ss}${offset}`)
}

const LUMA_EVENT_URL = /https:\/\/(?:lu\.ma|luma\.com)\/(?!event\/)[A-Za-z0-9_-]+/

export function parseIcs(text: string): LumaEvent[] {
  const events: LumaEvent[] = []
  let current: Record<string, { value: string; params: string }> | null = null
  for (const line of unfold(text)) {
    if (line === "BEGIN:VEVENT") {
      current = {}
      continue
    }
    if (line === "END:VEVENT") {
      if (current) {
        const start = current.DTSTART
          ? parseIcsDate(current.DTSTART.value)
          : null
        const status = current.STATUS?.value.toUpperCase()
        if (start && status !== "CANCELLED") {
          const description = unescapeText(current.DESCRIPTION?.value ?? "")
          const location = unescapeText(current.LOCATION?.value ?? "")
          const url =
            current.URL?.value.trim() ||
            LUMA_EVENT_URL.exec(description)?.[0] ||
            (location.startsWith("https://") ? location : "")
          events.push({
            uid: current.UID?.value ?? "",
            summary: unescapeText(current.SUMMARY?.value ?? "").trim(),
            start,
            description,
            location,
            url,
          })
        }
      }
      current = null
      continue
    }
    if (!current) continue
    const colon = line.indexOf(":")
    if (colon < 0) continue
    const head = line.slice(0, colon)
    const semi = head.indexOf(";")
    const name = (semi < 0 ? head : head.slice(0, semi)).toUpperCase()
    const params = semi < 0 ? "" : head.slice(semi + 1)
    current[name] = { value: line.slice(colon + 1), params }
  }
  return events
}

/* ---------- Títulos ---------- */

/**
 * "Builders en Vivo: [Tema] con [Speaker]". El tema puede llevar "con"
 * (ej. "Harness Engineering con KAgent"): el speaker es lo que va después
 * del último " con ". Varios speakers: "con Ana y Luis" o "con Ana, Luis y Sofi".
 */
export function parseTalkTitle(
  summary: string,
  prefix = TALK_TITLE_PREFIX,
): { topic: string; speakers: string[] } | null {
  const s = summary.trim()
  if (!s.toLowerCase().startsWith(prefix.toLowerCase())) return null
  const rest = s.slice(prefix.length).trim()
  const m = /^(.*\S)\s+con\s+(\S.*)$/i.exec(rest)
  if (!m) return null
  const topic = m[1].trim()
  const speakers = m[2]
    .split(/\s*,\s*|\s+y\s+/i)
    .map((x) => x.trim())
    .filter(Boolean)
  if (!topic || speakers.length === 0) return null
  return { topic, speakers }
}

/* ---------- Fechas en Guatemala ---------- */

export function gtDateKey(date: Date): string {
  // en-CA formatea como YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: GT_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date)
}

export function gtTimeLabel(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: GT_TZ,
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0)
  const min = parts.find((p) => p.type === "minute")?.value ?? "00"
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}:${min} ${h < 12 ? "am" : "pm"}`
}

export function dayLabel(dateKey: string): { day: string; month: string } {
  const [, m, d] = dateKey.split("-")
  return { day: String(Number(d)), month: MONTHS[Number(m) - 1] ?? "" }
}

export function addDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function weekday(dateKey: string): number {
  return new Date(`${dateKey}T12:00:00Z`).getUTCDay()
}

/** El martes de esta semana si hoy es martes; si no, el próximo. */
export function nextTuesday(dateKey: string): string {
  return addDays(dateKey, (2 - weekday(dateKey) + 7) % 7)
}

export function inBreak(dateKey: string, season: SeasonConfig) {
  return season.breaks.find((b) => dateKey >= b.from && dateKey <= b.to)
}

/* ---------- Armado ---------- */

const YOUTUBE_URL = /https:\/\/(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)[A-Za-z0-9_-]{6,}/

/** Primer link de YouTube en un texto (la descripción del evento en Luma). */
export function findYouTubeUrl(text: string): string {
  return YOUTUBE_URL.exec(text)?.[0] ?? ""
}

export function talksFromEvents(events: LumaEvent[]): Talk[] {
  const talks: Talk[] = []
  for (const e of events) {
    const parsed = parseTalkTitle(e.summary)
    if (!parsed) continue
    talks.push({
      uid: e.uid,
      topic: parsed.topic,
      speakers: parsed.speakers,
      start: e.start,
      dateKey: gtDateKey(e.start),
      url: e.url,
      recording: findYouTubeUrl(e.description),
    })
  }
  return talks.sort((a, b) => a.start.getTime() - b.start.getTime())
}

/**
 * Franja de la home: próximos `upcoming` martes (charla publicada, reservado
 * o libre), la pausa si cae en medio, y después las charlas pasadas de la más
 * reciente a la más vieja.
 */
export function buildStrip(
  talks: Talk[],
  now: Date,
  season: SeasonConfig,
  upcoming = 3,
): StripItem[] {
  const today = gtDateKey(now)
  const future = talks.filter((t) => t.dateKey >= today)
  const past = talks.filter((t) => t.dateKey < today).reverse()
  const items: StripItem[] = []
  const shownBreaks = new Set<string>()
  const usedTalks = new Set<string>()
  let slots = 0
  let tuesday = nextTuesday(today)

  for (let guard = 0; slots < upcoming && guard < 52; guard++) {
    // Charlas publicadas fuera de martes que caen antes de este martes.
    for (const t of future) {
      if (!usedTalks.has(t.uid + t.dateKey) && t.dateKey < tuesday) {
        usedTalks.add(t.uid + t.dateKey)
        items.push({ kind: "talk", talk: t, upcoming: true })
        slots++
      }
    }
    const onDay = future.filter((t) => t.dateKey === tuesday)
    const pause = inBreak(tuesday, season)
    const reserved = season.reserved.find((r) => r.date === tuesday)
    if (onDay.length) {
      for (const t of onDay) {
        usedTalks.add(t.uid + t.dateKey)
        items.push({ kind: "talk", talk: t, upcoming: true })
      }
      slots++
    } else if (pause) {
      if (!shownBreaks.has(pause.from)) {
        shownBreaks.add(pause.from)
        items.push({ kind: "break", label: pause.label })
      }
    } else if (reserved) {
      items.push({ kind: "reserved", dateKey: tuesday, label: reserved.label })
      slots++
    } else {
      items.push({ kind: "open", dateKey: tuesday })
      slots++
    }
    tuesday = addDays(tuesday, 7)
  }

  if (past.length) {
    items.push({ kind: "divider" })
    for (const t of past) items.push({ kind: "talk", talk: t, upcoming: false })
  }
  return items
}

/**
 * Martes que se pueden proponer: sin charla publicada, sin reservar, fuera de
 * pausas y sin una charla ya asignada en el panel (`scheduled`, YYYY-MM-DD).
 */
export function openTuesdays(
  talks: Talk[],
  now: Date,
  season: SeasonConfig,
  count = 8,
  scheduled: readonly string[] = [],
): string[] {
  const taken = new Set([...talks.map((t) => t.dateKey), ...scheduled])
  const out: string[] = []
  let tuesday = nextTuesday(addDays(gtDateKey(now), 1))
  for (let guard = 0; out.length < count && guard < 104; guard++) {
    if (
      !taken.has(tuesday) &&
      !inBreak(tuesday, season) &&
      !season.reserved.some((r) => r.date === tuesday)
    ) {
      out.push(tuesday)
    }
    tuesday = addDays(tuesday, 7)
  }
  return out
}

export function speakerSlug(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

/* ---------- Speakers que ya pasaron ---------- */

const MONTHS_LONG = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

/** "10 de noviembre de 2026" */
export function longDateLabel(dateKey: string): string {
  const [y, m, d] = dateKey.split("-")
  return `${Number(d)} de ${MONTHS_LONG[Number(m) - 1] ?? ""} de ${y}`
}

export type PastSpeaker = {
  name: string
  slug: string
  /** Sus charlas pasadas, de la más vieja a la más reciente. */
  talks: { dateKey: string; topic: string; url: string }[]
}

/** Cada persona que ya dio una charla (antes de hoy), una sola vez, en orden de su primera charla. */
export function pastSpeakers(talks: Talk[], now: Date): PastSpeaker[] {
  const today = gtDateKey(now)
  const bySlug = new Map<string, PastSpeaker>()
  for (const t of talks) {
    if (t.dateKey >= today) continue
    for (const name of t.speakers) {
      const slug = speakerSlug(name)
      if (!slug) continue
      const entry = bySlug.get(slug) ?? { name, slug, talks: [] }
      if (!entry.talks.some((x) => x.dateKey === t.dateKey)) {
        entry.talks.push({ dateKey: t.dateKey, topic: t.topic, url: t.url })
      }
      bySlug.set(slug, entry)
    }
  }
  return [...bySlug.values()]
}
