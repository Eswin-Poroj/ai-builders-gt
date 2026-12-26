// Links del perfil (builders.links, jsonb). Mismas reglas que private.clean_links
// en 20261227120000_perfil_jsonb.sql. Sin imports a propósito: se prueba con
// `npm test` (Node sin bundler).

/** Cada red con los dominios que acepta (el dominio o un subdominio). */
export const LINK_NETWORKS = [
  { key: "linkedin", label: "LinkedIn", domains: ["linkedin.com"], example: "https://linkedin.com/in/tu-usuario" },
  { key: "github", label: "GitHub", domains: ["github.com"], example: "https://github.com/tu-usuario" },
  { key: "x", label: "X", domains: ["x.com", "twitter.com"], example: "https://x.com/tu-usuario" },
  { key: "instagram", label: "Instagram", domains: ["instagram.com"], example: "https://instagram.com/tu-usuario" },
  { key: "youtube", label: "YouTube", domains: ["youtube.com", "youtu.be"], example: "https://youtube.com/@tu-canal" },
  { key: "tiktok", label: "TikTok", domains: ["tiktok.com"], example: "https://tiktok.com/@tu-usuario" },
  { key: "facebook", label: "Facebook", domains: ["facebook.com"], example: "https://facebook.com/tu-usuario" },
  { key: "threads", label: "Threads", domains: ["threads.net", "threads.com"], example: "https://threads.net/@tu-usuario" },
  { key: "bluesky", label: "Bluesky", domains: ["bsky.app"], example: "https://bsky.app/profile/tu-usuario" },
  { key: "huggingface", label: "Hugging Face", domains: ["huggingface.co"], example: "https://huggingface.co/tu-usuario" },
  { key: "kaggle", label: "Kaggle", domains: ["kaggle.com"], example: "https://kaggle.com/tu-usuario" },
  { key: "gitlab", label: "GitLab", domains: ["gitlab.com"], example: "https://gitlab.com/tu-usuario" },
  { key: "medium", label: "Medium", domains: ["medium.com"], example: "https://medium.com/@tu-usuario" },
  { key: "devto", label: "DEV", domains: ["dev.to"], example: "https://dev.to/tu-usuario" },
  { key: "behance", label: "Behance", domains: ["behance.net"], example: "https://behance.net/tu-usuario" },
  { key: "dribbble", label: "Dribbble", domains: ["dribbble.com"], example: "https://dribbble.com/tu-usuario" },
] as const

export type NetworkKey = (typeof LINK_NETWORKS)[number]["key"]

export const WEBSITE_KEY = "website"
export const OTHERS_KEY = "otros"
export const WEBSITE_LABEL = "Sitio web"

export const LINK_LIMITS = { othersMax: 3, labelMax: 30, urlMax: 300 } as const

export type OtherLink = { label: string; url: string }

/** La forma de builders.links: una URL por red, el sitio web y hasta 3 otros. */
export type ProfileLinks = Partial<Record<NetworkKey | typeof WEBSITE_KEY, string>> & { otros?: OtherLink[] }

export const LINK_ERROR = {
  https: "Los links tienen que empezar con https://",
  domain: (label: string) => `Ese link no es de ${label}.`,
  otherLabel: "Ponele un nombre a cada link extra (hasta 30 caracteres).",
  otherUrl: "Cada link extra necesita su dirección con https://",
  othersMax: "Podés agregar hasta 3 links extra.",
} as const

const squash = (v: string) => (v ?? "").replace(/\s+/g, " ").trim()

/** Dominio en minúsculas de una URL https bien formada (sin usuario@), o null. Igual que private.url_host. */
export function linkHost(url: string): string | null {
  const m = /^https:\/\/([A-Za-z0-9.-]+)(:[0-9]+)?([/?#]\S*)?$/.exec(url ?? "")
  return m ? m[1].toLowerCase() : null
}

function inDomains(host: string | null, domains: readonly string[]) {
  return host !== null && domains.some((d) => host === d || host.endsWith(`.${d}`))
}

export function networkLabel(key: string): string {
  if (key === WEBSITE_KEY) return WEBSITE_LABEL
  return LINK_NETWORKS.find((n) => n.key === key)?.label ?? key
}

export type LinksInput = { networks: Record<string, string>; others: { label?: string; url?: string }[] }
export type LinksResult = { ok: true; value: ProfileLinks } | { ok: false; error: string; field?: string }

/** Limpia y valida lo que llega del formulario. Vacíos se ignoran. */
export function validateLinks(input: LinksInput): LinksResult {
  const value: ProfileLinks = {}
  for (const [key, raw] of Object.entries(input.networks ?? {})) {
    const url = (raw ?? "").trim()
    if (!url) continue
    const host = linkHost(url)
    if (!host || url.length > LINK_LIMITS.urlMax) return { ok: false, error: LINK_ERROR.https, field: key }
    if (key === WEBSITE_KEY) {
      value.website = url
      continue
    }
    const network = LINK_NETWORKS.find((n) => n.key === key)
    if (!network) return { ok: false, error: LINK_ERROR.https, field: key }
    if (!inDomains(host, network.domains)) return { ok: false, error: LINK_ERROR.domain(network.label), field: key }
    value[network.key] = url
  }
  const others: OtherLink[] = []
  for (const raw of input.others ?? []) {
    const label = squash(raw.label ?? "")
    const url = (raw.url ?? "").trim()
    if (!label && !url) continue
    if (!label || label.length > LINK_LIMITS.labelMax) return { ok: false, error: LINK_ERROR.otherLabel, field: OTHERS_KEY }
    if (!url || !linkHost(url) || url.length > LINK_LIMITS.urlMax) return { ok: false, error: LINK_ERROR.otherUrl, field: OTHERS_KEY }
    others.push({ label, url })
  }
  if (others.length > LINK_LIMITS.othersMax) return { ok: false, error: LINK_ERROR.othersMax, field: OTHERS_KEY }
  if (others.length > 0) value.otros = others
  return { ok: true, value }
}

/** Lo que viene de la base, sin confiar en su forma: solo URLs https. */
export function parseLinks(raw: unknown): ProfileLinks {
  const out: ProfileLinks = {}
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out
  const obj = raw as Record<string, unknown>
  for (const key of [WEBSITE_KEY, ...LINK_NETWORKS.map((n) => n.key)] as const) {
    const v = obj[key]
    if (typeof v === "string" && linkHost(v)) out[key] = v
  }
  if (Array.isArray(obj[OTHERS_KEY])) {
    const others = (obj[OTHERS_KEY] as unknown[]).flatMap((o) => {
      if (!o || typeof o !== "object") return []
      const { label, url } = o as Record<string, unknown>
      return typeof label === "string" && label && typeof url === "string" && linkHost(url) ? [{ label, url }] : []
    })
    if (others.length) out.otros = others
  }
  return out
}

/** Para mostrar: en el orden de LINK_NETWORKS, el sitio web y después los otros. */
export function linkList(links: ProfileLinks): { key: string; label: string; href: string }[] {
  const list: { key: string; label: string; href: string }[] = []
  for (const n of LINK_NETWORKS) {
    const href = links[n.key]
    if (href) list.push({ key: n.key, label: n.label, href })
  }
  if (links.website) list.push({ key: WEBSITE_KEY, label: WEBSITE_LABEL, href: links.website })
  ;(links.otros ?? []).forEach((o, i) => list.push({ key: `${OTHERS_KEY}-${i}`, label: o.label, href: o.url }))
  return list
}
