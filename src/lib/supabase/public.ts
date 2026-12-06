import { createClient } from "@supabase/supabase-js"
import { getSupabasePublicEnv } from "@/lib/supabase/env"

/**
 * Cliente de solo lectura, sin cookies: sirve en páginas estáticas/ISR.
 * Lee con la clave pública, así que RLS decide qué filas ve (solo publicadas).
 */
export function createPublicClient() {
  const { url, publishableKey } = getSupabasePublicEnv()
  return createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export function publicStorageUrl(bucket: string, path: string | null) {
  if (!path) return null
  const { url } = getSupabasePublicEnv()
  const cleanPath = path.split("/").map(encodeURIComponent).join("/")
  return `${url}/storage/v1/object/public/${bucket}/${cleanPath}`
}
