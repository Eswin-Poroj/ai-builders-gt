"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import type { User } from "@supabase/supabase-js"
import { ENTRAR_PATH, entrarNextPath } from "@/lib/auth/entry"
import { AVATAR_CHANGED_EVENT, avatarUrl } from "@/lib/builders/avatar"
import { createClient } from "@/lib/supabase/client"
import { getSupabasePublicEnv } from "@/lib/supabase/env"

type State = { status: "loading" } | { status: "out" } | { status: "in"; user: User }

/** undefined: todavía no se sabe; null: no tiene foto de perfil. */
type ProfilePhoto = string | null | undefined

const PHOTO_CACHE_KEY = "aibgt:profile-photo"

// Guarda la foto por cuenta en la pestaña para no parpadear al cambiar de página.
// sessionStorage puede no existir o fallar (modo privado, iframes): entonces no hay caché.
function readCachedPhoto(userId: string): ProfilePhoto {
  try {
    const raw = sessionStorage.getItem(PHOTO_CACHE_KEY)
    if (!raw) return undefined
    const cached = JSON.parse(raw) as { userId?: string; url?: string | null }
    return cached.userId === userId ? (cached.url ?? null) : undefined
  } catch {
    return undefined
  }
}

function writeCachedPhoto(userId: string, url: string | null) {
  try {
    sessionStorage.setItem(PHOTO_CACHE_KEY, JSON.stringify({ userId, url }))
  } catch {
    // Sin caché.
  }
}

/** URL pública de la foto del perfil de builder de la sesión, o null. */
async function fetchProfilePhoto(): Promise<string | null> {
  const { data, error } = await createClient().rpc("my_avatar_path")
  if (error) throw error
  return avatarUrl(typeof data === "string" ? data : null, getSupabasePublicEnv().url)
}

function initialsOf(user: User) {
  const meta = user.user_metadata ?? {}
  const source = String(meta.full_name ?? meta.name ?? user.email ?? "?").trim()
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  const letters = (parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[1][0] : "")
  return letters.toUpperCase()
}

/**
 * Lee la sesión con el cliente del navegador (no con cookies() del servidor),
 * así la home y /proyectos siguen siendo ISR. La foto es la del perfil de
 * builder; si todavía no tiene, la de la cuenta (Google/GitHub); si no, las
 * iniciales.
 */
export function AccountButton() {
  const pathname = usePathname()
  const [state, setState] = useState<State>({ status: "loading" })
  const [photo, setPhoto] = useState<ProfilePhoto>(undefined)
  const userId = state.status === "in" ? state.user.id : null

  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    try {
      const supabase = createClient()
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        setState(session?.user ? { status: "in", user: session.user } : { status: "out" })
      })
      unsubscribe = () => data.subscription.unsubscribe()
    } catch {
      // Sin variables de Supabase (preview o build local): se ve como visitante.
      setState({ status: "out" })
    }
    return () => unsubscribe?.()
  }, [])

  useEffect(() => {
    if (!userId) return
    let active = true
    const cached = readCachedPhoto(userId)
    setPhoto(cached)

    const load = () => {
      fetchProfilePhoto()
        .then((url) => {
          if (!active) return
          writeCachedPhoto(userId, url)
          setPhoto(url)
        })
        .catch(() => {
          // Sin la foto del perfil (red, o la función todavía no existe): la de la cuenta.
          if (active) setPhoto((current) => (current === undefined ? null : current))
        })
    }
    if (cached === undefined) load()
    const onChanged = () => load()
    window.addEventListener(AVATAR_CHANGED_EVENT, onChanged)
    return () => {
      active = false
      window.removeEventListener(AVATAR_CHANGED_EVENT, onChanged)
    }
  }, [userId])

  if (state.status === "loading") {
    return (
      <span className="hm-account-link" aria-hidden="true">
        <span className="hm-account hm-account-ghost" />
      </span>
    )
  }

  if (state.status === "out") {
    const href = pathname && pathname !== ENTRAR_PATH ? entrarNextPath(pathname) : ENTRAR_PATH
    return (
      <Link href={href} prefetch={false} className="hm-account-enter">
        Entrar
      </Link>
    )
  }

  const accountAvatar = state.user.user_metadata?.avatar_url ?? state.user.user_metadata?.picture
  const avatar = photo ?? (typeof accountAvatar === "string" && accountAvatar ? accountAvatar : null)
  return (
    <Link href="/perfil" prefetch={false} className="hm-account-link" aria-label="Tu perfil">
      <span className="hm-account">
        {photo === undefined ? null : avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatar} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span aria-hidden="true">{initialsOf(state.user)}</span>
        )}
      </span>
      <span className="hm-account-label">Tu perfil</span>
    </Link>
  )
}
