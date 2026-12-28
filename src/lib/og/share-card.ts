// La tarjeta que se ve al compartir aibuildersgt.com (opengraph-image): las
// caras de la red en constelación, como en la home. Puro (sin imports): lo
// corre `npm test`. Las fotos y el conteo salen de la base.

export const OG_SIZE = { width: 1200, height: 630 } as const

/** Dónde va cada cara (centro y diámetro, en px). La primera es la más grande. */
export const OG_SLOTS = [
  { x: 900, y: 300, size: 150 },
  { x: 720, y: 170, size: 104 },
  { x: 1065, y: 145, size: 116 },
  { x: 755, y: 455, size: 110 },
  { x: 1075, y: 440, size: 124 },
  { x: 895, y: 90, size: 84 },
  { x: 925, y: 530, size: 92 },
  { x: 1150, y: 290, size: 76 },
  { x: 660, y: 560, size: 64 },
  { x: 1030, y: 580, size: 60 },
] as const

/** Qué caras se unen con una línea (índices de OG_SLOTS). */
export const OG_LINKS: readonly (readonly [number, number])[] = [
  [0, 1],
  [0, 2],
  [0, 3],
  [0, 4],
  [1, 5],
  [5, 2],
  [1, 3],
  [3, 8],
  [3, 6],
  [6, 4],
  [4, 7],
  [2, 7],
  [4, 9],
]

export const OG_COLORS = {
  ink: "#0f0a1e",
  glow: "#2a1361",
  text: "#f6f2ff",
  mist: "#d9cff2",
  lilac: "#c4b5fd",
  mint: "#5eead4",
  line: "rgba(196, 181, 253, 0.38)",
} as const

export type OgPhotoSource = { kind: "file"; path: string } | { kind: "storage"; path: string }

/**
 * De dónde sacar la foto de `builders.avatar_path`: las precargadas viven en
 * public/ (empiezan con /), las subidas en Storage. La tarjeta no dibuja WebP.
 */
export function ogPhotoSource(avatarPath: string | null): OgPhotoSource | null {
  if (!avatarPath || !/\.(jpe?g|png)$/i.test(avatarPath) || avatarPath.includes("..")) return null
  if (avatarPath.startsWith("/")) {
    return /^\/[a-z0-9/_-]+\.(jpe?g|png)$/i.test(avatarPath) ? { kind: "file", path: `public${avatarPath}` } : null
  }
  return { kind: "storage", path: avatarPath }
}

/** "Ya somos 14.": solo cuando hay más de uno. */
export function ogMemberLine(count: number | null): string | null {
  return count && count > 1 ? `Ya somos ${count}.` : null
}
