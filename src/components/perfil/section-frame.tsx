import Link from "next/link"
import type { ReactNode } from "react"
import { PERFIL_PATH } from "@/lib/perfil/sections"

/** Una sección abierta: volver al índice (en celular), título, para qué sirve y el formulario. */
export function SectionFrame({ title, lede, children }: { title: string; lede?: ReactNode; children: ReactNode }) {
  return (
    <section className="pc-section" aria-labelledby="pc-section-title">
      <Link href={PERFIL_PATH} className="pc-back" prefetch={false}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        Tu perfil
      </Link>
      <h1 id="pc-section-title" className="hm-serif pc-section-title">
        {title}
      </h1>
      {lede ? <p className="pc-section-lede">{lede}</p> : null}
      {children}
    </section>
  )
}

/** Botón de guardar fijo abajo en celular; error general arriba de él. */
export function SaveBar({ label, busy, error }: { label: string; busy: boolean; error?: string }) {
  return (
    <div className="pc-savebar">
      {error ? (
        <p className="bv-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="pc-savebar-actions">
        <Link href={PERFIL_PATH} className="hm-btn hm-btn-ghost" prefetch={false}>
          Cancelar
        </Link>
        <button type="submit" className="hm-btn hm-btn-mint" disabled={busy}>
          {busy ? "Guardando…" : label}
        </button>
      </div>
    </div>
  )
}
