"use client"

import Link from "next/link"
import type { ReactNode } from "react"
import { useInteraction } from "@/components/interaction/interaction-context"
import { interactionCopy as copy } from "@/content/interaction"
import { entrarNextPath } from "@/lib/auth/entry"
import { REACTION, reactionLabel, type ReactionKind } from "@/lib/interaction/rules"
import { builderPath, projectPath } from "@/lib/projects/constants"

const ICONS: Record<ReactionKind, ReactNode> = {
  probe: (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12l5 5L20 7" />
    </svg>
  ),
  usaria: (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
      <path d="M6 4h12v16l-6-4-6 4z" />
    </svg>
  ),
}

const LABEL: Record<ReactionKind, string> = { probe: copy.probe, usaria: copy.usaria }

const HAND = (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 13V6a1.5 1.5 0 013 0v5M11 11V4.5a1.5 1.5 0 013 0V11M14 11V6a1.5 1.5 0 013 0v7a6 6 0 01-6 6h-1a6 6 0 01-5-2.7L3.5 13a1.5 1.5 0 012.5-1.6L8 14" />
  </svg>
)

/**
 * Lo probé / Lo usaría. Sin sesión, cada botón lleva a /entrar y vuelve al
 * proyecto; con el perfil sin terminar, a /bienvenida. El equipo del proyecto
 * ve los conteos, sin botón.
 */
export function ReactionBar() {
  const { slug, status, data, viewer, reactionError, toggleReaction, openOffer } = useInteraction()
  const back = projectPath(slug)
  const kinds: ReactionKind[] = [REACTION.probe, REACTION.usaria]
  const loading = status === "loading" || viewer === undefined
  const people = data ? [...data.reactors.probe, ...data.reactors.usaria] : []
  const unique = people.filter((p, i) => people.findIndex((q) => q.handle === p.handle) === i)

  return (
    <section className="ix-reactions" aria-label={copy.reactionsLabel} aria-busy={loading}>
      <div className="ix-reaction-row">
        {kinds.map((kind) => {
          const count = data?.counts[kind] ?? 0
          const mine = Boolean(viewer?.mine.includes(kind))
          const inner = (
            <>
              <span className={`ix-ricon ix-ricon-${kind}`}>{ICONS[kind]}</span>
              <span className="ix-rtext">
                <span className="ix-rtitle">{LABEL[kind]}</span>
                <span className="ix-rcount">{loading || status === "error" ? " " : reactionLabel(count, mine)}</span>
              </span>
            </>
          )
          if (loading || status === "error") {
            return (
              <span key={kind} className="ix-react ix-react-static">
                {inner}
              </span>
            )
          }
          if (!viewer) {
            return (
              <Link key={kind} className="ix-react" href={entrarNextPath(back)} aria-label={`${LABEL[kind]}: ${copy.signInToReact}`}>
                {inner}
              </Link>
            )
          }
          if (!viewer.published) {
            return (
              <Link key={kind} className="ix-react" href={`/bienvenida?next=${encodeURIComponent(back)}`}>
                {inner}
              </Link>
            )
          }
          if (viewer.member) {
            return (
              <span key={kind} className="ix-react ix-react-static" title={copy.ownProject}>
                {inner}
              </span>
            )
          }
          return (
            <button
              key={kind}
              type="button"
              className={mine ? "ix-react ix-react-on" : "ix-react"}
              aria-pressed={mine}
              onClick={() => toggleReaction(kind)}
            >
              {inner}
            </button>
          )
        })}
        <OfferTile
          loading={loading || status === "error"}
          count={data?.offerPeople ?? 0}
          offered={Boolean(viewer && data?.comments.some((c) => c.kind === "offer" && c.author?.handle === viewer.handle))}
          href={!viewer ? entrarNextPath(back) : !viewer.published ? `/bienvenida?next=${encodeURIComponent(back)}` : null}
          member={Boolean(viewer?.member)}
          onOpen={() => openOffer(data?.needs[0]?.id ?? null)}
        />
      </div>

      {reactionError ? (
        <p className="ix-status ix-status-error" role="status">
          {reactionError}
        </p>
      ) : null}

      {unique.length > 0 ? (
        <details className="ix-who">
          <summary>
            {copy.whoReacted} ({unique.length})
          </summary>
          <ul>
            {unique.map((p) => (
              <li key={p.handle}>
                <Link href={builderPath(p.handle)} className="ix-who-person">
                  <Avatar name={p.name} url={p.avatarUrl} size={32} />
                  <span>{p.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  )
}

export function Avatar({ name, url, size = 40 }: { name: string; url: string | null; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("")
  return (
    <span className="ix-avatar" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-hidden="true">
      {/* eslint-disable-next-line @next/next/no-img-element -- foto del bucket público de Supabase */}
      {url ? <img src={url} alt="" loading="lazy" /> : initials || "·"}
    </span>
  )
}

function OfferTile({
  loading,
  count,
  offered,
  href,
  member,
  onOpen,
}: {
  loading: boolean
  count: number
  offered: boolean
  href: string | null
  member: boolean
  onOpen: () => void
}) {
  const inner = (
    <>
      <span className="ix-ricon ix-ricon-mano">{HAND}</span>
      <span className="ix-rtext">
        <span className="ix-rtitle">{copy.mano}</span>
        <span className="ix-rcount">{loading ? " " : copy.offerCount(count, offered)}</span>
      </span>
    </>
  )
  if (loading || member) return <span className="ix-react ix-react-mano ix-react-static">{inner}</span>
  if (href) {
    return (
      <Link className="ix-react ix-react-mano" href={href}>
        {inner}
      </Link>
    )
  }
  return (
    <button type="button" className={offered ? "ix-react ix-react-mano ix-react-on" : "ix-react ix-react-mano"} onClick={onOpen}>
      {inner}
    </button>
  )
}
