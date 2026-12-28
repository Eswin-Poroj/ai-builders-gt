import "server-only"
// Busca la portada de un libro en Open Library por título y autor, para los
// libros sin ISBN. Nunca lanza: si Open Library tarda o falla, el libro se
// guarda sin portada y el cron de portadas lo vuelve a intentar.
import { coverSearchUrl, parseCoverSearch, type CoverLookup } from "@/lib/builders/books"

/** Open Library pide identificarse; sin esto puede limitar las búsquedas. */
const USER_AGENT = "aibuildersgt.com (https://www.aibuildersgt.com)"
const TIMEOUT_MS = 3000

export const openLibraryCover: CoverLookup = async (title, author) => {
  try {
    const res = await fetch(coverSearchUrl(title, author), {
      headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    })
    if (!res.ok) return undefined
    return parseCoverSearch(await res.json())
  } catch {
    return undefined
  }
}
