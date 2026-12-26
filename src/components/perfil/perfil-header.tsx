import Link from "next/link"
import { builderPath } from "@/lib/projects/constants"
import { perfilSectionPath, type profileChecklist } from "@/lib/perfil/sections"

const RING_R = 39
const RING_LEN = 2 * Math.PI * RING_R

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? parts[1][0] : "")).toUpperCase()
}

/** Foto con el anillo de avance, nombre, cuánto falta y el enlace a la página pública. */
export function PerfilHeader({
  name,
  handle,
  avatarUrl,
  checklist,
}: {
  name: string
  handle: string
  avatarUrl: string
  checklist: ReturnType<typeof profileChecklist>
}) {
  const done = checklist.filter((c) => c.done).length
  const total = checklist.length
  const next = checklist.find((c) => !c.done)
  return (
    <header className="pc-head">
      <div className="pc-head-photo">
        <svg width="88" height="88" viewBox="0 0 84 84" role="img" aria-label={`Perfil completo en ${done} de ${total} partes`}>
          <circle cx="42" cy="42" r={RING_R} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="4" />
          <circle
            cx="42"
            cy="42"
            r={RING_R}
            fill="none"
            stroke="var(--mint)"
            strokeWidth="4"
            strokeLinecap="round"
            strokeDasharray={`${(RING_LEN * done) / total} ${RING_LEN}`}
            transform="rotate(-90 42 42)"
          />
        </svg>
        <span className="pc-head-avatar">
          {avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto pública del bucket
            <img src={avatarUrl} alt="" />
          ) : (
            <span aria-hidden="true">{initialsOf(name)}</span>
          )}
        </span>
      </div>
      <div className="pc-head-text">
        <h1 className="hm-serif pc-head-name">{name || "Tu perfil"}</h1>
        <p className="pc-head-meta">
          {done === total ? (
            "Tu perfil está completo."
          ) : (
            <>
              {done} de {total} listas.{" "}
              {next ? (
                <Link href={perfilSectionPath(next.section)} className="pc-link">
                  Falta {next.label}
                </Link>
              ) : null}
            </>
          )}
        </p>
        <Link href={builderPath(handle)} className="pc-link pc-head-public">
          Ver mi página pública
        </Link>
      </div>
    </header>
  )
}
