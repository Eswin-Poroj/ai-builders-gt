// Lectura pública de la conversación, desde el navegador (RLS: solo lo
// visible de proyectos publicados). La página del proyecto sigue estática.
import { avatarUrl } from "@/lib/builders/avatar"
import {
  COMMENTS_PAGE,
  REACTION,
  REACTION_KINDS,
  mapComment,
  type CommentRow,
  type ReactionKind,
} from "@/lib/interaction/rules"
import type { Person, ProjectConversation } from "@/lib/interaction/types"
import { createClient } from "@/lib/supabase/client"
import { getSupabasePublicEnv } from "@/lib/supabase/env"

export const COMMENT_SELECT =
  "id, kind, body, need_id, parent_id, created_at, edited_at, builder:builders(handle, display_name, avatar_path), need:project_needs(title), projects!inner(slug)"

type ReactionRow = {
  kind: string
  builder: { handle: string; display_name: string; avatar_path: string | null } | null
}

const toAvatar = (path: string | null) => avatarUrl(path, getSupabasePublicEnv().url)

/** Comentarios más recientes primero; `before` pagina hacia atrás. */
export async function loadComments(slug: string, before?: string) {
  const supabase = createClient()
  let query = supabase
    .from("comments")
    .select(COMMENT_SELECT)
    .eq("projects.slug", slug)
    .order("created_at", { ascending: false })
    .limit(COMMENTS_PAGE + 1)
  if (before) query = query.lt("created_at", before)
  const { data, error } = await query
  if (error) throw error
  const rows = (data ?? []) as unknown as CommentRow[]
  return {
    comments: rows.slice(0, COMMENTS_PAGE).map((row) => mapComment(row, toAvatar)),
    hasMore: rows.length > COMMENTS_PAGE,
  }
}

export async function loadConversation(slug: string): Promise<ProjectConversation> {
  const supabase = createClient()
  const [reactions, needs, stats, page] = await Promise.all([
    supabase
      .from("project_reactions")
      .select("kind, created_at, builder:builders(handle, display_name, avatar_path), projects!inner(slug)")
      .eq("projects.slug", slug)
      .order("created_at", { ascending: false }),
    supabase
      .from("project_needs")
      .select("id, title, detail, projects!inner(slug)")
      .eq("projects.slug", slug)
      .eq("status", "open")
      .order("position"),
    supabase.from("project_stats").select("offer_people").eq("slug", slug).maybeSingle(),
    loadComments(slug),
  ])
  if (reactions.error) throw reactions.error
  if (needs.error) throw needs.error

  const reactors: Record<ReactionKind, Person[]> = { [REACTION.probe]: [], [REACTION.usaria]: [] }
  for (const row of (reactions.data ?? []) as unknown as ReactionRow[]) {
    const kind = REACTION_KINDS.find((k) => k === row.kind)
    if (!kind || !row.builder) continue
    reactors[kind].push({ handle: row.builder.handle, name: row.builder.display_name, avatarUrl: toAvatar(row.builder.avatar_path) })
  }
  return {
    counts: { [REACTION.probe]: reactors.probe.length, [REACTION.usaria]: reactors.usaria.length },
    offerPeople: Number((stats.data as { offer_people?: number } | null)?.offer_people ?? 0),
    reactors,
    comments: page.comments,
    hasMore: page.hasMore,
    needs: ((needs.data ?? []) as { id: string; title: string; detail: string | null }[]).map(({ id, title, detail }) => ({
      id,
      title,
      detail,
    })),
  }
}
