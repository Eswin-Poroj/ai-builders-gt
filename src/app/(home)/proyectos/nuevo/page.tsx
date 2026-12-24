import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { ProjectForm } from "@/components/projects/project-form"
import { ENTRY_ERROR, entrarErrorPath } from "@/lib/auth/entry"
import { requireUser } from "@/lib/auth/session"
import { PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"
import { BUILDER_STATUS } from "@/lib/status"
import "@/components/auth/bienvenida.css"

export const metadata: Metadata = {
  title: "Subí tu proyecto | AI Builders GT",
  robots: { index: false, follow: false },
}

function Unavailable() {
  return (
    <div className="bv bv-center">
      <HomeNav base="/" />
      <main className="bv-main">
        <div className="bv-card bv-card-narrow">
          <h1 className="hm-serif bv-title">No pudimos abrir el formulario</h1>
          <p className="bv-lede">Algo falló de nuestro lado. Probá de nuevo en un momento.</p>
          <Link href={PROJECTS_SUBMIT_PATH} className="hm-btn hm-btn-mint">
            Reintentar
          </Link>
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}

export default async function NuevoProyectoPage() {
  const { supabase, user } = await requireUser(PROJECTS_SUBMIT_PATH)

  let handle: string
  let status: string
  try {
    const { data, error } = await supabase.rpc("link_or_create_profile")
    const out = data as { handle?: string; status?: string } | null
    if (error || !out?.handle || !out.status) return <Unavailable />
    handle = out.handle
    status = out.status
  } catch {
    return <Unavailable />
  }
  // Sin perfil terminado no se sube un proyecto: /bienvenida y de vuelta acá.
  if (status === BUILDER_STATUS.pending) redirect(`/bienvenida?next=${encodeURIComponent(PROJECTS_SUBMIT_PATH)}`)
  if (status === BUILDER_STATUS.hidden) redirect(entrarErrorPath(ENTRY_ERROR.hidden))

  let name = ""
  try {
    const { data } = await supabase.from("builders").select("display_name").eq("handle", handle).maybeSingle()
    name = (data as { display_name?: string } | null)?.display_name ?? ""
  } catch {
    return <Unavailable />
  }
  if (!name) return <Unavailable />

  return (
    <div className="bv">
      <HomeNav base="/" />
      <main className="bv-main">
        <header className="bv-head">
          <h1 className="hm-serif bv-title">Subí tu proyecto</h1>
          <p className="bv-lede">
            Contá qué hiciste y qué te falta. Lo que buscás sale en la página del proyecto, para que quien pueda ayudar te encuentre.
          </p>
        </header>
        <ProjectForm mode="create" userId={user.id} authorName={name} />
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
