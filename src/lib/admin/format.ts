// Fechas del panel, siempre en hora de Guatemala. Sin imports: lo corre `npm test`.

const DAY = new Intl.DateTimeFormat("es-GT", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
const STAMP = new Intl.DateTimeFormat("es-GT", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/Guatemala",
})

/** "lunes 26 de enero" para una fecha aaaa-mm-dd (sin desfase de zona). */
export function talkDate(iso: string): string {
  return DAY.format(new Date(`${iso}T12:00:00Z`))
}

const joinList = (items: string[], word: string) =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${word} ${items[items.length - 1]}`

/** Una lista legible: "a", "a o b", "a, b o c". */
export const orList = (items: string[]) => joinList(items, "o")

/** "Ana", "Ana y Luis", "Ana, Luis y Sofi". */
export const andList = (items: string[]) => joinList(items, "y")

/** "27 dic, 11:46 a. m." en hora de Guatemala. */
export function stamp(iso: string): string {
  return STAMP.format(new Date(iso))
}

/** Iniciales para cuando no hay foto: "Andrea Tzoc" → "AT". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("")
}
