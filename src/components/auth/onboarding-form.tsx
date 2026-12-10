"use client"

import { startTransition, useActionState, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import { completeOnboarding, type OnboardingState } from "@/app/actions/profile"
import { AVATAR_BUCKET } from "@/lib/builders/avatar"
import {
  DEPARTAMENTOS,
  PROFILE_LIMITS,
  toHandle,
  validateProfile,
  type ProfileErrors,
} from "@/lib/builders/validate"
import { ImageReadError, resizeImage } from "@/lib/images/resize"
import { createClient } from "@/lib/supabase/client"
import { TOPICS, TOPIC_LABEL, type Topic } from "@/lib/topics"

export type OnboardingInitial = {
  displayName: string
  handle: string
  headline: string
  location: string
  topics: Topic[]
  /** Foto que la cuenta ya tiene (ruta del bucket o de public/); vacío si no hay. */
  avatarPath: string
  avatarUrl: string
}

const PHOTO_READ_ERROR = "No pudimos leer esa foto, probá con otra JPG o PNG."
const PHOTO_UPLOAD_ERROR = "No pudimos subir tu foto. Revisá tu conexión y probá de nuevo."
const MAX_PHOTO_BYTES = 2 * 1024 * 1024

export function OnboardingForm({ next, userId, initial }: { next: string; userId: string; initial: OnboardingInitial }) {
  const [state, dispatch, pending] = useActionState<OnboardingState, FormData>(completeOnboarding, {})
  const [name, setName] = useState(initial.displayName)
  const [handle, setHandle] = useState(initial.handle)
  const [handleEdited, setHandleEdited] = useState(false)
  const [headline, setHeadline] = useState(initial.headline)
  const [location, setLocation] = useState(initial.location)
  const [topics, setTopics] = useState<Topic[]>(initial.topics.slice(0, PROFILE_LIMITS.topicsMax))
  const [shareEmail, setShareEmail] = useState(true)
  const [shareWhatsapp, setShareWhatsapp] = useState(false)
  const [shareLinkedin, setShareLinkedin] = useState(false)
  const [whatsapp, setWhatsapp] = useState("")
  const [linkedin, setLinkedin] = useState("")

  const [photo, setPhoto] = useState<Blob | null>(null)
  const [photoUrl, setPhotoUrl] = useState(initial.avatarUrl)
  const [photoErr, setPhotoErr] = useState("")
  const [uploadedPath, setUploadedPath] = useState("")
  const [uploading, setUploading] = useState(false)
  const [errors, setErrors] = useState<ProfileErrors>({})
  const [formError, setFormError] = useState("")
  const objectUrl = useRef("")
  const lastState = useRef(state)

  useEffect(
    () => () => {
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    },
    [],
  )

  // El resultado del servidor reemplaza lo mostrado.
  useEffect(() => {
    if (state === lastState.current) return
    lastState.current = state
    setErrors(state.fieldErrors ?? {})
    setFormError(state.error ?? "")
  }, [state])

  const hasPhoto = Boolean(photo || initial.avatarPath)

  function onName(value: string) {
    setName(value)
    if (!handleEdited) setHandle(toHandle(value))
  }

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      const blob = await resizeImage(file, 800, 0.86)
      if (blob.size > MAX_PHOTO_BYTES) {
        setPhotoErr(PHOTO_READ_ERROR)
        return
      }
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = URL.createObjectURL(blob)
      setPhoto(blob)
      setPhotoUrl(objectUrl.current)
      setUploadedPath("")
      setPhotoErr("")
      setErrors((prev) => ({ ...prev, avatar_path: undefined }))
    } catch (error) {
      if (!(error instanceof ImageReadError)) console.error("[bienvenida] foto", error)
      setPhotoErr(PHOTO_READ_ERROR)
    }
  }

  function toggleTopic(topic: Topic) {
    setTopics((cur) => {
      if (cur.includes(topic)) return cur.filter((t) => t !== topic)
      return cur.length >= PROFILE_LIMITS.topicsMax ? cur : [...cur, topic]
    })
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (uploading || pending) return
    setFormError("")
    const check = validateProfile(
      {
        display_name: name,
        handle,
        headline,
        location,
        topics,
        avatar_path: hasPhoto ? "pendiente" : "",
        contacts: {
          whatsapp,
          linkedin_url: linkedin,
          share_email: shareEmail,
          share_whatsapp: shareWhatsapp,
          share_linkedin: shareLinkedin,
        },
      },
      { requireHandle: true, requirePhoto: true },
    )
    if (!check.ok) {
      setErrors(check.errors)
      return
    }
    setErrors({})

    let path = uploadedPath || (photo ? "" : initial.avatarPath)
    if (!path && photo) {
      setUploading(true)
      try {
        const target = `${userId}/${crypto.randomUUID()}.jpg`
        const { error } = await createClient().storage.from(AVATAR_BUCKET).upload(target, photo, {
          contentType: "image/jpeg",
          upsert: false,
        })
        if (error) {
          setFormError(PHOTO_UPLOAD_ERROR)
          return
        }
        path = target
        setUploadedPath(target)
      } catch {
        setFormError(PHOTO_UPLOAD_ERROR)
        return
      } finally {
        setUploading(false)
      }
    }

    const fd = new FormData()
    fd.set("next", next)
    fd.set("display_name", check.value.display_name)
    fd.set("handle", check.value.handle)
    fd.set("headline", check.value.headline)
    fd.set("location", check.value.location)
    check.value.topics.forEach((t) => fd.append("topic", t))
    fd.set("avatar_path", path)
    fd.set("whatsapp", check.value.contacts.whatsapp)
    fd.set("linkedin_url", check.value.contacts.linkedin_url)
    if (shareEmail) fd.set("share_email", "on")
    if (shareWhatsapp) fd.set("share_whatsapp", "on")
    if (shareLinkedin) fd.set("share_linkedin", "on")
    startTransition(() => dispatch(fd))
  }

  const busy = uploading || pending
  const photoError = photoErr || errors.avatar_path
  const cleanHandle = handle.trim().toLowerCase()
  const first = (name.trim().split(/\s+/)[0] ?? "").slice(0, 40)

  return (
    <div className="bv-grid">
      <form className="bv-card" onSubmit={onSubmit} noValidate>
        <div className="bv-photo" data-bad={photoError ? "" : undefined}>
          <label htmlFor="bv-photo" className="bv-photo-circle" data-empty={!photoUrl || undefined}>
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) o foto pública
              <img src={photoUrl} alt="Vista previa de tu foto" />
            ) : (
              <svg width="38" height="38" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4m0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5" />
              </svg>
            )}
          </label>
          <input id="bv-photo" className="hm-sr" type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} aria-describedby="bv-photo-help" />
          <div>
            <label htmlFor="bv-photo" className="bv-photo-title">
              {photoUrl ? "Cambiar foto" : "Subir foto"} <span className="bv-req">(obligatoria)</span>
            </label>
            <p id="bv-photo-help" className="bv-help">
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
          <label htmlFor="bv-name">Nombre</label>
          <input
            id="bv-name"
            type="text"
            autoComplete="name"
            value={name}
            maxLength={PROFILE_LIMITS.nameMax}
            onChange={(e) => onName(e.target.value)}
            aria-invalid={errors.display_name ? true : undefined}
          />
          {errors.display_name ? <span className="bv-field-error">{errors.display_name}</span> : null}
        </div>

        <div className="bv-field" data-bad={errors.handle ? "" : undefined}>
          <label htmlFor="bv-handle">Usuario</label>
          <input
            id="bv-handle"
            type="text"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            value={handle}
            maxLength={PROFILE_LIMITS.handleMax}
            onChange={(e) => {
              setHandleEdited(true)
              setHandle(e.target.value)
            }}
            aria-describedby="bv-handle-help"
            aria-invalid={errors.handle ? true : undefined}
          />
          <span id="bv-handle-help" className="bv-help">
            aibuildersgt.com/builders/{cleanHandle || "tu-usuario"}
          </span>
          {errors.handle ? (
            <span className="bv-field-error">
              {errors.handle}
              {state.suggestedHandle ? (
                <>
                  {" "}
                  <button
                    type="button"
                    className="bv-link"
                    onClick={() => {
                      setHandleEdited(true)
                      setHandle(state.suggestedHandle ?? "")
                      setErrors((prev) => ({ ...prev, handle: undefined }))
                    }}
                  >
                    Usar {state.suggestedHandle}
                  </button>
                </>
              ) : null}
            </span>
          ) : null}
        </div>

        <div className="bv-field" data-bad={errors.headline ? "" : undefined}>
          <label htmlFor="bv-headline" className="bv-label-row">
            <span>¿Qué estás construyendo o en qué trabajás?</span>
            <span className="bv-count">
              {headline.length} / {PROFILE_LIMITS.headlineMax}
            </span>
          </label>
          <input
            id="bv-headline"
            type="text"
            value={headline}
            maxLength={PROFILE_LIMITS.headlineMax}
            placeholder="Agentes de WhatsApp para cooperativas"
            onChange={(e) => setHeadline(e.target.value)}
            aria-invalid={errors.headline ? true : undefined}
          />
          {errors.headline ? <span className="bv-field-error">{errors.headline}</span> : null}
        </div>

        <div className="bv-field" data-bad={errors.location ? "" : undefined}>
          <label htmlFor="bv-location">Departamento</label>
          <select id="bv-location" value={location} onChange={(e) => setLocation(e.target.value)}>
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

        <fieldset className="bv-fieldset bv-contact" data-bad={errors.contacts ? "" : undefined}>
          <legend>Cuando ofrecés o recibís una mano, ¿qué contacto compartimos?</legend>
          <label className="bv-check">
            <input type="checkbox" checked={shareEmail} onChange={(e) => setShareEmail(e.target.checked)} />
            <span>Correo</span>
          </label>
          <label className="bv-check">
            <input type="checkbox" checked={shareWhatsapp} onChange={(e) => setShareWhatsapp(e.target.checked)} />
            <span>WhatsApp</span>
          </label>
          {shareWhatsapp ? (
            <input
              className="bv-sub"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              aria-label="Tu número de WhatsApp"
              placeholder="+502 5555 5555"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
            />
          ) : null}
          <label className="bv-check">
            <input type="checkbox" checked={shareLinkedin} onChange={(e) => setShareLinkedin(e.target.checked)} />
            <span>LinkedIn</span>
          </label>
          {shareLinkedin ? (
            <input
              className="bv-sub"
              type="url"
              inputMode="url"
              aria-label="El link de tu LinkedIn"
              placeholder="https://linkedin.com/in/tu-usuario"
              value={linkedin}
              onChange={(e) => setLinkedin(e.target.value)}
            />
          ) : null}
          <p className="bv-help">Solo lo ve la otra persona, por correo. Nunca sale en público.</p>
          {errors.contacts ? <span className="bv-field-error">{errors.contacts}</span> : null}
        </fieldset>

        {formError ? (
          <p className="bv-error" role="alert">
            {formError}
          </p>
        ) : null}

        <button type="submit" className="hm-btn hm-btn-mint bv-submit" disabled={busy}>
          {busy ? "Guardando…" : "Crear mi perfil"}
        </button>
      </form>

      <aside className="bv-preview" aria-label="Vista previa">
        <p className="bv-preview-label">Así aparecés en la constelación</p>
        <div className="bv-star">
          <div className="bv-star-photo" data-empty={!photoUrl || undefined}>
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) o foto pública
              <img src={photoUrl} alt="" />
            ) : (
              <svg width="56" height="56" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4m0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5" />
              </svg>
            )}
          </div>
          <h2 className="hm-serif bv-star-name">{name.trim() || "Tu nombre"}</h2>
          <p className="bv-star-line">{headline.trim() || "Lo que estás construyendo, en una línea"}</p>
          {location ? <p className="bv-star-loc">{location}</p> : null}
          {topics.length > 0 ? (
            <ul className="bv-tags">
              {topics.map((t) => (
                <li key={t}>{TOPIC_LABEL[t]}</li>
              ))}
            </ul>
          ) : null}
        </div>
        {first ? <p className="bv-help">Hola, {first}. Falta poco.</p> : null}
      </aside>
    </div>
  )
}
