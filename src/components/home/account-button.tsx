"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { useEffect, useState } from "react"
import type { User } from "@supabase/supabase-js"
import { ENTRAR_PATH, entrarNextPath } from "@/lib/auth/entry"
import { createClient } from "@/lib/supabase/client"

type State = { status: "loading" } | { status: "out" } | { status: "in"; user: User }

function initialsOf(user: User) {
  const meta = user.user_metadata ?? {}
  const source = String(meta.full_name ?? meta.name ?? user.email ?? "?").trim()
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  const letters = (parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[1][0] : "")
  return letters.toUpperCase()
}

/**
 * Lee la sesión con el cliente del navegador (no con cookies() del servidor),
 * así la home y /proyectos siguen siendo ISR. La foto es la de la cuenta
 * (Google/GitHub) si existe; si no, las iniciales.
 */
export function AccountButton() {
  const pathname = usePathname()
  const [state, setState] = useState<State>({ status: "loading" })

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

  if (state.status === "loading") {
    return <span className="hm-account hm-account-ghost" aria-hidden="true" />
  }

  if (state.status === "out") {
    const href = pathname && pathname !== ENTRAR_PATH ? entrarNextPath(pathname) : ENTRAR_PATH
    return (
      <Link href={href} prefetch={false}>
        Entrar
      </Link>
    )
  }

  const avatar = state.user.user_metadata?.avatar_url ?? state.user.user_metadata?.picture
  return (
    <Link href="/perfil" prefetch={false} className="hm-account" aria-label="Tu perfil">
      {typeof avatar === "string" && avatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatar} alt="" referrerPolicy="no-referrer" />
      ) : (
        <span aria-hidden="true">{initialsOf(state.user)}</span>
      )}
    </Link>
  )
}
