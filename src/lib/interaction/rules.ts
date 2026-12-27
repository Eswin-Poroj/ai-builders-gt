// Reglas de la interacción en proyectos (reacciones y conversación). Sin
// imports: lo prueba `npm test`. Los valores son los de
// supabase/migrations/20261228120000_red_entrega_2.sql; rules.test.ts lo revisa.

export const COMMENT_LIMITS = { body: 1000, perHour: 20, offersPerHour: 5 } as const

export const REACTION = { probe: "probe", usaria: "usaria" } as const
export type ReactionKind = (typeof REACTION)[keyof typeof REACTION]
export const REACTION_KINDS: ReactionKind[] = [REACTION.probe, REACTION.usaria]

export const COMMENT_KIND = { comment: "comment", offer: "offer" } as const
export type CommentKind = (typeof COMMENT_KIND)[keyof typeof COMMENT_KIND]

/** Cuántos comentarios se leen por página. */
export const COMMENTS_PAGE = 50

export const COMMENT_ERROR = {
  empty: "Escribí algo antes de mandar.",
  long: `Tu comentario pasa de ${COMMENT_LIMITS.body.toLocaleString("es-GT")} caracteres. Recortalo un poco.`,
} as const

export function validateCommentBody(body: string): { ok: true; value: string } | { ok: false; error: string } {
  const value = (body ?? "").trim()
  if (!value) return { ok: false, error: COMMENT_ERROR.empty }
  if (value.length > COMMENT_LIMITS.body) return { ok: false, error: COMMENT_ERROR.long }
  return { ok: true, value }
}

/** El texto bajo cada botón de reacción. `count` incluye a quien mira. */
export function reactionLabel(count: number, mine: boolean): string {
  const people = (n: number) => (n === 1 ? "1 persona" : `${n} personas`)
  if (mine) {
    const others = count - 1
    return others <= 0 ? "Vos" : `Vos y ${people(others)} más`
  }
  return count === 0 ? "Sé la primera persona" : people(count)
}

type BuilderRef = { handle: string; display_name: string; avatar_path: string | null }

/** Lo que devuelven PostgREST y las RPCs (`private.comment_json`). */
export type CommentRow = {
  id: string
  kind: string
  body: string
  need_id: string | null
  parent_id: string | null
  created_at: string
  edited_at: string | null
  builder: BuilderRef | BuilderRef[] | null
  need: { title: string } | { title: string }[] | null
}

export type PublicComment = {
  id: string
  kind: CommentKind
  body: string
  needTitle: string | null
  parentId: string | null
  createdAt: string
  editedAt: string | null
  /** null = la cuenta se borró ("Cuenta eliminada"). */
  author: { handle: string; name: string; avatarUrl: string | null } | null
}

const one = <T>(value: T | T[] | null | undefined): T | null =>
  Array.isArray(value) ? (value[0] ?? null) : (value ?? null)

export function mapComment(row: CommentRow, toAvatarUrl: (path: string | null) => string | null): PublicComment {
  const builder = one(row.builder)
  const need = one(row.need)
  return {
    id: row.id,
    kind: row.kind === COMMENT_KIND.offer ? COMMENT_KIND.offer : COMMENT_KIND.comment,
    body: row.body,
    needTitle: need?.title ?? null,
    parentId: row.parent_id,
    createdAt: row.created_at,
    editedAt: row.edited_at,
    author: builder
      ? { handle: builder.handle, name: builder.display_name, avatarUrl: toAvatarUrl(builder.avatar_path) }
      : null,
  }
}

export type CommentThread = { comment: PublicComment; replies: PublicComment[] }

/**
 * Lo nuevo arriba; las respuestas, debajo de su comentario y en el orden en
 * que llegaron. Una respuesta cuyo comentario no está en la página (oculto o
 * de una página anterior) no se muestra.
 */
export function threadComments(comments: PublicComment[]): CommentThread[] {
  const byTime = (a: PublicComment, b: PublicComment) => a.createdAt.localeCompare(b.createdAt)
  const tops = comments.filter((c) => !c.parentId).sort((a, b) => byTime(b, a))
  return tops.map((comment) => ({
    comment,
    replies: comments.filter((c) => c.parentId === comment.id).sort(byTime),
  }))
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const GT_OFFSET = 6 * HOUR
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

/** "ahora", "hace 3 horas", "ayer", "hace 3 días"; pasada una semana, la fecha. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const then = new Date(iso)
  const diff = now.getTime() - then.getTime()
  if (diff < MINUTE) return "ahora"
  if (diff < HOUR) {
    const m = Math.floor(diff / MINUTE)
    return m === 1 ? "hace 1 minuto" : `hace ${m} minutos`
  }
  if (diff < DAY) {
    const h = Math.floor(diff / HOUR)
    return h === 1 ? "hace 1 hora" : `hace ${h} horas`
  }
  const d = Math.floor(diff / DAY)
  if (d === 1) return "ayer"
  if (d < 7) return `hace ${d} días`
  // Guatemala es UTC-6 todo el año (sin horario de verano).
  const local = new Date(then.getTime() - GT_OFFSET)
  return `${local.getUTCDate()} ${MONTHS[local.getUTCMonth()]} ${local.getUTCFullYear()}`
}

export type ProjectStats = Record<ReactionKind, number>

/** "14 lo probaron · 9 lo usarían" en la tarjeta del proyecto; null si no hay nada que contar. */
export function statsLine(stats: ProjectStats | undefined): string | null {
  if (!stats) return null
  const parts = [
    stats.probe > 0 ? `${stats.probe} ${stats.probe === 1 ? "lo probó" : "lo probaron"}` : null,
    stats.usaria > 0 ? `${stats.usaria} ${stats.usaria === 1 ? "lo usaría" : "lo usarían"}` : null,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(" · ") : null
}
