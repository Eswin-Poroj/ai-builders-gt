"use client"

import { useState, type FormEvent } from "react"
import { createClient } from "@/lib/supabase/client"
import { safeNextPath } from "@/lib/auth/next-path"

type Provider = "google" | "github"
type Phase = "form" | "sending" | "sent"

/**
 * Las URLs de regreso se arman con window.location.origin (no con SITE_URL):
 * así el enlace del correo y OAuth vuelven al mismo sitio donde la persona
 * empezó, también en previews de Vercel. Cada origen debe estar en las
 * "Redirect URLs" de Supabase Auth.
 */
function callbackUrl(next: string) {
  return `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`
}

export function SignInPanel({ next: rawNext }: { next: string }) {
  const next = safeNextPath(rawNext)
  const [email, setEmail] = useState("")
  const [phase, setPhase] = useState<Phase>("form")
  const [error, setError] = useState<string | null>(null)

  async function withProvider(provider: Provider) {
    setError(null)
    try {
      const { error } = await createClient().auth.signInWithOAuth({
        provider,
        options: { redirectTo: callbackUrl(next) },
      })
      if (error) setError("No pudimos abrir ese acceso. Probá de nuevo o usá tu correo.")
    } catch {
      setError("No pudimos abrir ese acceso. Probá de nuevo o usá tu correo.")
    }
  }

  async function withEmail(e: FormEvent) {
    e.preventDefault()
    const clean = email.trim()
    if (!clean) return
    setError(null)
    setPhase("sending")
    try {
      const { error } = await createClient().auth.signInWithOtp({
        email: clean,
        options: { emailRedirectTo: callbackUrl(next) },
      })
      if (error) {
        setPhase("form")
        setError("No pudimos mandar el enlace. Revisá el correo e intentá otra vez.")
        return
      }
      setPhase("sent")
    } catch {
      setPhase("form")
      setError("No pudimos mandar el enlace. Revisá tu conexión e intentá otra vez.")
    }
  }

  if (phase === "sent") {
    return (
      <div className="en-form" role="status">
        <h2 className="hm-serif en-h2">Revisá tu correo</h2>
        <p className="en-sub">
          Te mandamos un enlace a <strong>{email.trim()}</strong>. Abrilo en este mismo dispositivo y listo. Si no
          llega en un par de minutos, mirá en spam.
        </p>
        <button
          type="button"
          className="hm-btn hm-btn-ghost"
          onClick={() => {
            setPhase("form")
            setEmail("")
          }}
        >
          Usar otro correo
        </button>
      </div>
    )
  }

  return (
    <div className="en-form">
      <h2 className="hm-serif en-h2">Entrar o crear cuenta</h2>
      <p className="en-sub">Es lo mismo: si no tenés cuenta, la creamos. Sin contraseñas.</p>
      <button type="button" className="hm-btn hm-btn-ghost en-oauth" onClick={() => withProvider("google")}>
        Seguir con Google
      </button>
      <button type="button" className="hm-btn hm-btn-ghost en-oauth" onClick={() => withProvider("github")}>
        Seguir con GitHub
      </button>
      <div className="en-or" aria-hidden="true">
        <span>o con tu correo</span>
      </div>
      <form onSubmit={withEmail} className="en-email">
        <label htmlFor="en-email" className="en-label">
          Tu correo
        </label>
        <input
          id="en-email"
          type="email"
          name="email"
          autoComplete="email"
          required
          placeholder="vos@correo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="en-input"
        />
        <button type="submit" className="hm-btn hm-btn-mint" disabled={phase === "sending"}>
          {phase === "sending" ? "Mandando…" : "Mandame un enlace"}
        </button>
      </form>
      {error ? (
        <p className="en-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
