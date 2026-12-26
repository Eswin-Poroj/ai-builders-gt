import type { Topic } from "@/lib/topics"

/** Tarjeta de /builders. */
export type BuilderCard = {
  handle: string
  name: string
  headline: string | null
  topics: Topic[]
  avatarUrl: string | null
}

/** Una estrella de la constelación y su ficha (el tipo de `src/content/home.ts`, más handle y link del proyecto). */
export type Builder = {
  id: string
  handle: string
  name: string
  role: string
  tags: string[]
  /** Posición en la constelación, en % del área, y diámetro en px. */
  x: number
  y: number
  size: number
  photo: string
  trail: { when: string; what: string }[]
  books: string[]
  links: { label: string; href: string }[]
  project: { title: string; line: string; href: string } | null
}

/** Columnas públicas de `builders` (nunca auth_user_id). */
export type BuilderRow = {
  id: string
  handle: string
  display_name: string
  headline: string | null
  location: string | null
  bio: string | null
  avatar_path: string | null
  /** jsonb: se lee con parseLinks. */
  links: unknown
  status: string
  created_at: string
  topics: Topic[] | null
  /** jsonb: se lee con parseBooks. */
  books: unknown
  pinned_rank: number | null
  last_active_at: string
  speaker_key: string | null
}
