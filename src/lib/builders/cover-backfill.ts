// El relleno de portadas de los libros que se guardaron sin ISBN y sin portada
// buscada (cron /api/cron/portadas). Puro: la búsqueda y el guardado llegan de
// afuera. Sin imports de Next ni de Supabase: lo corre `npm test`.
import type { CoverLookup } from "./books.ts"

type Pending = { builder_id: string; handle: string; title: string; author?: string }

/** Guarda la portada de un libro; false si el libro ya cambió. */
export type SaveCover = (builderId: string, title: string, cover: number) => Promise<boolean>

export type FillResult = {
  checked: number
  /** Portadas encontradas y guardadas. */
  found: number
  /** Se buscó y Open Library no tenía portada (queda 0). */
  none: number
  /** La búsqueda falló: se vuelve a intentar la próxima vez. */
  failed: number
  /** Perfiles con portada nueva, para revalidarlos. */
  handles: string[]
}

const isPending = (row: unknown): row is Pending => {
  const r = row as Partial<Pending> | null
  return Boolean(r && typeof r.builder_id === "string" && typeof r.handle === "string" && typeof r.title === "string" && r.title)
}

/** Uno por uno, para no cargar a Open Library. */
export async function fillCovers(backlog: unknown[], lookup: CoverLookup, save: SaveCover): Promise<FillResult> {
  const result: FillResult = { checked: 0, found: 0, none: 0, failed: 0, handles: [] }
  for (const row of backlog) {
    if (!isPending(row)) continue
    result.checked++
    const cover = await lookup(row.title, row.author)
    if (cover === undefined) {
      result.failed++
      continue
    }
    const saved = await save(row.builder_id, row.title, cover ?? 0)
    if (!saved) continue
    if (cover) {
      result.found++
      if (!result.handles.includes(row.handle)) result.handles.push(row.handle)
    } else {
      result.none++
    }
  }
  return result
}
