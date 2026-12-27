"use client"

import { useEffect, useId, useRef, useState } from "react"
import { adminCopy as copy } from "@/content/admin"
import { PROJECT_DECISION } from "@/lib/admin/domain/constants"

const ERROR_ICON = (
  <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v6M12 16.5v.5" />
  </svg>
)

/**
 * La hoja "No publicar": un <dialog> modal. El foco entra al motivo, Escape
 * cierra y al cerrar el foco vuelve a "Rechazar". En celular sube desde abajo;
 * en escritorio va centrada.
 */
export function RejectSheet({
  open,
  onClose,
  slug,
  title,
  action,
  pending,
  error,
}: {
  open: boolean
  onClose: () => void
  slug: string
  title: string
  action: (form: FormData) => void
  pending: boolean
  /** El error del motivo que devolvió la acción. */
  error: string | null
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const fieldRef = useRef<HTMLTextAreaElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)
  const [note, setNote] = useState("")
  const ids = { title: useId(), help: useId(), field: useId(), error: useId() }

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      returnTo.current = document.activeElement as HTMLElement | null
      dialog.showModal()
      fieldRef.current?.focus()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  // Un error nuevo devuelve el foco al campo, para corregirlo sin buscarlo.
  useEffect(() => {
    if (error) fieldRef.current?.focus()
  }, [error])

  return (
    <dialog
      ref={ref}
      className="ad-sheet"
      aria-labelledby={ids.title}
      aria-describedby={ids.help}
      onClose={() => {
        onClose()
        returnTo.current?.focus()
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <form action={action}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="title" value={title} />
        <input type="hidden" name="decision" value={PROJECT_DECISION.reject} />
        <h2 id={ids.title} className="ad-title">
          {copy.projects.sheet.title(title)}
        </h2>
        <p id={ids.help} className="ad-muted">
          {copy.projects.sheet.help}
        </p>
        <label htmlFor={ids.field}>
          {copy.projects.sheet.label} <span>{copy.projects.sheet.required}</span>
        </label>
        <textarea
          ref={fieldRef}
          id={ids.field}
          name="note"
          className="ad-textarea"
          rows={3}
          maxLength={500}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? ids.error : undefined}
        />
        {error ? (
          <p id={ids.error} className="ad-alert" role="alert">
            {ERROR_ICON}
            {error}
          </p>
        ) : null}
        <div role="group" aria-label={copy.projects.sheet.reasonsLabel} className="ad-row">
          {copy.projects.reasons.map((r) => (
            <button key={r.label} type="button" className="ad-btn ad-btn-sm" onClick={() => setNote(r.text)}>
              {r.label}
            </button>
          ))}
        </div>
        <div className="ad-decide-row">
          <button type="button" className="ad-btn ad-btn-decide" onClick={onClose}>
            {copy.projects.sheet.cancel}
          </button>
          <button type="submit" className="ad-btn ad-btn-decide ad-btn-coral" disabled={pending}>
            {copy.projects.sheet.confirm}
          </button>
        </div>
      </form>
    </dialog>
  )
}
