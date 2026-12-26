"use server"

// Reacciones y conversación en /proyectos/[slug]. Cada acción llama una RPC con
// la sesión de la persona (las reglas viven en la base: ver
// supabase/migrations/20261228120000_red_entrega_2.sql) y devuelve un
// resultado legible, nunca un 500. La página del proyecto no se revalida: la
// isla muestra el cambio al momento.
import { getSession, rpcErrorKind } from "@/lib/actions/rpc"
import { avatarUrl } from "@/lib/builders/avatar"
import { interactionCopy } from "@/content/interaction"
import {
  COMMENT_KIND,
  REACTION_KINDS,
  mapComment,
  validateCommentBody,
  type CommentKind,
  type CommentRow,
  type PublicComment,
  type ReactionKind,
} from "@/lib/interaction/rules"
import { notifyOffer, notifyReport } from "@/lib/email/notify"
import { getSupabasePublicEnv } from "@/lib/supabase/env"

const errors = interactionCopy.errors

export type ActionResult<T> = ({ ok: true } & T) | { ok: false; error: string }

function errorFor(error: { code?: string; message?: string }): string {
  switch (rpcErrorKind(error)) {
    case "rate":
      return errors.rate
    case "validation":
      return errors.validation
    case "forbidden":
      return errors.forbidden
    default:
      return errors.generic
  }
}

const toAvatar = (path: string | null) => avatarUrl(path, getSupabasePublicEnv().url)

// ---------------------------------------------------------------- reacciones

export type ReactionResult = ActionResult<{ counts: Record<ReactionKind, number>; mine: ReactionKind[] }>

export async function reactToProject(slug: string, kind: ReactionKind, on: boolean): Promise<ReactionResult> {
  if (!REACTION_KINDS.includes(kind)) return { ok: false, error: errors.validation }
  const session = await getSession(errors.generic)
  if ("error" in session) return { ok: false, error: session.error }
  try {
    const { data, error } = await session.supabase.rpc("react_to_project", { p_slug: slug, p_kind: kind, p_on: on })
    if (error) return { ok: false, error: errorFor(error) }
    const out = data as { probe_count: number; usaria_count: number; mine: string[] }
    return {
      ok: true,
      counts: { probe: Number(out.probe_count), usaria: Number(out.usaria_count) },
      mine: (out.mine ?? []).filter((k): k is ReactionKind => REACTION_KINDS.includes(k as ReactionKind)),
    }
  } catch (error) {
    console.error("[interaccion] reaccionar falló", error instanceof Error ? error.name : "desconocido")
    return { ok: false, error: errors.generic }
  }
}

// ---------------------------------------------------------------- comentarios

export type CommentState = {
  error?: string
  /** El comentario recién creado (la isla lo agrega a la lista). */
  comment?: PublicComment
  /** Sube con cada envío correcto. */
  sent?: number
  /** Solo en ofertas: si al equipo le llegó el correo. */
  emailed?: boolean
}

const field = (fd: FormData, key: string) => {
  const v = fd.get(key)
  return typeof v === "string" ? v : ""
}

/** Para `useActionState`: campos body, kind, need_id, parent_id y client_key. */
export async function addComment(slug: string, prev: CommentState, fd: FormData): Promise<CommentState> {
  const body = validateCommentBody(field(fd, "body"))
  if (!body.ok) return { error: body.error }
  const kind: CommentKind = field(fd, "kind") === COMMENT_KIND.offer ? COMMENT_KIND.offer : COMMENT_KIND.comment
  const clientKey = field(fd, "client_key")
  if (!clientKey) return { error: errors.validation }

  const session = await getSession(errors.generic)
  if ("error" in session) return { error: session.error }
  try {
    const { data, error } = await session.supabase.rpc("add_comment", {
      p_slug: slug,
      p: {
        body: body.value,
        kind,
        need_id: field(fd, "need_id") || null,
        parent_id: field(fd, "parent_id") || null,
        client_key: clientKey,
      },
    })
    if (error) return { error: errorFor(error) }
    const comment = mapComment(data as CommentRow, toAvatar)
    // El correo nunca hace fallar la oferta: ya quedó en la conversación.
    const emailed = comment.kind === COMMENT_KIND.offer ? await notifyOffer(comment.id) : undefined
    return { comment, sent: (prev.sent ?? 0) + 1, emailed }
  } catch (error) {
    console.error("[interaccion] comentar falló", error instanceof Error ? error.name : "desconocido")
    return { error: errors.generic }
  }
}

export async function editComment(id: string, text: string): Promise<ActionResult<{ comment: PublicComment }>> {
  const body = validateCommentBody(text)
  if (!body.ok) return { ok: false, error: body.error }
  const session = await getSession(errors.generic)
  if ("error" in session) return { ok: false, error: session.error }
  try {
    const { data, error } = await session.supabase.rpc("edit_comment", { p_id: id, p_body: body.value })
    if (error) return { ok: false, error: errorFor(error) }
    return { ok: true, comment: mapComment(data as CommentRow, toAvatar) }
  } catch (error) {
    console.error("[interaccion] editar falló", error instanceof Error ? error.name : "desconocido")
    return { ok: false, error: errors.generic }
  }
}

export async function hideComment(id: string): Promise<ActionResult<Record<never, never>>> {
  const session = await getSession(errors.generic)
  if ("error" in session) return { ok: false, error: session.error }
  try {
    const { error } = await session.supabase.rpc("hide_comment", { p_id: id })
    if (error) return { ok: false, error: errorFor(error) }
    return { ok: true }
  } catch (error) {
    console.error("[interaccion] ocultar falló", error instanceof Error ? error.name : "desconocido")
    return { ok: false, error: errors.generic }
  }
}

export async function reportComment(id: string, reason: string, slug: string): Promise<ActionResult<Record<never, never>>> {
  const session = await getSession(errors.generic)
  if ("error" in session) return { ok: false, error: session.error }
  try {
    const clean = reason.trim().slice(0, 300) || null
    const { data, error } = await session.supabase.rpc("report_content", { p: { comment_id: id, reason: clean } })
    if (error) return { ok: false, error: errorFor(error) }
    // null = esta persona ya lo había reportado: no se avisa otra vez.
    if (typeof data === "string") await notifyReport({ id: data, commentId: id, reason: clean, slug })
    return { ok: true }
  } catch (error) {
    console.error("[interaccion] reportar falló", error instanceof Error ? error.name : "desconocido")
    return { ok: false, error: errors.generic }
  }
}

