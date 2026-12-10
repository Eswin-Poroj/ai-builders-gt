import { NextResponse, type NextRequest } from "next/server"
import { safeNextPath } from "@/lib/auth/next-path"
import { createClient } from "@/lib/supabase/server"

// Los redirects usan el origen del request: así sirve en producción y en previews de Vercel.
function to(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.nextUrl.origin))
}

function fail(request: NextRequest, next: string, code: string) {
  return to(request, `/entrar?error=${code}&next=${encodeURIComponent(next)}`)
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const next = safeNextPath(params.get("next"))
  const code = params.get("code")
  if (!code) return fail(request, next, "1")

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) return fail(request, next, "1")

    const { data, error: rpcError } = await supabase.rpc("link_or_create_profile")
    if (rpcError || !data || typeof data !== "object") return fail(request, next, "1")

    const status = (data as { status?: string }).status
    if (status === "hidden") {
      await supabase.auth.signOut()
      return fail(request, next, "oculto")
    }
    if (status === "pending") {
      return to(request, `/bienvenida?next=${encodeURIComponent(next)}`)
    }
    return to(request, next)
  } catch {
    return fail(request, next, "1")
  }
}
