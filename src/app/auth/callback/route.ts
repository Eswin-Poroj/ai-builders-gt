import { NextResponse, type NextRequest } from "next/server"
import { safeNextPath } from "@/lib/auth/next-path"
import { createClient } from "@/lib/supabase/server"
import { ENTRY_ERROR, entrarErrorPath, type EntryError } from "@/lib/auth/entry"
import { BUILDER_STATUS } from "@/lib/status"

// Los redirects usan el origen del request: así sirve en producción y en previews de Vercel.
function to(request: NextRequest, path: string) {
  return NextResponse.redirect(new URL(path, request.nextUrl.origin))
}

function fail(request: NextRequest, next: string, code: EntryError) {
  return to(request, entrarErrorPath(code, next))
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const next = safeNextPath(params.get("next"))
  const code = params.get("code")
  if (!code) return fail(request, next, ENTRY_ERROR.failed)

  try {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (error) return fail(request, next, ENTRY_ERROR.failed)

    const { data, error: rpcError } = await supabase.rpc("link_or_create_profile")
    if (rpcError || !data || typeof data !== "object") return fail(request, next, ENTRY_ERROR.failed)

    const status = (data as { status?: string }).status
    if (status === BUILDER_STATUS.hidden) {
      await supabase.auth.signOut()
      return fail(request, next, ENTRY_ERROR.hidden)
    }
    if (status === BUILDER_STATUS.pending) {
      return to(request, `/bienvenida?next=${encodeURIComponent(next)}`)
    }
    return to(request, next)
  } catch {
    return fail(request, next, ENTRY_ERROR.failed)
  }
}
