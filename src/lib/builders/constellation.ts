// Sin imports a propósito: se prueba con `npm test` (Node sin bundler).

export type SkySlot = { x: number; y: number; size: number }

/** Estrellas en la constelación: 24 en escritorio, 14 en celular (< 720 px). */
export const DESKTOP_LIMIT = 24
export const MOBILE_LIMIT = 14

/**
 * Lugares de la constelación, en % del área y diámetro en px. Los 8 primeros
 * son los de los perfiles fijados 1–8 (el orden es su `pinned_rank`); siguen los
 * 10 que ya usaban los speakers de Luma y 6 nuevos. Ninguno se encima con otro.
 */
export const SKY_SLOTS: SkySlot[] = [
  { x: 28, y: 30, size: 108 },
  { x: 14, y: 64, size: 78 },
  { x: 62, y: 16, size: 86 },
  { x: 40, y: 82, size: 72 },
  { x: 82, y: 40, size: 92 },
  { x: 70, y: 80, size: 80 },
  { x: 50, y: 48, size: 96 },
  { x: 90, y: 68, size: 70 },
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
  { x: 31, y: 5, size: 50 },
  { x: 5, y: 79, size: 50 },
  { x: 48, y: 5, size: 48 },
  { x: 76, y: 57, size: 48 },
  { x: 95, y: 28, size: 46 },
  { x: 95, y: 52, size: 46 },
]

export type SkyCandidate = { id: string; pinnedRank: number | null; lastActiveAt: string }

/** Ids en orden de lugar: primero los fijos por rango, después los más activos. Máximo 24. */
export function rankForSky(rows: SkyCandidate[]): string[] {
  const pinned = rows
    .filter((r) => r.pinnedRank !== null)
    .sort((a, b) => a.pinnedRank! - b.pinnedRank!)
  const rest = rows
    .filter((r) => r.pinnedRank === null)
    .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt))
  return [...pinned, ...rest].slice(0, DESKTOP_LIMIT).map((r) => r.id)
}
