import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { OnboardingForm } from "@/components/auth/onboarding-form"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { safeNextPath } from "@/lib/auth/next-path"
import { requireUser } from "@/lib/auth/session"
import { avatarUrl } from "@/lib/builders/avatar"
import { toHandle } from "@/lib/builders/validate"
import { getSupabasePublicEnv } from "@/lib/supabase/env"
import { isTopic } from "@/lib/topics"
import "@/components/auth/bienvenida.css"
import { ENTRAR_PATH, ENTRY_ERROR, entrarErrorPath } from "@/lib/auth/entry"
import { BUILDER_STATUS } from "@/lib/status"

export const metadata: Metadata = {
  title: "Armá tu perfil | AI Builders GT",
  robots: { index: false, follow: false },
}

type Row = {
  handle: string
  display_name: string
  headline: string | null
  location: string | null
  topics: string[] | null
  avatar_path: string | null
}

const TEMP_HANDLE = /^u-[0-9a-f]{8}$/

function Unavailable() {
  return (
    <div className="bv bv-center">
      <HomeNav base="/" />
      <main className="bv-main">
        <div className="bv-card bv-card-narrow">
          <h1 className="hm-serif bv-title">No pudimos preparar tu perfil</h1>
          <p className="bv-lede">Algo falló de nuestro lado. Probá de nuevo en un momento.</p>
          <Link href={ENTRAR_PATH} className="hm-btn hm-btn-mint">
            Volver a entrar
          </Link>
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}

export default async function BienvenidaPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const sp = await searchParams
  const rawNext = Array.isArray(sp.next) ? sp.next[0] : sp.next
  const next = safeNextPath(rawNext ?? null)

  const { supabase, user } = await requireUser(`/bienvenida?next=${encodeURIComponent(next)}`)

  // Una sesión puede existir sin fila de builder (si falló la RPC del callback).
  // link_or_create_profile es idempotente: devuelve el perfil o lo crea.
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

  if (status === BUILDER_STATUS.published) redirect("/perfil")
  if (status === BUILDER_STATUS.hidden) redirect(entrarErrorPath(ENTRY_ERROR.hidden))

  let row: Row | null = null
  try {
    const { data } = await supabase
      .from("builders")
      .select("handle, display_name, headline, location, topics, avatar_path")
      .eq("handle", handle)
      .maybeSingle()
    row = (data as Row | null) ?? null
  } catch {
    row = null
  }
  if (!row) return <Unavailable />

  const { url } = getSupabasePublicEnv()
  const name = row.display_name ?? ""

  return (
    <div className="bv">
      <HomeNav base="/" />
      <main className="bv-main">
        <header className="bv-head">
          <h1 className="hm-serif bv-title">Armá tu perfil</h1>
          <p className="bv-lede">
            Es lo que ve la comunidad en la red de builders y en los proyectos donde participás. Lo podés cambiar cuando querás.
          </p>
        </header>
        <OnboardingForm
          next={next}
          userId={user.id}
          initial={{
            displayName: name,
            handle: TEMP_HANDLE.test(row.handle) ? toHandle(name) : row.handle,
            headline: row.headline ?? "",
            location: row.location ?? "",
            topics: (row.topics ?? []).filter(isTopic),
            avatarPath: row.avatar_path ?? "",
            avatarUrl: avatarUrl(row.avatar_path, url) ?? "",
          }}
        />
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
