export const TOPICS = [
  "robots",
  "agentes",
  "producto",
  "infraestructura",
  "educacion",
  "startups",
  "lenguas-mayas",
  "agro",
  "salud",
  "pymes",
] as const

export type Topic = (typeof TOPICS)[number]

export const TOPIC_LABEL: Record<Topic, string> = {
  robots: "Robots",
  agentes: "Agentes",
  producto: "Producto",
  infraestructura: "Infraestructura",
  educacion: "Educación",
  startups: "Startups",
  "lenguas-mayas": "Lenguas mayas",
  agro: "Agro",
  salud: "Salud",
  pymes: "Pymes",
}

const MAX_CATEGORY_TOPICS = 3

const OLD_CATEGORY_TOPICS = new Map<string, readonly Topic[]>([
  ["lenguas-mayas", ["lenguas-mayas"]],
  ["rural-agricola", ["agro"]],
  ["pymes", ["pymes"]],
  ["salud-educacion", ["salud", "educacion"]],
  ["otro", []],
])

export function isTopic(v: unknown): v is Topic {
  return typeof v === "string" && (TOPICS as readonly string[]).includes(v)
}

export function parseTopics(values: unknown, min: number, max: number): Topic[] | null {
  if (!Array.isArray(values) || !values.every(isTopic)) return null
  const unique = [...new Set<Topic>(values)]
  if (unique.length < min || unique.length > max) return null
  return unique
}

export function categoriesToTopics(categories: string[]): Topic[] {
  const topics: Topic[] = []
  for (const category of categories) {
    for (const topic of OLD_CATEGORY_TOPICS.get(category) ?? []) {
      if (!topics.includes(topic)) topics.push(topic)
    }
  }
  return topics.slice(0, MAX_CATEGORY_TOPICS)
}
