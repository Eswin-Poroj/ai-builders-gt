// Datos estructurados (schema.org, JSON-LD) para Google: el perfil de cada
// builder, las próximas charlas de Builders en Vivo y la página de cada una. Puro y sin imports: lo
// corre `npm test`. Las páginas lo pintan con <JsonLdScript>.

/**
 * El JSON para un <script type="application/ld+json">. Escapa < y > porque
 * la bio y el rol los escribe cada builder: sin esto, "</script>" en una bio
 * cerraría la etiqueta.
 */
export function jsonLdHtml(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e")
}

const absolute = (siteUrl: string, url: string) => (/^https?:\/\//.test(url) ? url : `${siteUrl}${url}`)
const orgRef = (siteUrl: string, name: string) => ({ "@type": "Organization", "@id": `${siteUrl}#org`, name })

export type ProfileInput = {
  siteUrl: string
  /** /builders/<usuario> */
  path: string
  name: string
  headline?: string | null
  bio?: string | null
  location?: string | null
  /** Ruta del sitio (/home/...) o URL completa. */
  imageUrl?: string | null
  /** Sus redes; solo se usan las https. */
  sameAs?: string[]
  orgName: string
}

/** ProfilePage con la persona: Google lo usa para mostrar el perfil con nombre, foto y redes. */
export function profileJsonLd(input: ProfileInput) {
  const url = `${input.siteUrl}${input.path}`
  const sameAs = (input.sameAs ?? []).filter((href) => href.startsWith("https://"))
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    url,
    mainEntity: {
      "@type": "Person",
      name: input.name,
      url,
      ...(input.headline ? { jobTitle: input.headline } : {}),
      ...(input.bio ? { description: input.bio } : {}),
      ...(input.imageUrl ? { image: absolute(input.siteUrl, input.imageUrl) } : {}),
      ...(input.location ? { homeLocation: { "@type": "Place", name: input.location } } : {}),
      ...(sameAs.length ? { sameAs } : {}),
      memberOf: orgRef(input.siteUrl, input.orgName),
    },
  }
}

export type TalkInput = { topic: string; speakers: string[]; start: Date; url: string }

/**
 * Las próximas charlas como eventos en línea y gratis (Google las puede
 * mostrar en la búsqueda de eventos). Solo las que tienen link de Luma.
 */
export function talksJsonLd(input: {
  siteUrl: string
  orgName: string
  seriesName: string
  talks: TalkInput[]
  now: Date
  limit?: number
}) {
  return input.talks
    .filter((t) => t.url && t.start.getTime() > input.now.getTime())
    .sort((a, b) => a.start.getTime() - b.start.getTime())
    .slice(0, input.limit ?? 4)
    .map((t) => ({
      "@context": "https://schema.org",
      "@type": "Event",
      name: t.topic,
      description: t.speakers.length
        ? `${input.seriesName}: ${t.topic}, con ${joinNames(t.speakers)}.`
        : `${input.seriesName}: ${t.topic}.`,
      startDate: t.start.toISOString(),
      eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
      eventStatus: "https://schema.org/EventScheduled",
      isAccessibleForFree: true,
      url: t.url,
      location: { "@type": "VirtualLocation", url: t.url },
      organizer: { ...orgRef(input.siteUrl, input.orgName), url: input.siteUrl },
      ...(t.speakers.length ? { performer: t.speakers.map((name) => ({ "@type": "Person", name })) } : {}),
    }))
}

export type TalkPageInput = {
  siteUrl: string
  orgName: string
  seriesName: string
  /** /charlas/<fecha>-<tema> */
  path: string
  topic: string
  /** `profilePath` si la persona tiene perfil publicado (/builders/...). */
  speakers: { name: string; profilePath?: string }[]
  start: Date
  /** Página del evento en Luma; "" si no hay. */
  lumaUrl: string
  /** Id del video en YouTube; "" si todavía no hay grabación. */
  videoId: string
}

/**
 * La página de una charla: el evento (en línea y gratis) y, si ya está en
 * YouTube, el video, para que Google lo muestre con su miniatura.
 */
export function talkPageJsonLd(input: TalkPageInput): Record<string, unknown>[] {
  const url = `${input.siteUrl}${input.path}`
  const names = input.speakers.map((s) => s.name)
  const description = names.length
    ? `${input.seriesName}: ${input.topic}, con ${joinNames(names)}.`
    : `${input.seriesName}: ${input.topic}.`
  const event: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: input.topic,
    description,
    startDate: input.start.toISOString(),
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    isAccessibleForFree: true,
    url,
    location: { "@type": "VirtualLocation", url: input.lumaUrl || url },
    organizer: { ...orgRef(input.siteUrl, input.orgName), url: input.siteUrl },
  }
  if (input.speakers.length) {
    event.performer = input.speakers.map((s) =>
      s.profilePath
        ? { "@type": "Person", name: s.name, url: absolute(input.siteUrl, s.profilePath) }
        : { "@type": "Person", name: s.name },
    )
  }
  if (!input.videoId) return [event]
  const video = {
    "@context": "https://schema.org",
    "@type": "VideoObject",
    name: input.topic,
    description,
    uploadDate: input.start.toISOString(),
    thumbnailUrl: `https://i.ytimg.com/vi/${input.videoId}/hqdefault.jpg`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${input.videoId}`,
    contentUrl: `https://www.youtube.com/watch?v=${input.videoId}`,
    publisher: orgRef(input.siteUrl, input.orgName),
  }
  return [event, video]
}

function joinNames(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`
}
