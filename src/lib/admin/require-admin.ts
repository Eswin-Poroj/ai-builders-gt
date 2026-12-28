import "server-only"
import { notFound, redirect } from "next/navigation"
import { cache } from "react"
import { entrarNextPath } from "@/lib/auth/entry"
import { safeNextPath } from "@/lib/auth/next-path"
import { createClient } from "@/lib/supabase/server"

/**
 * La sesión y si es admin, una vez por request: el layout y la página la
 * comparten. No redirige adentro del caché, para que cada quien mande a
 * /entrar con su propia ruta de vuelta.
 */
const loadAdminSession = cache(async () => {
  const supabase = await createClient()
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) return { supabase, user: null, isAdmin: false }
  let isAdmin = false
  try {
    const result = await supabase.rpc("am_i_admin")
    isAdmin = !result.error && result.data === true
  } catch {
    isAdmin = false
  }
  return { supabase, user: data.user, isAdmin }
})

/**
 * Para páginas y acciones de /admin. Sin sesión manda a /entrar; con sesión
 * pero sin ser admin responde 404, para no revelar que el panel existe.
 */
export async function requireAdmin(next: string) {
  const session = await loadAdminSession()
  if (!session.user) redirect(entrarNextPath(safeNextPath(next)))
  if (!session.isAdmin) notFound()
  return { supabase: session.supabase, user: session.user }
}
