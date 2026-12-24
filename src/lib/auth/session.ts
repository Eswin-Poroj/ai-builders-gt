import "server-only"
import { redirect } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { safeNextPath } from "@/lib/auth/next-path"

/**
 * Para páginas y acciones del servidor que piden sesión. Sin sesión (o vencida)
 * manda a /entrar?next=<ruta>, así la persona vuelve donde estaba.
 */
export async function requireUser(next: string) {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) {
    redirect(`/entrar?next=${encodeURIComponent(safeNextPath(next))}`)
  }
  return { supabase, user: data.user }
}
