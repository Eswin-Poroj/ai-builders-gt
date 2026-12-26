import { NextResponse } from "next/server"
import { avatarUrl } from "@/lib/builders/avatar"
import { REACTION_KINDS, type ReactionKind } from "@/lib/interaction/rules"
import type { Viewer, ViewerResponse } from "@/lib/interaction/types"
import { MEMBER_STATUS, BUILDER_STATUS } from "@/lib/status"
import { createAdminClient } from "@/lib/supabase/admin"
import { getSupabasePublicEnv } from "@/lib/supabase/env"
import { createClient } from "@/lib/supabase/server"

// Lee la cookie de sesión: es dinámica a propósito. La página del proyecto sigue
// estática; la isla de reacciones y conversación pregunta aquí quién mira.
export const dynamic = "force-dynamic"

type Context = { params: Promise<{ slug: string }> }

function answer(viewer: Viewer | null) {
  const body: ViewerResponse = { viewer }
  return NextResponse.json(body, { headers: { "Cache-Control": "private, no-store" } })
}

type Settings = {
  email: string | null
  whatsapp: string | null
  linkedin_url: string | null
  share_email: boolean
  share_whatsapp: boolean
  share_linkedin: boolean
}

/**
 * Quién mira el proyecto: su perfil, si es del equipo, sus reacciones y lo que
 * comparte al ofrecer su mano. RLS no deja leer `auth_user_id` desde el
 * navegador, así que se resuelve aquí con la sesión verificada. Sin sesión o
 * ante cualquier error: `{ viewer: null }` (la isla se ve como sin sesión).
 */
export async function GET(_request: Request, { params }: Context) {
  try {
    const { slug } = await params
    const supabase = await createClient()
    const { data } = await supabase.auth.getUser()
    if (!data.user) return answer(null)

    const admin = createAdminClient()
    const { data: me, error } = await admin
      .from("builders")
      .select("id, handle, display_name, avatar_path, status")
      .eq("auth_user_id", data.user.id)
      .maybeSingle()
    if (error || !me) {
      if (error) console.error("[interaccion] perfil: consulta falló", error.code)
      return answer(null)
    }
    const builder = me as { id: string; handle: string; display_name: string; avatar_path: string | null; status: string }

    const [membership, reactions, settings] = await Promise.all([
      admin
        .from("project_builders")
        .select("project_id, projects!inner(slug)")
        .eq("builder_id", builder.id)
        .eq("status", MEMBER_STATUS.accepted)
        .eq("projects.slug", slug)
        .limit(1),
      admin
        .from("project_reactions")
        .select("kind, projects!inner(slug)")
        .eq("builder_id", builder.id)
        .eq("projects.slug", slug),
      supabase.rpc("get_my_settings"),
    ])
    if (membership.error || reactions.error) {
      console.error("[interaccion] consulta falló", membership.error?.code ?? reactions.error?.code)
      return answer(null)
    }
    const s = (settings.data as Settings | null) ?? null
    const mine = ((reactions.data ?? []) as { kind: string }[])
      .map((r) => REACTION_KINDS.find((k) => k === r.kind))
      .filter((k): k is ReactionKind => Boolean(k))

    return answer({
      handle: builder.handle,
      name: builder.display_name,
      avatarUrl: avatarUrl(builder.avatar_path, getSupabasePublicEnv().url),
      published: builder.status === BUILDER_STATUS.published,
      member: (membership.data ?? []).length > 0,
      mine,
      shares: {
        email: s?.share_email ? s.email : null,
        whatsapp: s?.share_whatsapp ? s.whatsapp : null,
        linkedin: s?.share_linkedin ? s.linkedin_url : null,
      },
    })
  } catch (error) {
    console.error("[interaccion] error inesperado", error instanceof Error ? error.name : "desconocido")
    return answer(null)
  }
}
