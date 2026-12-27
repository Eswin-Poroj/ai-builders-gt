"use client"

import { useActionState, useId, useState, type ReactNode } from "react"
import type { DecisionState } from "@/app/actions/admin"
import { adminCopy as copy } from "@/content/admin"
import { ADMIN_DECISION_FIELD } from "@/lib/admin/paths"

export type DecisionButton = { value: string; label: string; tone?: "mint" | "lilac" | "coral" }

export type DecisionItem = {
  key: string
  /** La tarjeta en sí, armada en el servidor. */
  content: ReactNode
  /** Campos ocultos que la acción necesita (id, title, slug…). */
  fields: Record<string, string>
  decisions: DecisionButton[]
  /** Qué pasa al decidir, ligado al botón principal. */
  effect?: string
}

const IDLE: DecisionState = { kind: "idle" }

function Hidden({ fields }: { fields: Record<string, string> }) {
  return (
    <>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  )
}

const toneClass = (tone?: DecisionButton["tone"]) =>
  tone === "mint" ? " ad-btn-mint" : tone === "coral" ? " ad-btn-coral" : tone === "lilac" ? " ad-btn-lilac" : ""

/**
 * Una cola de tarjetas con sus decisiones (charlas, reportes, moderar). Después
 * de decidir queda un aviso arriba con Deshacer, sin tiempo límite: vive en la
 * lista, así que no se pierde cuando la tarjeta sale de la cola.
 */
export function DecisionList({
  action,
  items,
  empty,
  withNote = false,
}: {
  action: (state: DecisionState, form: FormData) => Promise<DecisionState>
  items: DecisionItem[]
  empty: string
  withNote?: boolean
}) {
  const [state, formAction, pending] = useActionState(action, IDLE)
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  const done = state.kind === "done" && state.at !== dismissedAt ? state : null
  const error = state.kind === "error" ? state.message : null
  const baseId = useId()

  return (
    <div className="ad-stack">
      {done ? (
        <div className="ad-status" role="status">
          <p className="ad-status-title">{done.message}</p>
          <div className="ad-row">
            {done.undo ? (
              <form action={formAction}>
                <Hidden fields={done.fields} />
                <input type="hidden" name={ADMIN_DECISION_FIELD} value={done.undo} />
                <button type="submit" className="ad-btn" disabled={pending}>
                  {copy.decision.undo}
                </button>
              </form>
            ) : null}
            <button type="button" className="ad-btn ad-btn-light" onClick={() => setDismissedAt(done.at)}>
              {copy.decision.keepGoing}
            </button>
          </div>
        </div>
      ) : null}

      {error ? (
        <p className="ad-alert" role="alert">
          {error}
        </p>
      ) : null}

      {items.length === 0 ? (
        <div className="ad-status">
          <p className="ad-status-title">{empty}</p>
        </div>
      ) : (
        items.map((item, i) => {
          const effectId = `${baseId}-effect-${i}`
          const noteId = `${baseId}-note-${i}`
          const primary = item.decisions[item.decisions.length - 1]?.value
          return (
            <article key={item.key} className="ad-card">
              {item.content}
              {item.decisions.length > 0 ? (
                <form action={formAction} className="ad-stack">
                  <Hidden fields={item.fields} />
                  {withNote ? (
                    <div>
                      <label htmlFor={noteId} className="ad-h3">
                        {copy.decision.noteLabel}
                      </label>
                      <textarea id={noteId} name="note" className="ad-textarea" rows={2} maxLength={500} aria-describedby={`${noteId}-help`} />
                      <p id={`${noteId}-help`} className="ad-muted">
                        {copy.decision.noteHelp}
                      </p>
                    </div>
                  ) : null}
                  {item.effect ? (
                    <p id={effectId} className="ad-muted">
                      {item.effect}
                    </p>
                  ) : null}
                  <div className="ad-decide-row">
                    {item.decisions.map((d) => (
                      <button
                        key={d.value}
                        type="submit"
                        name={ADMIN_DECISION_FIELD}
                        value={d.value}
                        className={`ad-btn ad-btn-decide${toneClass(d.tone)}`}
                        aria-describedby={item.effect && d.value === primary ? effectId : undefined}
                        disabled={pending}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </form>
              ) : null}
            </article>
          )
        })
      )}
    </div>
  )
}
