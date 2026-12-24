"use client"

import Link from "next/link"
import { useState, useTransition } from "react"
import { respondInvite } from "@/app/actions/profile"
import { projectPath } from "@/lib/projects/constants"
import { PROJECT_STATUS } from "@/lib/status"

/** Lo que devuelve `my_invites()`. `status` (del proyecto) llega desde 20261214120000. */
export type Invite = { slug: string; title: string; invited_by: string | null; status?: string }

export function InvitesList({ invites }: { invites: Invite[] }) {
  const [pending, startTransition] = useTransition()
  const [busySlug, setBusySlug] = useState("")
  const [error, setError] = useState("")

  function answer(slug: string, accept: boolean) {
    setError("")
    setBusySlug(slug)
    startTransition(async () => {
      const res = await respondInvite(slug, accept)
      if (res.error) setError(res.error)
      setBusySlug("")
    })
  }

  return (
    <section id="invitaciones" className="bv-card pf-section" aria-labelledby="pf-invites-title">
      <h2 id="pf-invites-title" className="hm-serif pf-h2">
        Invitaciones
      </h2>
      <p className="bv-help">Te sumaron al equipo de estos proyectos. Aceptá para aparecer en ellos.</p>
      <ul className="pf-invites">
        {invites.map((i) => (
          <li key={i.slug} className="pf-invite">
            <div>
              {/* Un proyecto en revisión no tiene página pública todavía: solo el título. */}
              {i.status === PROJECT_STATUS.published ? (
                <Link href={projectPath(i.slug)} className="pf-invite-title">
                  {i.title}
                </Link>
              ) : (
                <span className="pf-project-title">{i.title}</span>
              )}
              {i.invited_by ? <p className="bv-help">Te invitó {i.invited_by}</p> : null}
            </div>
            <div className="pf-actions">
              <button
                type="button"
                className="hm-btn hm-btn-mint hm-btn-sm"
                disabled={pending}
                onClick={() => answer(i.slug, true)}
              >
                {pending && busySlug === i.slug ? "Un momento…" : "Aceptar"}
              </button>
              <button
                type="button"
                className="hm-btn hm-btn-ghost hm-btn-sm"
                disabled={pending}
                onClick={() => answer(i.slug, false)}
              >
                Rechazar
              </button>
            </div>
          </li>
        ))}
      </ul>
      {error ? (
        <p className="bv-error" role="alert">
          {error}
        </p>
      ) : null}
    </section>
  )
}
