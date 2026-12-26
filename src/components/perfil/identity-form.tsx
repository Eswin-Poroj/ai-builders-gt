"use client"

import { startTransition, useActionState, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import { saveIdentity, type SectionState } from "@/app/actions/profile"
import { PHOTO_READ_ERROR, PHOTO_UPLOAD_ERROR, prepareAvatar, uploadAvatar } from "@/lib/builders/avatar-upload"
import { DEPARTAMENTOS, PROFILE_LIMITS, validateIdentity } from "@/lib/builders/validate"
import { ImageReadError } from "@/lib/images/resize"
import { SaveBar } from "./section-frame"

export type IdentityInitial = { name: string; handle: string; headline: string; location: string; avatarUrl: string }

/** /perfil/datos: foto, nombre, qué estás construyendo y departamento. */
export function IdentityForm({ userId, initial }: { userId: string; initial: IdentityInitial }) {
  const [state, dispatch, pending] = useActionState<SectionState, FormData>(saveIdentity, {})
  const [name, setName] = useState(initial.name)
  const [headline, setHeadline] = useState(initial.headline)
  const [location, setLocation] = useState(initial.location)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [photoUrl, setPhotoUrl] = useState(initial.avatarUrl)
  const [photoErr, setPhotoErr] = useState("")
  const [uploadedPath, setUploadedPath] = useState("")
  const [uploading, setUploading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState("")
  const objectUrl = useRef("")
  const lastState = useRef(state)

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
    } catch (error) {
      if (!(error instanceof ImageReadError)) console.error("[perfil] foto", error)
      setPhotoErr(PHOTO_READ_ERROR)
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (uploading || pending) return
    setFormError("")
    const check = validateIdentity({ display_name: name, headline, location })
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
    if (path) fd.set("avatar_path", path)
    startTransition(() => dispatch(fd))
  }

  const photoError = photoErr || errors.avatar_path

  return (
    <form className="pc-form" onSubmit={onSubmit} noValidate>
      <div className="bv-photo" data-bad={photoError ? "" : undefined}>
        <label htmlFor="pc-photo" className="bv-photo-circle" data-empty={!photoUrl || undefined}>
          {photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) o foto pública
            <img src={photoUrl} alt="Tu foto" />
          ) : (
            <svg width="38" height="38" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4m0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5" />
            </svg>
          )}
        </label>
        <input id="pc-photo" className="hm-sr" type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} aria-describedby="pc-photo-help" />
        <div>
          <label htmlFor="pc-photo" className="bv-photo-title">
            Cambiar foto
          </label>
          <p id="pc-photo-help" className="bv-help">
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
        <label htmlFor="pc-name">Nombre</label>
        <input
          id="pc-name"
          type="text"
          autoComplete="name"
          value={name}
          maxLength={PROFILE_LIMITS.nameMax}
          onChange={(e) => setName(e.target.value)}
          aria-invalid={errors.display_name ? true : undefined}
        />
        <span className="bv-help">aibuildersgt.com/builders/{initial.handle}</span>
        {errors.display_name ? <span className="bv-field-error">{errors.display_name}</span> : null}
      </div>

      <div className="bv-field" data-bad={errors.headline ? "" : undefined}>
        <label htmlFor="pc-headline" className="bv-label-row">
          <span>Qué estás construyendo</span>
          <span className="bv-count">
            {headline.length} / {PROFILE_LIMITS.headlineMax}
          </span>
        </label>
        <input
          id="pc-headline"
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
        <label htmlFor="pc-location">Departamento</label>
        <select id="pc-location" value={location} onChange={(e) => setLocation(e.target.value)}>
          <option value="">Elegí tu departamento</option>
          {DEPARTAMENTOS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        {errors.location ? <span className="bv-field-error">{errors.location}</span> : null}
      </div>

      <SaveBar label="Guardar" busy={uploading || pending} error={formError} />
    </form>
  )
}
