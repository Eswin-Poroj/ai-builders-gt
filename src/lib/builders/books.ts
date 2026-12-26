// Libros del perfil (builders.books, jsonb). Mismas reglas que private.clean_books
// en 20261227120000_perfil_jsonb.sql. Sin imports a propósito: se prueba con
// `npm test` (Node sin bundler).

export type Book = {
  title: string
  author?: string
  isbn?: string
  /** Enlace de compra, solo de una tienda de BOOK_STORES. */
  url?: string
}

export const BOOK_LIMITS = { max: 5, titleMax: 80, authorMax: 80 } as const

/** Tiendas donde se puede enlazar la compra (el dominio o un subdominio). */
export const BOOK_STORES = [
  { domain: "amazon.com", label: "Amazon" },
  { domain: "amazon.com.mx", label: "Amazon México" },
  { domain: "amazon.es", label: "Amazon España" },
  { domain: "sophosenlinea.com", label: "Sophos" },
  { domain: "artemisedinter.com", label: "Artemis Edinter" },
  { domain: "pacifiko.com", label: "Pacifiko" },
  { domain: "buscalibre.com", label: "Buscalibre" },
  { domain: "books.apple.com", label: "Apple Books" },
  { domain: "play.google.com", label: "Google Play Libros" },
] as const

export const BOOK_ERROR = {
  title: "Cada libro necesita un título.",
  titleLong: "El título puede tener hasta 80 caracteres.",
  authorLong: "El autor puede tener hasta 80 caracteres.",
  isbn: "Revisá el ISBN: son 10 o 13 dígitos (podés dejarlo vacío).",
  url: "El enlace de compra tiene que ser de una de las tiendas de la lista y empezar con https://",
  tooMany: "Podés poner hasta 5 libros.",
} as const

const squash = (v: string) => (v ?? "").replace(/\s+/g, " ").trim()

/** Dominio en minúsculas de una URL https bien formada (sin usuario@), o null. Igual que private.url_host. */
export function urlHost(url: string): string | null {
  const m = /^https:\/\/([A-Za-z0-9.-]+)(:[0-9]+)?([/?#]\S*)?$/.exec(url ?? "")
  return m ? m[1].toLowerCase() : null
}

export function hostIn(host: string | null, domains: readonly string[]): boolean {
  return host !== null && domains.some((d) => host === d || host.endsWith(`.${d}`))
}

/** La tienda de un enlace de compra, o null si no es de la lista. */
export function bookStore(url: string) {
  const host = urlHost(url)
  return BOOK_STORES.find((s) => hostIn(host, [s.domain])) ?? null
}

/** ISBN sin guiones ni espacios; "" si viene vacío; null si no tiene forma de ISBN. */
export function cleanIsbn(value: string): string | null {
  const v = (value ?? "").replace(/[\s-]/g, "").toUpperCase()
  if (!v) return ""
  return /^([0-9]{9}[0-9X]|97[89][0-9]{10})$/.test(v) ? v : null
}

/** Portada de Open Library por ISBN. Con default=false responde 404 si no hay portada. */
export function bookCoverUrl(isbn: string | undefined, size: "S" | "M" | "L" = "M"): string | null {
  return isbn ? `https://covers.openlibrary.org/b/isbn/${encodeURIComponent(isbn)}-${size}.jpg?default=false` : null
}

export type BooksResult = { ok: true; value: Book[] } | { ok: false; error: string }

export type BookInput = { title?: string; author?: string; isbn?: string; url?: string }

/** Limpia y valida lo que llega del formulario. Filas vacías se ignoran. */
export function validateBooks(input: BookInput[]): BooksResult {
  const out: Book[] = []
  for (const raw of input ?? []) {
    const title = squash(raw.title ?? "")
    const author = squash(raw.author ?? "")
    const isbnRaw = raw.isbn ?? ""
    const url = (raw.url ?? "").trim()
    if (!title) {
      if (!author && !isbnRaw.trim() && !url) continue
      return { ok: false, error: BOOK_ERROR.title }
    }
    if (title.length > BOOK_LIMITS.titleMax) return { ok: false, error: BOOK_ERROR.titleLong }
    if (author.length > BOOK_LIMITS.authorMax) return { ok: false, error: BOOK_ERROR.authorLong }
    const isbn = cleanIsbn(isbnRaw)
    if (isbn === null) return { ok: false, error: BOOK_ERROR.isbn }
    if (url && (url.length > 300 || !bookStore(url))) return { ok: false, error: BOOK_ERROR.url }
    if (out.some((b) => b.title.toLowerCase() === title.toLowerCase())) continue
    out.push({ title, ...(author ? { author } : {}), ...(isbn ? { isbn } : {}), ...(url ? { url } : {}) })
  }
  if (out.length > BOOK_LIMITS.max) return { ok: false, error: BOOK_ERROR.tooMany }
  return { ok: true, value: out }
}

/**
 * Lo que viene de la base: acepta la forma nueva y la de antes (títulos sueltos,
 * text[]), para que la app funcione antes y después de la migración.
 */
export function parseBooks(raw: unknown): Book[] {
  if (!Array.isArray(raw)) return []
  const out: Book[] = []
  for (const item of raw) {
    if (typeof item === "string") {
      if (item.trim()) out.push({ title: item.trim() })
      continue
    }
    if (!item || typeof item !== "object") continue
    const b = item as Record<string, unknown>
    if (typeof b.title !== "string" || !b.title.trim()) continue
    out.push({
      title: b.title,
      ...(typeof b.author === "string" && b.author ? { author: b.author } : {}),
      ...(typeof b.isbn === "string" && b.isbn ? { isbn: b.isbn } : {}),
      ...(typeof b.url === "string" && bookStore(b.url) ? { url: b.url } : {}),
    })
  }
  return out
}
