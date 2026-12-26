"use client"

import Link from "next/link"
import { useActionState, useEffect, useId, useRef, useState } from "react"
import { addComment, type CommentState } from "@/app/actions/interaction"
import { useInteraction } from "@/components/interaction/interaction-context"
import { interactionCopy as copy } from "@/content/interaction"
import { COMMENT_KIND, COMMENT_LIMITS } from "@/lib/interaction/rules"

const OTHER = "otra"

/**
 * La hoja "Te echo la mano". En celular sube desde abajo a todo el ancho; en
 * escritorio va centrada. Es un <dialog> modal: el foco se queda adentro,
 * Escape cierra y al cerrar el foco vuelve a donde estaba.
 */
export function OfferSheet() {
  const { offerNeed, closeOffer, viewer, data, ownerName } = useInteraction()
  const ref = useRef<HTMLDialogElement>(null)
  const returnTo = useRef<HTMLElement | null>(null)
  const open = offerNeed !== undefined

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      returnTo.current = document.activeElement as HTMLElement | null
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      className="ix-sheet"
      aria-labelledby="ix-sheet-title"
      onClose={() => {
        closeOffer()
        returnTo.current?.focus()
      }}
      onClick={(e) => {
        // Tocar el fondo (fuera de la hoja) la cierra.
        if (e.target === e.currentTarget) closeOffer()
      }}
    >
      {open && viewer && data ? (
        <OfferForm key={String(offerNeed)} initialNeed={offerNeed ?? OTHER} ownerName={ownerName} />
      ) : null}
    </dialog>
  )
}

function OfferForm({ initialNeed, ownerName }: { initialNeed: string; ownerName: string }) {
  const { slug, viewer, data, closeOffer, offerSent } = useInteraction()
  const [need, setNeed] = useState(initialNeed)
  const [body, setBody] = useState("")
  const [key] = useState(() => crypto.randomUUID())
  const msgId = useId()
  const [state, dispatch, pending] = useActionState<CommentState, FormData>(async (prev, fd) => {
    const result = await addComment(slug, prev, fd)
    if (result.comment) offerSent(result.comment, result.emailed === true)
    return result
  }, {})

  const needs = data?.needs ?? []
  const shares = viewer?.shares
  const shared = [shares?.email, shares?.whatsapp, shares?.linkedin].filter(Boolean).join(" · ")

  return (
    <form action={dispatch} className="ix-sheet-body">
      <h2 id="ix-sheet-title" className="hm-serif ix-sheet-title">
        {copy.offerTitle(ownerName)}
      </h2>
      <p className="ix-sheet-lede">{copy.offerLede}</p>

      {needs.length > 0 ? (
        <fieldset className="ix-needs">
          <legend className="ix-label">{copy.offerWithWhat}</legend>
          {[...needs.map((n) => ({ id: n.id, title: n.title })), { id: OTHER, title: copy.offerOther }].map((option) => (
            <label key={option.id} className={need === option.id ? "ix-opt ix-opt-on" : "ix-opt"}>
              <input type="radio" name="need_pick" checked={need === option.id} onChange={() => setNeed(option.id)} />
              <span>{option.title}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      <input type="hidden" name="need_id" value={need === OTHER ? "" : need} />
      <input type="hidden" name="kind" value={COMMENT_KIND.offer} />
      <input type="hidden" name="client_key" value={key} />

      <label htmlFor={msgId} className="ix-label">
        {copy.offerMessage}
      </label>
      <textarea
        id={msgId}
        name="body"
        rows={4}
        required
        maxLength={COMMENT_LIMITS.body + 50}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={copy.offerPlaceholder}
        className="ix-textarea"
      />

      <div className="ix-privacy">
        <p>
          <strong>{copy.offerPublic}</strong> {copy.offerPublicText}
        </p>
        <p>
          <strong>{copy.offerPrivate(ownerName)}</strong> {shared || copy.offerNoShares}{" "}
          <Link href="/perfil/contacto">{copy.offerChange}</Link>
        </p>
      </div>

      {state.error ? (
        <p className="ix-status ix-status-error" role="alert">
          {state.error}
        </p>
      ) : null}

      <div className="ix-sheet-actions">
        <button type="submit" className="hm-btn hm-btn-mint" disabled={pending || !body.trim()}>
          {pending ? copy.sending : copy.offerSend}
        </button>
        <button type="button" className="hm-btn hm-btn-ghost" onClick={closeOffer}>
          {copy.cancel}
        </button>
      </div>
    </form>
  )
}

/** "Te echo la mano con esto" bajo cada búsqueda (la lista la pinta el servidor). */
export function OfferNeedButton({ title }: { title: string }) {
  const { data, viewer, openOffer } = useInteraction()
  const need = data?.needs.find((n) => n.title === title)
  if (!need || !viewer || !viewer.published || viewer.member) return null
  return (
    <button type="button" className="hm-btn hm-btn-ghost hm-btn-sm ix-need-btn" onClick={() => openOffer(need.id)}>
      {copy.offerNeedButton}
    </button>
  )
}

/** El aviso de arriba después de ofrecer la mano. */
export function OfferNotice() {
  const { offerNotice, dismissNotice, ownerName } = useInteraction()
  if (!offerNotice) return null
  return (
    <div className={offerNotice.emailed ? "ix-notice" : "ix-notice ix-notice-soft"} role="status">
      <span>{offerNotice.emailed ? copy.offerSentEmailed(ownerName) : copy.offerSentNoEmail}</span>
      <button type="button" className="ix-link" onClick={dismissNotice}>
        {copy.close}
      </button>
    </div>
  )
}
