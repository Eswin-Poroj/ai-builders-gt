import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import { getSupabasePublicEnv } from "@/lib/supabase/env"

/**
 * Refresca la sesión de Supabase (cookies) en cada request que no sea un
 * archivo estático. No bloquea nada: las páginas que piden sesión usan requireUser.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  // Sin cookie de sesión no hay nada que refrescar: evitamos trabajo en visitas anónimas.
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response

  let env: ReturnType<typeof getSupabasePublicEnv>
  try {
    env = getSupabasePublicEnv()
  } catch {
    // Sin variables (preview o build local): el sitio público sigue funcionando.
    return response
  }

  const supabase = createServerClient(env.url, env.publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        response = NextResponse.next({ request })
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        // Cabeceras anti-caché que manda @supabase/ssr cuando rota el token.
        if (headers) Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v))
      },
    },
  })

  try {
    await supabase.auth.getUser()
  } catch {
    // Supabase caído: no tumbamos la página.
  }
  return response
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|brand/|home/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico|css|js|map|txt|xml|woff2?|mp4|webm)$).*)",
  ],
}
