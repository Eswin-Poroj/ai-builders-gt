"use client"

import { startTransition, useActionState, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import {
  deleteAccount,
  updateProfile,
  updateSettings,
  type DeleteState,
  type ProfileState,
  type SettingsState,
} from "@/app/actions/profile"
import { AVATAR_CHANGED_EVENT } from "@/lib/builders/avatar"
import { PHOTO_READ_ERROR, PHOTO_UPLOAD_ERROR, prepareAvatar, uploadAvatar } from "@/lib/builders/avatar-upload"
import {
  DEPARTAMENTOS,
  PROFILE_LIMITS,
  validateContacts,
  validateProfileEdit,
  type ProfileEditErrors,
} from "@/lib/builders/validate"
import { whatsappLengthError } from "@/lib/builders/whatsapp"
import { ImageReadError } from "@/lib/images/resize"
import { TOPICS, TOPIC_LABEL, type Topic } from "@/lib/topics"
import { WhatsappField } from "./whatsapp-field"

export type ProfileInitial = {
  displayName: string
  handle: string
  headline: string
  location: string
  bio: string
  topics: Topic[]
  books: string[]
  github: string
  linkedin: string
  website: string
  avatarUrl: string
  /**
   * LinkedIn de "Contacto y avisos" cuando el perfil no tiene uno (cuentas de
   * antes de que fueran el mismo). Se ofrece para copiarlo; no se publica solo.
   */
  contactLinkedin: string
}

export function ProfileForm({ userId, initial }: { userId: string; initial: ProfileInitial }) {
  const [state, dispatch, pending] = useActionState<ProfileState, FormData>(updateProfile, {})
  const [name, setName] = useState(initial.displayName)
  const [headline, setHeadline] = useState(initial.headline)
  const [location, setLocation] = useState(initial.location)
  const [bio, setBio] = useState(initial.bio)
  const [topics, setTopics] = useState<Topic[]>(initial.topics.slice(0, PROFILE_LIMITS.topicsMax))
  const [books, setBooks] = useState<string[]>(initial.books)
  const [github, setGithub] = useState(initial.github)
  const [linkedin, setLinkedin] = useState(initial.linkedin)
  const [website, setWebsite] = useState(initial.website)

  const [photo, setPhoto] = useState<Blob | null>(null)
  const [photoUrl, setPhotoUrl] = useState(initial.avatarUrl)
  const [photoErr, setPhotoErr] = useState("")
  const [uploadedPath, setUploadedPath] = useState("")
  const [uploading, setUploading] = useState(false)
  const [errors, setErrors] = useState<ProfileEditErrors & { avatar_path?: string }>({})
  const [formError, setFormError] = useState("")
  const [saved, setSaved] = useState(false)
  const objectUrl = useRef("")
  const lastState = useRef(state)
  /** Este envío lleva una foto nueva. */
  const sentPhoto = useRef(false)

  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    },
    [],
  )

  useEffect(() => {
    if (state === lastState.current) return
    lastState.current = state
    setErrors(state.fieldErrors ?? {})
    setFormError(state.error ?? "")
    setSaved(state.saved === true)
    if (state.saved) {
      // Ya quedó guardada: la próxima vez no hay que volver a subirla.
      setPhoto(null)
      if (sentPhoto.current) {
        // El botón de cuenta del encabezado vuelve a pedir la foto.
        sentPhoto.current = false
        window.dispatchEvent(new Event(AVATAR_CHANGED_EVENT))
      }
    }
  }, [state])

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      const blob = await prepareAvatar(file)
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = URL.createObjectURL(blob)
      setPhoto(blob)
      setPhotoUrl(objectUrl.current)
      setUploadedPath("")
      setPhotoErr("")
      setSaved(false)
    } catch (error) {
      if (!(error instanceof ImageReadError)) console.error("[perfil] foto", error)
      setPhotoErr(PHOTO_READ_ERROR)
    }
  }

  function toggleTopic(topic: Topic) {
    setSaved(false)
    setTopics((cur) => {
      if (cur.includes(topic)) return cur.filter((t) => t !== topic)
      return cur.length >= PROFILE_LIMITS.topicsMax ? cur : [...cur, topic]
    })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (uploading || pending) return
    setFormError("")
    setSaved(false)
    const check = validateProfileEdit({
      display_name: name,
      headline,
      location,
      bio,
      topics,
      books,
      links: { github, linkedin, website },
    })
    if (!check.ok) {
      setErrors(check.errors)
      return
    }
    setErrors({})

    let path = uploadedPath
    if (photo && !path) {
      setUploading(true)
      try {
        const target = await uploadAvatar(userId, photo)
        if (!target) {
          setFormError(PHOTO_UPLOAD_ERROR)
          return
        }
        path = target
        setUploadedPath(target)
      } finally {
        setUploading(false)
      }
    }

    const fd = new FormData()
    fd.set("display_name", check.value.display_name)
    fd.set("headline", check.value.headline)
    fd.set("location", check.value.location)
    fd.set("bio", check.value.bio)
    check.value.topics.forEach((t) => fd.append("topic", t))
    check.value.books.forEach((b) => fd.append("book", b))
    fd.set("github", check.value.links.github)
    fd.set("linkedin", check.value.links.linkedin)
    fd.set("website", check.value.links.website)
    if (path) fd.set("avatar_path", path)
    sentPhoto.current = Boolean(path)
    startTransition(() => dispatch(fd))
  }

  const busy = uploading || pending
  const photoError = photoErr || errors.avatar_path

  return (
    <form id="datos" className="bv-card pf-section" onSubmit={onSubmit} noValidate aria-labelledby="pf-data-title">
      <h2 id="pf-data-title" className="hm-serif pf-h2">
        Tu perfil
      </h2>

      <div className="bv-photo" data-bad={photoError ? "" : undefined}>
        <label htmlFor="pf-photo" className="bv-photo-circle" data-empty={!photoUrl || undefined}>
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) o foto pública
            <img src={photoUrl} alt="Tu foto" />
          ) : (
            <svg width="38" height="38" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4m0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5" />
            </svg>
          )}
        </label>
        <input id="pf-photo" className="hm-sr" type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} aria-describedby="pf-photo-help" />
        <div>
          <label htmlFor="pf-photo" className="bv-photo-title">
            Cambiar foto
          </label>
          <p id="pf-photo-help" className="bv-help">
            De frente y con buena luz. JPG, PNG o WebP.
          </p>
          {photoError ? (
            <p className="bv-field-error" role="alert">
              {photoError}
            </p>
          ) : null}
        </div>
      </div>

      <div className="bv-field" data-bad={errors.display_name ? "" : undefined}>
        <label htmlFor="pf-name">Nombre</label>
        <input
          id="pf-name"
          type="text"
          autoComplete="name"
          value={name}
          maxLength={PROFILE_LIMITS.nameMax}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={errors.display_name ? true : undefined}
        />
        {errors.display_name ? <span className="bv-field-error">{errors.display_name}</span> : null}
      </div>

      <div className="bv-field">
        <span id="pf-handle-label" className="pf-label">
          Usuario
        </span>
        <div className="pf-readonly" aria-labelledby="pf-handle-label">
          aibuildersgt.com/builders/{initial.handle}
        </div>
        <span className="bv-help">El usuario no se cambia desde acá. Si lo necesitás, escribinos.</span>
      </div>

      <div className="bv-field" data-bad={errors.headline ? "" : undefined}>
        <label htmlFor="pf-headline" className="bv-label-row">
          <span>¿Qué estás construyendo o en qué trabajás?</span>
          <span className="bv-count">
            {headline.length} / {PROFILE_LIMITS.headlineMax}
          </span>
        </label>
        <input
          id="pf-headline"
          type="text"
          value={headline}
          maxLength={PROFILE_LIMITS.headlineMax}
          onChange={(e) => setHeadline(e.target.value)}
          aria-invalid={errors.headline ? true : undefined}
        />
        {errors.headline ? <span className="bv-field-error">{errors.headline}</span> : null}
      </div>

      <div className="bv-field pf-field" data-bad={errors.bio ? "" : undefined}>
        <label htmlFor="pf-bio" className="bv-label-row">
          <span>Presentación</span>
          <span className="bv-count">
            {bio.length} / {PROFILE_LIMITS.bioMax}
          </span>
        </label>
        <textarea
          id="pf-bio"
          value={bio}
          maxLength={PROFILE_LIMITS.bioMax}
          onChange={(e) => setBio(e.target.value)}
          aria-invalid={errors.bio ? true : undefined}
        />
        {errors.bio ? <span className="bv-field-error">{errors.bio}</span> : null}
      </div>

      <div className="bv-field" data-bad={errors.location ? "" : undefined}>
        <label htmlFor="pf-location">Departamento</label>
        <select id="pf-location" value={location} onChange={(e) => setLocation(e.target.value)}>
          <option value="">Elegí tu departamento</option>
          {DEPARTAMENTOS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        {errors.location ? <span className="bv-field-error">{errors.location}</span> : null}
      </div>

      <fieldset className="bv-fieldset" data-bad={errors.topics ? "" : undefined}>
        <legend>
          Temas que te interesan <span className="bv-req">(hasta {PROFILE_LIMITS.topicsMax})</span>
        </legend>
        <div className="bv-chips">
          {TOPICS.map((t) => {
            const on = topics.includes(t)
            const full = !on && topics.length >= PROFILE_LIMITS.topicsMax
            return (
              <button key={t} type="button" className="bv-chip" aria-pressed={on} disabled={full} onClick={() => toggleTopic(t)}>
                {TOPIC_LABEL[t]}
              </button>
            )
          })}
        </div>
        {errors.topics ? <span className="bv-field-error">{errors.topics}</span> : null}
      </fieldset>

      <fieldset className="bv-fieldset" data-bad={errors.books ? "" : undefined}>
        <legend>
          Libros que te marcaron <span className="bv-req">(hasta {PROFILE_LIMITS.booksMax})</span>
        </legend>
        {books.map((b, i) => (
          <div key={i} className="bv-field pf-book">
            <input
              type="text"
              aria-label={`Libro ${i + 1}`}
              value={b}
              maxLength={PROFILE_LIMITS.bookMax}
              placeholder="Título y autor"
              onChange={(e) => setBooks((cur) => cur.map((x, j) => (j === i ? e.target.value : x)))}
            />
            <button
              type="button"
              className="hm-btn hm-btn-ghost hm-btn-sm"
              onClick={() => setBooks((cur) => cur.filter((_, j) => j !== i))}
              aria-label={`Quitar libro ${i + 1}`}
            >
              Quitar
            </button>
          </div>
        ))}
        {books.length < PROFILE_LIMITS.booksMax ? (
          <button type="button" className="bv-link" style={{ alignSelf: "flex-start" }} onClick={() => setBooks((cur) => [...cur, ""])}>
            Agregar un libro
          </button>
        ) : null}
        {errors.books ? <span className="bv-field-error">{errors.books}</span> : null}
      </fieldset>

      <fieldset className="bv-fieldset" data-bad={errors.links ? "" : undefined}>
        <legend>Tus links</legend>
        <div className="bv-field">
          <label htmlFor="pf-github">GitHub</label>
          <input id="pf-github" type="url" inputMode="url" placeholder="https://github.com/tu-usuario" value={github} onChange={(e) => setGithub(e.target.value)} />
        </div>
        <div className="bv-field">
          <label htmlFor="pf-linkedin">LinkedIn</label>
          <input
            id="pf-linkedin"
            type="url"
            inputMode="url"
            placeholder="https://linkedin.com/in/tu-usuario"
            value={linkedin}
            onChange={(e) => setLinkedin(e.target.value)}
            aria-describedby="pf-linkedin-help"
          />
          {!linkedin.trim() && initial.contactLinkedin ? (
            <span id="pf-linkedin-help" className="bv-help">
              En tu contacto tenés {initial.contactLinkedin}.{" "}
              <button type="button" className="bv-link" onClick={() => setLinkedin(initial.contactLinkedin)}>
                Usar ese
              </button>
            </span>
          ) : (
            <span id="pf-linkedin-help" className="bv-help">
              Sale en tu perfil y es el que compartís en Contacto y avisos.
            </span>
          )}
        </div>
        <div className="bv-field">
          <label htmlFor="pf-website">Sitio web</label>
          <input id="pf-website" type="url" inputMode="url" placeholder="https://tusitio.com" value={website} onChange={(e) => setWebsite(e.target.value)} />
        </div>
        {errors.links ? <span className="bv-field-error">{errors.links}</span> : null}
      </fieldset>

      {formError ? (
        <p className="bv-error" role="alert">
          {formError}
        </p>
      ) : null}
      {saved ? (
        <p className="pf-ok" role="status">
          Listo, guardamos tus cambios.
        </p>
      ) : null}

      <button type="submit" className="hm-btn hm-btn-mint bv-submit" disabled={busy}>
        {busy ? "Guardando…" : "Guardar cambios"}
      </button>
    </form>
  )
}

export type SettingsInitial = {
  email: string
  whatsapp: string
  /** El LinkedIn que se comparte: el del perfil (la base los mantiene iguales). */
  linkedinUrl: string
  shareEmail: boolean
  shareWhatsapp: boolean
  shareLinkedin: boolean
  notifyInvites: boolean
}

export function SettingsForm({ initial }: { initial: SettingsInitial }) {
  const [state, dispatch, pending] = useActionState<SettingsState, FormData>(updateSettings, {})
  const [shareEmail, setShareEmail] = useState(initial.shareEmail)
  const [shareWhatsapp, setShareWhatsapp] = useState(initial.shareWhatsapp)
  const [shareLinkedin, setShareLinkedin] = useState(initial.shareLinkedin)
  const [whatsapp, setWhatsapp] = useState(initial.whatsapp)
  const [notifyInvites, setNotifyInvites] = useState(initial.notifyInvites)
  const [localError, setLocalError] = useState("")
  const [dirty, setDirty] = useState(false)

  // El LinkedIn se edita en "Tu perfil": cuando cambia allá, la página vuelve
  // con el nuevo y con si se sigue compartiendo.
  const linkedinUrl = initial.linkedinUrl
  useEffect(() => {
    setShareLinkedin(initial.shareLinkedin)
  }, [linkedinUrl, initial.shareLinkedin])
  const sharingLinkedin = shareLinkedin && Boolean(linkedinUrl)

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    setDirty(false)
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
    const lengthError = whatsappLengthError(check.value.whatsapp)
    if (lengthError) {
      setLocalError(lengthError)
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

  const touch = <T,>(set: (v: T) => void) => (v: T) => {
    setDirty(true)
    set(v)
  }
  const fieldError = localError || state.fieldError
  const showSaved = state.saved && !dirty && !localError

  return (
    <form id="contacto" className="bv-card pf-section" onSubmit={onSubmit} noValidate aria-labelledby="pf-contact-title">
      <h2 id="pf-contact-title" className="hm-serif pf-h2">
        Contacto y avisos
      </h2>

      <fieldset className="bv-fieldset bv-contact" data-bad={fieldError ? "" : undefined}>
        <legend>Cuando ofrecés o recibís una mano, ¿qué contacto compartimos?</legend>
        <label className="bv-check">
          <input type="checkbox" checked={shareEmail} onChange={(e) => touch(setShareEmail)(e.target.checked)} />
          <span>Correo{initial.email ? ` (${initial.email})` : ""}</span>
        </label>
        <label className="bv-check">
          <input type="checkbox" checked={shareWhatsapp} onChange={(e) => touch(setShareWhatsapp)(e.target.checked)} />
          <span>WhatsApp</span>
        </label>
        <WhatsappField id="pf-whatsapp" value={whatsapp} onChange={touch(setWhatsapp)} />
        <label className="bv-check">
          <input
            type="checkbox"
            checked={sharingLinkedin}
            disabled={!linkedinUrl}
            onChange={(e) => touch(setShareLinkedin)(e.target.checked)}
            aria-describedby="pf-linkedin-note"
          />
          <span>LinkedIn</span>
        </label>
        <p id="pf-linkedin-note" className="bv-sub-note">
          {linkedinUrl ? (
            <>
              {linkedinUrl}. Se cambia en <a href="#datos" className="bv-link">Tus links</a>.
            </>
          ) : (
            <>
              Agregá tu LinkedIn en <a href="#datos" className="bv-link">Tus links</a> para poder compartirlo.
            </>
          )}
        </p>
        <p className="bv-help">El correo y el WhatsApp solo los ve la otra persona, por correo. Nunca salen en público.</p>
        {fieldError ? <span className="bv-field-error">{fieldError}</span> : null}
      </fieldset>

      <fieldset className="bv-fieldset">
        <legend>Avisos por correo</legend>
        <label className="bv-check">
          <input type="checkbox" checked={notifyInvites} onChange={(e) => touch(setNotifyInvites)(e.target.checked)} />
          <span>Cuando me invitan a un equipo</span>
        </label>
      </fieldset>

      {state.error ? (
        <p className="bv-error" role="alert">
          {state.error}
        </p>
      ) : null}
      {showSaved ? (
        <p className="pf-ok" role="status">
          Listo, guardamos tus contactos y avisos.
        </p>
      ) : null}

      <button type="submit" className="hm-btn hm-btn-mint bv-submit" disabled={pending}>
        {pending ? "Guardando…" : "Guardar contacto y avisos"}
      </button>
    </form>
  )
}

export function DeleteAccountForm() {
  const [state, dispatch, pending] = useActionState<DeleteState, FormData>(deleteAccount, {})
  const [confirm, setConfirm] = useState("")
  const ready = confirm.trim().toUpperCase() === "BORRAR"

  return (
    <form id="borrar" action={dispatch} className="bv-card pf-section pf-danger" aria-labelledby="pf-delete-title">
      <h2 id="pf-delete-title" className="hm-serif pf-h2">
        Borrar mi cuenta
      </h2>
      <p className="bv-lede" style={{ fontSize: 16, margin: 0 }}>
        Se borran tu perfil, tus fotos, tus contactos y tu lugar en los equipos. No se puede deshacer. Los proyectos que
        queden sin nadie del equipo se ocultan.
      </p>
      <div className="bv-field">
        <label htmlFor="pf-confirm">Escribí BORRAR para confirmar</label>
        <input
          id="pf-confirm"
          name="confirm"
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
      </div>
      {state.error ? (
        <p className="bv-error" role="alert">
          {state.error}
        </p>
      ) : null}
      <button type="submit" className="pf-danger-btn" disabled={!ready || pending}>
        {pending ? "Borrando…" : "Borrar mi cuenta para siempre"}
      </button>
    </form>
  )
}
