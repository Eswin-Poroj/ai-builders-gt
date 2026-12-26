"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { PERFIL_PATH } from "@/lib/perfil/sections"

export type PerfilNavRow = {
  href: string
  title: string
  summary: string
  /** Falta llenarla: el resumen invita a hacerlo. */
  missing: boolean
}

export type PerfilNavGroup = { title: string; rows: PerfilNavRow[] }

function Chevron() {
  return (
    <svg className="pc-row-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  )
}

/** Las secciones del perfil agrupadas; la abierta queda marcada. */
export function PerfilNav({ groups }: { groups: PerfilNavGroup[] }) {
  const pathname = usePathname()
  return (
    <nav className="pc-nav" aria-label="Secciones de tu perfil">
      {groups.map((g) => (
        <div key={g.title} className="pc-group">
          <h2 className="pc-group-title">{g.title}</h2>
          <ul className="pc-rows">
            {g.rows.map((r) => (
              <li key={r.href}>
                <Link href={r.href} className="pc-row" aria-current={pathname === r.href ? "page" : undefined} prefetch={false}>
                  <span className="pc-row-text">
                    <span className="pc-row-title">{r.title}</span>
                    <span className="pc-row-summary" data-missing={r.missing || undefined}>
                      {r.summary}
                    </span>
                  </span>
                  <Chevron />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}

/**
 * En celular el índice y cada sección son pantallas distintas: el índice se
 * esconde dentro de una sección. En escritorio se ven los dos.
 */
export function PerfilShell({ aside, children }: { aside: ReactNode; children: ReactNode }) {
  const pathname = usePathname()
  const view = pathname === PERFIL_PATH ? "hub" : "section"
  return (
    <main className="pc-shell" data-view={view}>
      <aside className="pc-aside">{aside}</aside>
      <div className="pc-content">{children}</div>
    </main>
  )
}
