// Piezas comunes de las acciones del servidor que llaman RPC con la sesión de la
// persona (perfil, proyectos). Devuelven errores legibles, nunca un 500.
import { createClient } from "@/lib/supabase/server"

export const SESSION_ERROR = "Tu sesión venció. Volvé a entrar y seguimos donde quedaste."
export const RATE_LIMIT_ERROR = "Hiciste muchos intentos seguidos. Esperá un rato y probá de nuevo."
export const VALIDATION_ERROR = "Revisá los datos del formulario: algo no cumple las reglas."

export type SupabaseServer = Awaited<ReturnType<typeof createClient>>

/** Sesión del servidor para una acción: un error legible en vez de un 500. */
export async function getSession(
  saveError: string,
): Promise<{ supabase: SupabaseServer; userId: string } | { error: string }> {
  try {
    const supabase = await createClient()
    const { data, error } = await supabase.auth.getUser()
    if (error || !data.user) return { error: SESSION_ERROR }
    return { supabase, userId: data.user.id }
  } catch (error) {
    console.error("[acciones] sesión no disponible", error)
    return { error: saveError }
  }
}

// Los códigos de las funciones SQL (private.fail): ver rpc-error.ts.
export { rpcErrorKind, type RpcErrorKind } from "@/lib/actions/rpc-error"

/** `redirect()` lanza un error especial que no hay que tragarse. */
export function isRedirect(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  )
}
