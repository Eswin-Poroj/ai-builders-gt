"use client"

import Link from "next/link"
import { useActionState, useEffect, useId, useRef, useState } from "react"
import { reviewProjectAction, type ReviewState } from "@/app/actions/admin"
import { RejectSheet } from "@/components/admin/reject-sheet"
import { adminCopy as copy } from "@/content/admin"
import { PROJECT_DECISION } from "@/lib/admin/domain/constants"
import type { QueueProject } from "@/lib/admin/domain/types"
import { ADMIN_PROJECTS_PATH, ADMIN_SELECTED_PARAM } from "@/lib/admin/paths"
import { STAGE_LABEL, builderPath, projectPath } from "@/lib/projects/constants"

/** Un proyecto de la cola con su espera ya escrita en el servidor (sin desfase de hora). */
export type QueueItem = QueueProject & { waiting: string }

const SHORT_PROBLEM = 220
const IDLE: ReviewState = { kind: "idle" }

const EXTERNAL = (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    <path d="M8 16L16 8M9 8h7v7" />
  </svg>
)

function ExternalLink({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="ad-btn ad-btn-sm" target="_blank" rel="noopener noreferrer">
      {label}
      {EXTERNAL}
      <span className="ad-sr"> {copy.newTab}</span>
    </a>
  )
}

const selectHref = (slug: string) => `${ADMIN_PROJECTS_PATH}?${ADMIN_SELECTED_PARAM}=${encodeURIComponent(slug)}`

/**
 * La cola de revisión: una tarjeta a la vez, con Publicar y Rechazar fijos
 * abajo en celular. Después de decidir queda un aviso con Deshacer, sin tiempo
 * límite, hasta que la persona pasa al siguiente.
 */
export function ReviewQueue({ items, selected, emptyLast }: { items: QueueItem[]; selected: string | null; emptyLast: string | null }) {
  const [state, action, pending] = useActionState(reviewProjectAction, IDLE)
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  // La hoja se abre para un proyecto y se cierra sola con la primera decisión guardada después.
  const [sheet, setSheet] = useState<{ slug: string; base: ReviewState } | null>(null)
  const [expandedFor, setExpandedFor] = useState<string | null>(null)
  const cardRef = useRef<HTMLElement>(null)
  const shownSlug = useRef<string | null>(null)
  const ids = { effect: useId(), problem: useId() }

  const current = items.find((p) => p.slug === selected) ?? items[0] ?? null
  const done = state.kind === "done" && state.decision !== PROJECT_DECISION.undo && state.at !== dismissedAt ? state : null
  const noteError = state.kind === "error" && state.field === "note" ? state.message : null
  const generalError = state.kind === "error" && !state.field ? state.message : null

  // "base" es el estado al abrir: mientras no llegue otro, o si llega un error, sigue abierta.
  const sheetOpen =
    sheet !== null && current !== null && sheet.slug === current.slug && (state === sheet.base || (state.kind === "error" && state.field === "note"))
  const expanded = current !== null && expandedFor === current.slug

  // Al cambiar de proyecto (en escritorio, desde la cola) el foco va al detalle.
  useEffect(() => {
    const slug = done ? null : (current?.slug ?? null)
    if (slug && shownSlug.current && shownSlug.current !== slug) cardRef.current?.focus()
    if (slug) shownSlug.current = slug
  }, [current?.slug, done])

  const position = current ? items.indexOf(current) + 1 : 0
  const firstName = current?.team[0]?.name.split(" ")[0] ?? null

  return (
    <div className="ad-review">
      <div>
        <h1 className="ad-title">{copy.projects.title}</h1>
        {current && !done ? <p className="ad-muted">{copy.projects.position(position, items.length)}</p> : null}
      </div>

      {generalError ? (
        <p className="ad-alert" role="alert">
          {generalError}
        </p>
      ) : null}

      {items.length > 0 ? (
        <section aria-label={copy.projects.queueTitle}>
          <h2 className="ad-h3 ad-queue-title">{copy.projects.queueTitle}</h2>
          <ul className="ad-queue">
            {items.map((p) => (
              <li key={p.slug}>
                <Link href={selectHref(p.slug)} aria-current={p.slug === current?.slug && !done ? "true" : undefined} scroll={false}>
                  <strong>{p.title}</strong>
                  <span>{p.team[0]?.name ?? ""}</span>
                  <span>{copy.projects.waiting(p.waiting)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {done ? (
        <div className="ad-status" role="status">
          <p className="ad-status-title">
            {done.decision === PROJECT_DECISION.publish ? copy.projects.done.published(done.title) : copy.projects.done.rejected(done.title)}
          </p>
          <p className="ad-muted">
            {done.decision === PROJECT_DECISION.publish ? copy.projects.done.publishedText : copy.projects.done.rejectedText}
          </p>
          <div className="ad-row">
            <form action={action}>
              <input type="hidden" name="slug" value={done.slug} />
              <input type="hidden" name="title" value={done.title} />
              <input type="hidden" name="decision" value={PROJECT_DECISION.undo} />
              <button type="submit" className="ad-btn" disabled={pending}>
                {copy.projects.done.undo}
              </button>
            </form>
            <button type="button" className="ad-btn ad-btn-light" onClick={() => setDismissedAt(done.at)}>
              {copy.projects.done.next}
            </button>
          </div>
          <p className="ad-muted">{copy.projects.done.undoHint}</p>
        </div>
      ) : current ? (
        <article ref={cardRef} className="ad-card" aria-labelledby={`${ids.problem}-title`} tabIndex={-1}>
          <ul className="ad-tags" aria-label={copy.projects.tagsLabel}>
            <li className="ad-tag">{STAGE_LABEL[current.stage as keyof typeof STAGE_LABEL] ?? current.stage}</li>
            {current.firstProject && current.creatorName ? (
              <li className="ad-tag" data-tone="outline">
                {copy.projects.firstProject(current.creatorName.split(" ")[0])}
              </li>
            ) : null}
          </ul>
          <div>
            <h2 id={`${ids.problem}-title`} className="ad-card-title">
              {current.title}
            </h2>
            <p className="ad-muted">{current.oneLiner}</p>
          </div>
          <div>
            <h3 className="ad-h3">{copy.projects.problem}</h3>
            <p id={ids.problem} className="ad-prose">
              {expanded || current.problem.length <= SHORT_PROBLEM
                ? current.problem
                : `${current.problem.slice(0, SHORT_PROBLEM).trimEnd()}…`}
            </p>
            {current.problem.length > SHORT_PROBLEM ? (
              <button type="button" className="ad-link" aria-expanded={expanded} aria-controls={ids.problem} onClick={() => setExpandedFor(expanded ? null : current.slug)}>
                {expanded ? copy.projects.showLess : copy.projects.showMore}
              </button>
            ) : null}
          </div>
          {current.team.length > 0 ? (
            <div>
              <h3 className="ad-h3">{copy.projects.team}</h3>
              <ul className="ad-team">
                {current.team.map((m) => (
                  <li key={m.handle}>
                    <Link href={builderPath(m.handle)} target="_blank" rel="noopener">
                      {m.name}
                      <span className="ad-sr"> {copy.newTab}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="ad-links">
            {current.links.repo ? <ExternalLink href={current.links.repo} label={copy.projects.links.repo} /> : null}
            {current.links.demo ? <ExternalLink href={current.links.demo} label={copy.projects.links.demo} /> : null}
            {current.links.video ? <ExternalLink href={current.links.video} label={copy.projects.links.video} /> : null}
            {current.links.press ? <ExternalLink href={current.links.press} label={copy.projects.links.press} /> : null}
            <ExternalLink href={projectPath(current.slug)} label={copy.projects.links.public} />
          </div>
          {current.needs.length > 0 ? (
            <p className="ad-note">
              <strong>{copy.projects.needs}</strong> {current.needs.join(", ")}
            </p>
          ) : null}

          <div className="ad-decide">
            <p id={ids.effect}>{firstName ? copy.projects.effect(firstName) : copy.projects.effectNoName}</p>
            <div className="ad-decide-row">
              <button type="button" className="ad-btn ad-btn-decide" onClick={() => setSheet({ slug: current.slug, base: state })}>
                {copy.projects.reject}
              </button>
              <form action={action} className="ad-decide-form">
                <input type="hidden" name="slug" value={current.slug} />
                <input type="hidden" name="title" value={current.title} />
                <input type="hidden" name="decision" value={PROJECT_DECISION.publish} />
                <button type="submit" className="ad-btn ad-btn-decide ad-btn-mint" aria-describedby={ids.effect} disabled={pending}>
                  {copy.projects.publish}
                </button>
              </form>
            </div>
          </div>
          <div className="ad-decide-spacer" aria-hidden="true" />
        </article>
      ) : (
        <div className="ad-status">
          <p className="ad-status-title">{copy.projects.empty}</p>
          {emptyLast ? <p className="ad-muted">{copy.projects.emptyLast(emptyLast)}</p> : null}
        </div>
      )}

      {current ? (
        <RejectSheet
          key={current.slug}
          open={sheetOpen}
          onClose={() => setSheet(null)}
          slug={current.slug}
          title={current.title}
          action={action}
          pending={pending}
          error={sheetOpen && state !== sheet?.base ? noteError : null}
        />
      ) : null}
    </div>
  )
}
