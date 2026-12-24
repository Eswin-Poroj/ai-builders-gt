import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/lib/supabase/server"

// Solo POST (el botón "Salir" de /perfil es un formulario): un GET dejaría que
// cualquier sitio cierre la sesión con un <img src="/salir">. Cierra la sesión
// de este navegador, no las de otros dispositivos.
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient()
    await supabase.auth.signOut({ scope: "local" })
  } catch {
    // Sin sesión o sin Supabase: igual volvemos a la home.
  }
  return NextResponse.redirect(new URL("/", request.nextUrl.origin), 303)
}
