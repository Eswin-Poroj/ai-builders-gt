import "server-only"
import { notFound } from "next/navigation"
import { requireUser } from "@/lib/auth/session"

/**
 * Para páginas y acciones de /admin. Sin sesión manda a /entrar; con sesión
 * pero sin ser admin responde 404, para no revelar que el panel existe.
 */
export async function requireAdmin(next: string) {
  const session = await requireUser(next)
  let isAdmin = false
  try {
    const { data, error } = await session.supabase.rpc("am_i_admin")
    isAdmin = !error && data === true
  } catch {
    isAdmin = false
  }
  if (!isAdmin) notFound()
  return session
}
