import { NextResponse } from "next/server"
import { createAdminClient } from "@/lib/supabase/admin"
import { createClient } from "@/lib/supabase/server"
import { MEMBER_STATUS } from "@/lib/status"

// Lee la cookie de sesión: es dinámica a propósito. La página del proyecto sigue
// siendo estática; solo el botón "Editar" consulta aquí, ya montado el cliente.
export const dynamic = "force-dynamic"

type Context = { params: Promise<{ slug: string }> }

function answer(member: boolean) {
  return NextResponse.json({ member }, { headers: { "Cache-Control": "private, no-store" } })
}

/**
 * ¿La persona con sesión es miembro aceptado de este proyecto? RLS no deja leer
 * `auth_user_id` desde el navegador, así que se resuelve aquí con la sesión
 * verificada. Sin sesión o ante cualquier error: `false`.
 */
export async function GET(_request: Request, { params }: Context) {
  try {
    const { slug } = await params
    const supabase = await createClient()
    const { data } = await supabase.auth.getUser()
    if (!data.user) return answer(false)

    const { data: rows, error } = await createAdminClient()
      .from("project_builders")
      .select("project_id, projects!inner(slug), builders!inner(auth_user_id)")
      .eq("status", MEMBER_STATUS.accepted)
      .eq("projects.slug", slug)
      .eq("builders.auth_user_id", data.user.id)
      .limit(1)
    if (error) {
      console.error("[proyectos] miembro: consulta falló", error.message, error.code)
      return answer(false)
    }
    return answer((rows ?? []).length > 0)
  } catch (error) {
    console.error("[proyectos] miembro: error inesperado", error instanceof Error ? error.message : "desconocido")
    return answer(false)
  }
}
