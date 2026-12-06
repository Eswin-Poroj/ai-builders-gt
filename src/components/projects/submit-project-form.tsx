"use client"

import Link from "next/link"
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { submitProject, type SubmitProjectState } from "@/app/actions/projects"
import { projectsCopy } from "@/content/projects"
import { CATEGORY_LABEL, PROJECTS_PATH, STAGE_LABEL } from "@/lib/projects/constants"
import { CATEGORIES, LIMITS, STAGES, parseSubmission } from "@/lib/projects/validate"

const initialState: SubmitProjectState = { status: "idle" }
const copy = projectsCopy.form

type FieldProps = {
  id: string
  label: string
  hint?: string
  invalid: boolean
  children: (describedBy: string | undefined) => ReactNode
}

function Field({ id, label, hint, invalid, children }: FieldProps) {
  const hintId = hint ? `${id}-hint` : undefined
  return (
    <div className="pf-field" data-invalid={invalid || undefined}>
      <label htmlFor={id}>{label}</label>
      {children(hintId)}
      {hint ? (
        <span className="pf-hint" id={hintId}>
          {hint}
        </span>
      ) : null}
    </div>
  )
}

export function SubmitProjectForm() {
  const [state, dispatch, pending] = useActionState(submitProject, initialState)
  const [clientError, setClientError] = useState<{ message: string; field?: string } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [members, setMembers] = useState<number[]>([0])
  const nextId = useRef(1)
  const errorRef = useRef<HTMLParagraphElement>(null)
  const successRef = useRef<HTMLDivElement>(null)

  const error = clientError ?? (state.status === "error" ? state : null)
  const errorField = error?.field
  const invalid = (name: string) =>
    errorField === name || (name === "repo_url" && errorField === "links")

  useEffect(() => {
    if (error) errorRef.current?.focus()
    if (state.status === "success") successRef.current?.focus()
    // `attempt` cambia en cada envío para volver a enfocar un error repetido.
  }, [error, state.status, attempt])

  // Sin `action={...}` a propósito: React 19 vacía el formulario al terminar
  // una form action, y aquí un error no debe borrar lo que la persona escribió.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const parsed = parseSubmission(formData)
    setAttempt((value) => value + 1)
    if (!parsed.ok) {
      setClientError({ message: parsed.message, field: parsed.field })
      return
    }
    setClientError(null)
    startTransition(() => dispatch(formData))
  }

  if (state.status === "success") {
    return (
      <div className="pf-success" role="status" tabIndex={-1} ref={successRef}>
        <p className="section-eyebrow">{copy.successEyebrow}</p>
        <h2 className="pf-success-title">{copy.successHeading}</h2>
        <p className="lede">{copy.successBody}</p>
        <Link className="chip" href={PROJECTS_PATH}>
          {copy.successBack}
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="pf" noValidate>
      {error ? (
        <p className="pf-error" role="alert" tabIndex={-1} ref={errorRef}>
          {error.message}
        </p>
      ) : null}

      <fieldset className="pf-group" disabled={pending}>
        <legend>{copy.projectLegend}</legend>

        <Field id="title" label="Nombre del proyecto" invalid={invalid("title")}>
          {(describedBy) => (
            <input
              id="title"
              name="title"
              type="text"
              required
              maxLength={LIMITS.title}
              aria-invalid={invalid("title") || undefined}
              aria-describedby={describedBy}
            />
          )}
        </Field>

        <Field
          id="one_liner"
          label="En una línea, qué hace"
          hint="Máximo 120 caracteres. Es lo que se ve en la tarjeta."
          invalid={invalid("one_liner")}
        >
          {(describedBy) => (
            <input
              id="one_liner"
              name="one_liner"
              type="text"
              required
              maxLength={LIMITS.oneLiner}
              placeholder="Detecta roya en hojas de café con una foto del celular"
              aria-invalid={invalid("one_liner") || undefined}
              aria-describedby={describedBy}
            />
          )}
        </Field>

        <Field
          id="problem"
          label="Qué problema resuelve y para quién"
          hint="De 20 a 800 caracteres."
          invalid={invalid("problem")}
        >
          {(describedBy) => (
            <textarea
              id="problem"
              name="problem"
              required
              minLength={LIMITS.problemMin}
              maxLength={LIMITS.problem}
              rows={5}
              aria-invalid={invalid("problem") || undefined}
              aria-describedby={describedBy}
            />
          )}
        </Field>

        <div className="pf-field" data-invalid={invalid("stage") || undefined}>
          <span className="pf-label" id="stage-label">
            Etapa
          </span>
          <div className="pf-options" role="radiogroup" aria-labelledby="stage-label">
            {STAGES.map((stage) => (
              <span key={stage}>
                <input
                  type="radio"
                  id={`stage-${stage}`}
                  name="stage"
                  value={stage}
                  defaultChecked={stage === "prototipo"}
                />
                <label htmlFor={`stage-${stage}`}>{STAGE_LABEL[stage]}</label>
              </span>
            ))}
          </div>
        </div>

        <div className="pf-field" data-invalid={invalid("categories") || undefined}>
          <span className="pf-label" id="categories-label">
            Categoría
          </span>
          <div className="pf-options" role="group" aria-labelledby="categories-label">
            {CATEGORIES.map((category) => (
              <span key={category}>
                <input
                  type="checkbox"
                  id={`category-${category}`}
                  name="categories"
                  value={category}
                />
                <label htmlFor={`category-${category}`}>{CATEGORY_LABEL[category]}</label>
              </span>
            ))}
          </div>
        </div>

        <div className="pf-pair">
          <Field
            id="models"
            label="Modelos de IA"
            hint="Separados por coma. Es lo que más pregunta la comunidad."
            invalid={invalid("models")}
          >
            {(describedBy) => (
              <input
                id="models"
                name="models"
                type="text"
                placeholder="Claude, Whisper, Llama 3…"
                aria-invalid={invalid("models") || undefined}
                aria-describedby={describedBy}
              />
            )}
          </Field>
          <Field id="stack" label="Stack" invalid={invalid("stack")}>
            {(describedBy) => (
              <input
                id="stack"
                name="stack"
                type="text"
                placeholder="Python, Arduino, Next.js…"
                aria-invalid={invalid("stack") || undefined}
                aria-describedby={describedBy}
              />
            )}
          </Field>
        </div>

        <p className="pf-hint" id="links-hint">
          Al menos un link: repo, demo, video o nota de prensa.
        </p>
        <div className="pf-pair">
          {(
            [
              ["repo_url", "Repo", "https://github.com/…"],
              ["demo_url", "Demo o sitio", "https://"],
              ["video_url", "Video en YouTube", "https://youtube.com/…"],
              ["press_url", "Nota de prensa", "https://"],
            ] as const
          ).map(([name, label, placeholder]) => (
            <Field key={name} id={name} label={label} invalid={invalid(name)}>
              {() => (
                <input
                  id={name}
                  name={name}
                  type="url"
                  inputMode="url"
                  placeholder={placeholder}
                  maxLength={LIMITS.url}
                  aria-invalid={invalid(name) || undefined}
                  aria-describedby="links-hint"
                />
              )}
            </Field>
          ))}
        </div>
      </fieldset>

      <fieldset className="pf-group" disabled={pending}>
        <legend>{copy.teamLegend}</legend>
        {members.map((memberId, index) => (
          <div className="pf-member" key={memberId}>
            <div className="pf-member-head">
              <span>
                Persona {index + 1}
                {index === 0 ? " · vos" : ""}
              </span>
              {members.length > 1 ? (
                <button
                  type="button"
                  className="pf-text-btn"
                  onClick={() => setMembers((current) => current.filter((id) => id !== memberId))}
                >
                  {copy.removeMember}
                </button>
              ) : null}
            </div>
            <div className="pf-pair">
              <Field id={`member_name-${memberId}`} label="Nombre" invalid={invalid(`member_name-${index}`)}>
                {() => (
                  <input
                    id={`member_name-${memberId}`}
                    name="member_name"
                    type="text"
                    required={index === 0}
                    maxLength={LIMITS.name}
                    autoComplete={index === 0 ? "name" : "off"}
                    placeholder="Como querés que aparezca"
                    aria-invalid={invalid(`member_name-${index}`) || undefined}
                  />
                )}
              </Field>
              <Field id={`member_role-${memberId}`} label="Qué hizo (opcional)" invalid={invalid(`member_role-${index}`)}>
                {() => (
                  <input
                    id={`member_role-${memberId}`}
                    name="member_role"
                    type="text"
                    maxLength={LIMITS.role}
                    placeholder="Hardware, backend, datos…"
                  />
                )}
              </Field>
            </div>
            <div className="pf-pair">
              <Field
                id={`member_headline-${memberId}`}
                label="Rol u organización"
                invalid={invalid(`member_headline-${index}`)}
              >
                {() => (
                  <input
                    id={`member_headline-${memberId}`}
                    name="member_headline"
                    type="text"
                    maxLength={LIMITS.headline}
                    placeholder="Estudiante, Arduino Guatemala…"
                  />
                )}
              </Field>
              <Field id={`member_link-${memberId}`} label="LinkedIn o GitHub" invalid={invalid(`member_link-${index}`)}>
                {() => (
                  <input
                    id={`member_link-${memberId}`}
                    name="member_link"
                    type="url"
                    inputMode="url"
                    maxLength={LIMITS.url}
                    placeholder="https://"
                    aria-invalid={invalid(`member_link-${index}`) || undefined}
                  />
                )}
              </Field>
            </div>
          </div>
        ))}
        {members.length < LIMITS.teamMax ? (
          <button
            type="button"
            className="chip pf-add"
            onClick={() => {
              const id = nextId.current
              nextId.current += 1
              setMembers((current) => (current.length < LIMITS.teamMax ? [...current, id] : current))
            }}
          >
            {copy.addMember}
          </button>
        ) : null}
      </fieldset>

      <fieldset className="pf-group" disabled={pending}>
        <legend>{copy.contactLegend}</legend>
        <p className="pf-private">{copy.privateNote}</p>
        <Field id="contact" label="Correo o WhatsApp" invalid={invalid("contact")}>
          {() => (
            <input
              id="contact"
              name="contact"
              type="text"
              required
              maxLength={LIMITS.contact}
              autoComplete="email"
              aria-invalid={invalid("contact") || undefined}
            />
          )}
        </Field>
        <input
          className="pf-honeypot"
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
        />
        <label className="pf-consent" data-invalid={invalid("consent") || undefined}>
          <input type="checkbox" name="consent_publish" required />
          <span>{copy.consentPublish}</span>
        </label>
        <label className="pf-consent" data-invalid={invalid("consent") || undefined}>
          <input type="checkbox" name="consent_team" required />
          <span>{copy.consentTeam}</span>
        </label>
      </fieldset>

      <div>
        <button className="band" type="submit" disabled={pending}>
          {pending ? copy.submitting : copy.submit}
        </button>
      </div>
    </form>
  )
}
