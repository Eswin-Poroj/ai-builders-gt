import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"

async function signOut(request: NextRequest) {
  try {
    const supabase = await createClient()
    await supabase.auth.signOut()
  } catch {
    // Sin sesión o sin Supabase: igual volvemos a la home.
  }
  return NextResponse.redirect(new URL("/", request.nextUrl.origin), 303)
}

export const GET = signOut
export const POST = signOut
