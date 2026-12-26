"use client"

import Link from "next/link"
import { startTransition, useActionState, useState, type FormEvent } from "react"
import { updateSettings, type SectionState } from "@/app/actions/profile"
import { WhatsappField } from "@/components/auth/whatsapp-field"
import { validateContacts } from "@/lib/builders/validate"
import { whatsappLengthError } from "@/lib/builders/whatsapp"
import { PERFIL_SECTION, perfilSectionPath } from "@/lib/perfil/sections"
import { SaveBar } from "./section-frame"

export type ContactInitial = {
  email: string
  whatsapp: string
  /** El LinkedIn que se comparte: el del perfil (la base los mantiene iguales). */
  linkedinUrl: string
  shareEmail: boolean
  shareWhatsapp: boolean
  shareLinkedin: boolean
  notifyInvites: boolean
}

/** /perfil/contacto: qué se comparte cuando alguien te ofrece o recibe una mano, y los avisos por correo. */
export function ContactForm({ initial }: { initial: ContactInitial }) {
  const [state, dispatch, pending] = useActionState<SectionState, FormData>(updateSettings, {})
  const [shareEmail, setShareEmail] = useState(initial.shareEmail)
  const [shareWhatsapp, setShareWhatsapp] = useState(initial.shareWhatsapp)
  const [shareLinkedin, setShareLinkedin] = useState(initial.shareLinkedin)
  const [whatsapp, setWhatsapp] = useState(initial.whatsapp)
  const [notifyInvites, setNotifyInvites] = useState(initial.notifyInvites)
  const [localError, setLocalError] = useState("")
  const linkedinUrl = initial.linkedinUrl
  const sharingLinkedin = shareLinkedin && Boolean(linkedinUrl)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (pending) return
    const check = validateContacts({
      whatsapp,
      linkedin_url: linkedinUrl,
      share_email: shareEmail,
      share_whatsapp: shareWhatsapp,
      share_linkedin: sharingLinkedin,
    })
    if (!check.ok) {
      setLocalError(check.error)
      return
    }
    const phoneError = whatsappLengthError(check.value.whatsapp)
    if (phoneError) {
      setLocalError(phoneError)
      return
    }
    setLocalError("")
    const fd = new FormData()
    fd.set("whatsapp", check.value.whatsapp)
    if (shareEmail) fd.set("share_email", "on")
    if (shareWhatsapp) fd.set("share_whatsapp", "on")
    if (sharingLinkedin) fd.set("share_linkedin", "on")
    if (notifyInvites) fd.set("notify_invites", "on")
    startTransition(() => dispatch(fd))
  }

  const fieldError = localError || state.fieldErrors?.contacts
  const linksPath = perfilSectionPath(PERFIL_SECTION.links)

  return (
    <form className="pc-form" onSubmit={onSubmit} noValidate>
      <fieldset className="bv-fieldset bv-contact" data-bad={fieldError ? "" : undefined}>
        <legend>Cuando ofrecés o recibís una mano, ¿qué contacto compartimos?</legend>
        <label className="bv-check">
          <input type="checkbox" checked={shareEmail} onChange={(e) => setShareEmail(e.target.checked)} />
          <span>Correo{initial.email ? ` (${initial.email})` : ""}</span>
        </label>
        <label className="bv-check">
          <input type="checkbox" checked={shareWhatsapp} onChange={(e) => setShareWhatsapp(e.target.checked)} />
          <span>WhatsApp</span>
        </label>
        <WhatsappField id="pc-whatsapp" value={whatsapp} onChange={setWhatsapp} />
        <label className="bv-check">
          <input
            type="checkbox"
            checked={sharingLinkedin}
            disabled={!linkedinUrl}
            onChange={(e) => setShareLinkedin(e.target.checked)}
            aria-describedby="pc-linkedin-note"
          />
          <span>LinkedIn</span>
        </label>
        <p id="pc-linkedin-note" className="bv-sub-note">
          {linkedinUrl ? (
            <>
              {linkedinUrl}. Se cambia en{" "}
              <Link href={linksPath} className="bv-link">
                Links
              </Link>
              .
            </>
          ) : (
            <>
              Agregá tu LinkedIn en{" "}
              <Link href={linksPath} className="bv-link">
                Links
              </Link>{" "}
              para poder compartirlo.
            </>
          )}
        </p>
        <p className="bv-help">El correo y el WhatsApp solo los ve la otra persona, por correo. Nunca salen en público.</p>
        {fieldError ? <span className="bv-field-error">{fieldError}</span> : null}
      </fieldset>

      <fieldset className="bv-fieldset">
        <legend>Avisos por correo</legend>
        <label className="bv-check">
          <input type="checkbox" checked={notifyInvites} onChange={(e) => setNotifyInvites(e.target.checked)} />
          <span>Cuando me invitan a un equipo</span>
        </label>
      </fieldset>

      <SaveBar label="Guardar contacto y avisos" busy={pending} error={state.error} />
    </form>
  )
}
