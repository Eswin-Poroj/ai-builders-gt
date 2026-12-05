"use client"

import { startTransition, useActionState, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import { proposeTalk, type ProposeTalkState } from "@/app/actions/talks"
import {
  checkStep,
  FORMATS,
  LEVELS,
  PROPOSAL_LIMITS,
  type ProposalField,
  type ProposalInput,
} from "@/lib/charlas/proposal"

export type TuesdayOption = { dateKey: string; day: string; month: string }

const STEP_LABELS = ["La charla", "Sobre vos", "Fecha"]
const TAKEAWAY_PH = [
  "Montar un agente con herramientas en una tarde",
  "Cuándo sí y cuándo no usar RAG",
  "Cómo medir si el bot está respondiendo bien",
]

/** Reduce la foto en el navegador a 800 px de lado como máximo, en JPEG. */
async function shrinkPhoto(file: File): Promise<File> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.86))
    if (!blob) return file
    return new File([blob], "foto.jpg", { type: "image/jpeg" })
  } catch {
    return file
  }
}

export function ProposeTalkForm({ tuesdays }: { tuesdays: TuesdayOption[] }) {
  const [state, dispatch, pending] = useActionState<ProposeTalkState, FormData>(proposeTalk, { status: "idle" })
  const [step, setStep] = useState(0)
  const [tried, setTried] = useState(false)
  const [title, setTitle] = useState("")
  const [takeaways, setTakeaways] = useState(["", "", ""])
  const [level, setLevel] = useState("")
  const [format, setFormat] = useState("")
  const [photo, setPhoto] = useState<File | null>(null)
  const [photoUrl, setPhotoUrl] = useState("")
  const [photoErr, setPhotoErr] = useState("")
  const [name, setName] = useState("")
  const [role, setRole] = useState("")
  const [bio, setBio] = useState("")
  const [link, setLink] = useState("")
  const [prev, setPrev] = useState("")
  const [dates, setDates] = useState<string[]>([])
  const [contact, setContact] = useState("")
  const [consent, setConsent] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl)
  }, [photoUrl])

  useEffect(() => {
    if (state.status === "success") headingRef.current?.focus()
  }, [state])

  const input: ProposalInput = {
    title,
    takeaways,
    level,
    format,
    name,
    role,
    bio,
    link,
    prev,
    dates,
    contact,
    consent,
    photo: photo ? { type: photo.type, size: photo.size } : null,
  }
  const localError = tried ? (photoErr && step === 1 ? { field: "photo" as ProposalField, message: photoErr } : checkStep(step, input)) : null
  const serverError = state.status === "error" ? state : null
  const error = localError ?? (serverError && !tried ? serverError : null)
  const bad = (f: ProposalField) => error?.field === f || undefined

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    if (!(PROPOSAL_LIMITS.photoTypes as readonly string[]).includes(file.type)) {
      setPhotoErr("La foto tiene que ser JPG, PNG o WebP.")
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setPhotoErr("La foto pesa más de 10 MB. Probá con una más liviana.")
      return
    }
    const small = await shrinkPhoto(file)
    setPhotoErr("")
    setPhoto(small)
    setPhotoUrl(URL.createObjectURL(small))
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if ((step === 1 && photoErr) || checkStep(step, input)) {
      setTried(true)
      return
    }
    setTried(false)
    if (step < 2) {
      setStep(step + 1)
      return
    }
    const fd = new FormData()
    fd.set("title", title)
    takeaways.forEach((t) => fd.append("takeaway", t))
    fd.set("level", level)
    fd.set("format", format)
    if (photo) fd.set("photo", photo)
    fd.set("name", name)
    fd.set("role", role)
    fd.set("bio", bio)
    fd.set("link", link)
    fd.set("prev", prev)
    dates.forEach((d) => fd.append("date", d))
    fd.set("contact", contact)
    if (consent) fd.set("consent", "on")
    startTransition(() => dispatch(fd))
  }

  if (state.status === "success") {
    const picked = tuesdays.filter((t) => dates.includes(t.dateKey)).map((t) => `${t.day} ${t.month}`)
    return (
      <div className="pc-done">
        <span className="pc-done-mark" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <h2 ref={headingRef} tabIndex={-1} className="hm-serif pc-done-title">
          Gracias, {name.trim().split(/\s+/)[0] || "builder"}.
        </h2>
        <p>
          Recibimos «{title.trim()}». Te escribimos a {contact.trim()} para confirmar el martes.
        </p>
        <div className="pc-done-dates">
          <span>Martes que marcaste</span>
          <strong>{picked.join(", ")}</strong>
        </div>
      </div>
    )
  }

  return (
    <>
      <ol className="pc-steps" aria-label="Pasos">
        {STEP_LABELS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              aria-current={i === step ? "step" : undefined}
              disabled={i > step}
              data-done={i < step || undefined}
              onClick={() => {
                if (i < step) {
                  setStep(i)
                  setTried(false)
                }
              }}
            >
              <span>{i + 1}</span>
              {label}
            </button>
          </li>
        ))}
      </ol>

      <form className="pc-form" onSubmit={onSubmit} noValidate>
        {step === 0 && (
          <div className="pc-fields">
            <div className="pc-field" data-bad={bad("title")}>
              <label htmlFor="pc-title">Título de la charla</label>
              <input
                id="pc-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={PROPOSAL_LIMITS.titleMax}
                placeholder="Cómo pusimos un agente a atender clientes por WhatsApp"
              />
            </div>
            <fieldset className="pc-fieldset" data-bad={bad("takeaways")}>
              <legend>¿Qué se lleva la gente?</legend>
              <p className="pc-help">De una a tres cosas concretas que alguien va a poder hacer o entender al salir.</p>
              {takeaways.map((t, i) => (
                <div className="pc-take" key={i}>
                  <span aria-hidden="true">{i + 1}</span>
                  <input
                    aria-label={`Aprendizaje ${i + 1}`}
                    type="text"
                    value={t}
                    maxLength={PROPOSAL_LIMITS.takeawayMax}
                    placeholder={TAKEAWAY_PH[i]}
                    onChange={(e) => {
                      const next = takeaways.slice()
                      next[i] = e.target.value
                      setTakeaways(next)
                    }}
                  />
                </div>
              ))}
            </fieldset>
            <fieldset className="pc-fieldset" data-bad={bad("level")}>
              <legend>¿Para quién es?</legend>
              <div className="pc-pills">
                {LEVELS.map((l) => (
                  <button key={l.value} type="button" className="pc-pill" aria-pressed={level === l.value} onClick={() => setLevel(l.value)}>
                    {l.label}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset className="pc-fieldset" data-bad={bad("format")}>
              <legend>Formato</legend>
              <div className="pc-formats">
                {FORMATS.map((f) => (
                  <button key={f.value} type="button" className="pc-format" aria-pressed={format === f.value} onClick={() => setFormat(f.value)}>
                    <strong>{f.label}</strong>
                    <span>{f.hint}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {step === 1 && (
          <div className="pc-fields">
            <div className="pc-photo" data-bad={bad("photo")}>
              <label htmlFor="pc-photo" className="pc-photo-circle" data-empty={!photoUrl || undefined}>
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:)
                  <img src={photoUrl} alt="Vista previa de tu foto" />
                ) : (
                  <svg width="34" height="34" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="currentColor" d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4m0 2c-3.3 0-8 1.7-8 5v1h16v-1c0-3.3-4.7-5-8-5" />
                  </svg>
                )}
              </label>
              <input id="pc-photo" className="hm-sr" type="file" accept="image/jpeg,image/png,image/webp" onChange={onPhoto} />
              <div>
                <label htmlFor="pc-photo" className="pc-photo-title">
                  {photoUrl ? "Cambiar foto" : "Subí una foto tuya"}
                </label>
                <p className="pc-help">De frente y con buena luz. La usamos en la portada del evento y en la home. JPG, PNG o WebP.</p>
              </div>
            </div>
            <div className="pc-row">
              <div className="pc-field" data-bad={bad("name")}>
                <label htmlFor="pc-name">Tu nombre</label>
                <input id="pc-name" type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={PROPOSAL_LIMITS.nameMax} />
              </div>
              <div className="pc-field" data-bad={bad("role")}>
                <label htmlFor="pc-role">
                  Rol u organización <span className="pc-opt">(opcional)</span>
                </label>
                <input id="pc-role" type="text" value={role} onChange={(e) => setRole(e.target.value)} maxLength={PROPOSAL_LIMITS.roleMax} placeholder="Backend en una fintech" />
              </div>
            </div>
            <div className="pc-field" data-bad={bad("bio")}>
              <label htmlFor="pc-bio" className="pc-label-row">
                <span>Contanos de vos</span>
                <span className="pc-count">
                  {bio.length} / {PROPOSAL_LIMITS.bioMax}
                </span>
              </label>
              <textarea
                id="pc-bio"
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={PROPOSAL_LIMITS.bioMax}
                placeholder="Qué construís, con qué y desde dónde. Esto sale en el anuncio de la charla."
              />
            </div>
            <div className="pc-row">
              <div className="pc-field" data-bad={bad("link")}>
                <label htmlFor="pc-link">
                  LinkedIn o GitHub <span className="pc-opt">(opcional)</span>
                </label>
                <input id="pc-link" type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" inputMode="url" />
              </div>
              <div className="pc-field" data-bad={bad("prev")}>
                <label htmlFor="pc-prev">
                  Una charla tuya, si hay <span className="pc-opt">(opcional)</span>
                </label>
                <input id="pc-prev" type="url" value={prev} onChange={(e) => setPrev(e.target.value)} placeholder="https://youtube.com/…" inputMode="url" />
              </div>
            </div>
            <p className="pc-note">No hace falta haber dado charlas antes. Si es tu primera, te ayudamos a armarla.</p>
          </div>
        )}

        {step === 2 && (
          <div className="pc-fields">
            <fieldset className="pc-fieldset" data-bad={bad("dates")}>
              <legend>¿Qué martes te quedan bien?</legend>
              <p className="pc-help">Marcá todos los que puedas. Siempre a las 6:00 pm. Solo aparecen los que siguen libres.</p>
              <div className="pc-dates">
                {tuesdays.map((t) => {
                  const on = dates.includes(t.dateKey)
                  return (
                    <button
                      key={t.dateKey}
                      type="button"
                      className="pc-date"
                      aria-pressed={on}
                      onClick={() => setDates(on ? dates.filter((d) => d !== t.dateKey) : [...dates, t.dateKey])}
                    >
                      <span className="hm-serif">{t.day}</span>
                      <span>{t.month}</span>
                    </button>
                  )
                })}
              </div>
            </fieldset>
            <div className="pc-field" data-bad={bad("contact")}>
              <label htmlFor="pc-contact">Correo o WhatsApp</label>
              <input id="pc-contact" type="text" value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email" placeholder="tu@correo.com o +502 5555 5555" />
              <span className="pc-help">Privado. Solo lo usamos para coordinar la fecha.</span>
            </div>
            <label className="pc-check" data-bad={bad("consent")}>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              <span>Estoy de acuerdo con que la charla se grabe y se publique en YouTube.</span>
            </label>
          </div>
        )}

        {error && (
          <p className="pc-error" role="alert">
            {error.message}
          </p>
        )}

        <div className="pc-actions">
          {step > 0 && (
            <button
              type="button"
              className="hm-btn hm-btn-ghost"
              onClick={() => {
                setStep(step - 1)
                setTried(false)
              }}
            >
              Atrás
            </button>
          )}
          <span />
          <button type="submit" className="hm-btn hm-btn-mint" disabled={pending}>
            {step < 2 ? "Seguir" : pending ? "Mandando…" : "Proponer charla"}
          </button>
        </div>
      </form>
    </>
  )
}
