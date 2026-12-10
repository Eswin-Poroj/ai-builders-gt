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

export type RpcErrorKind = "conflict" | "rate" | "forbidden" | "validation" | "other"

/** Los códigos que devuelven las funciones SQL (private.fail). */
export function rpcErrorKind(error: { code?: string; message?: string }): RpcErrorKind {
  if (error.code === "23505" || error.message?.includes("CONFLICT")) return "conflict"
  if (error.code === "P0001" || error.message?.includes("RATE_LIMIT")) return "rate"
  if (error.code === "42501" || error.message?.includes("FORBIDDEN")) return "forbidden"
  if (error.code === "22023" || error.message?.includes("VALIDATION")) return "validation"
  return "other"
}

/** `redirect()` lanza un error especial que no hay que tragarse. */
export function isRedirect(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    String((error as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")
  )
}
