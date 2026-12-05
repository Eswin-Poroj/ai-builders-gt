"use client"

import Link from "next/link"
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react"
import { submitProject, type SubmitProjectState } from "@/app/actions/projects"
import { CATEGORY_LABEL, PROJECTS_PATH, STAGE_LABEL } from "@/lib/projects/constants"
import {
  CATEGORIES,
  draftToFormData,
  LIMITS,
  PROJECT_STEPS,
  projectStepError,
  STAGES,
  type ProjectDraft,
} from "@/lib/projects/validate"

const DRAFT_KEY = "aibgt:proyecto:borrador"
const MODEL_SUGGESTIONS = ["Claude", "GPT", "Gemini", "Llama", "Whisper", "Modelo local"]
const LINKS = [
  { key: "repo", field: "repo_url", label: "Repo", ph: "https://github.com/…" },
  { key: "demo", field: "demo_url", label: "Demo", ph: "https://" },
  { key: "video", field: "video_url", label: "Video de YouTube", ph: "https://youtube.com/…" },
  { key: "press", field: "press_url", label: "Nota de prensa", ph: "https://" },
] as const

const EMPTY: ProjectDraft = {
  title: "",
  line: "",
  categories: [],
  stage: "prototipo",
  problem: "",
  models: [],
  stack: "",
  links: { repo: "", demo: "", video: "", press: "" },
  team: [{ name: "", role: "", link: "" }],
  contact: "",
  consentPublish: false,
  consentTeam: false,
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("") || "?"

export function SubmitProjectForm() {
  const [state, dispatch, pending] = useActionState<SubmitProjectState, FormData>(submitProject, { status: "idle" })
  const [d, setD] = useState<ProjectDraft>(EMPTY)
  const [step, setStep] = useState(0)
  const [tried, setTried] = useState(false)
  const [modelDraft, setModelDraft] = useState("")
  const [loaded, setLoaded] = useState(false)
  const doneRef = useRef<HTMLHeadingElement>(null)

  // Borrador en este navegador: se carga una vez y se guarda en cada cambio.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY)
      if (raw) setD({ ...EMPTY, ...(JSON.parse(raw) as Partial<ProjectDraft>) })
    } catch {}
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (!loaded) return
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(d))
    } catch {}
  }, [d, loaded])
  useEffect(() => {
    if (state.status !== "success") return
    try {
      localStorage.removeItem(DRAFT_KEY)
    } catch {}
    doneRef.current?.focus()
  }, [state])

  const set = (patch: Partial<ProjectDraft>) => setD((prev) => ({ ...prev, ...patch }))
  const localError = tried ? projectStepError(step, d) : null
  // El servidor revalida todo; si rechaza algo, el mensaje dice qué corregir.
  const error = localError ?? (state.status === "error" && !tried ? state : null)
  const bad = (f: string) => error?.field === f || undefined

  function addModel(raw: string) {
    const parts = raw.split(",").map((x) => x.trim()).filter(Boolean)
    const next = [...d.models]
    for (const p of parts) if (!next.some((m) => m.toLowerCase() === p.toLowerCase())) next.push(p.slice(0, LIMITS.listItem))
    set({ models: next.slice(0, LIMITS.listItems) })
  }
  function onModelKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault()
      addModel(modelDraft)
      setModelDraft("")
    } else if (e.key === "Backspace" && !modelDraft && d.models.length) {
      set({ models: d.models.slice(0, -1) })
    }
  }
  function setMember(i: number, patch: Partial<ProjectDraft["team"][number]>) {
    set({ team: d.team.map((m, j) => (j === i ? { ...m, ...patch } : m)) })
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    // Un modelo escrito sin Enter también cuenta.
    const draft = modelDraft.trim() ? { ...d, models: [...d.models, modelDraft.trim()] } : d
    if (modelDraft.trim()) {
      setD(draft)
      setModelDraft("")
    }
    if (projectStepError(step, draft)) {
      setTried(true)
      return
    }
    setTried(false)
    if (step < PROJECT_STEPS.length - 1) {
      setStep(step + 1)
      return
    }
    startTransition(() => dispatch(draftToFormData(draft)))
  }

  if (state.status === "success") {
    const first = d.team.find((m) => m.name.trim())?.name.trim().split(/\s+/)[0]
    return (
      <div className="pc-done ep-done">
        <span className="pc-done-mark" aria-hidden="true">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          </svg>
        </span>
        <h2 ref={doneRef} tabIndex={-1} className="hm-serif pc-done-title">
          Listo{first ? `, ${first}` : ""}. Ya lo tenemos.
        </h2>
        <p>Te escribimos a {d.contact.trim()} cuando lo revisemos.</p>
        <ol className="ep-next">
          <li>
            <strong>Lo revisamos</strong>
            <span>Antes de publicarlo, para que todo esté en orden.</span>
          </li>
          <li>
            <strong>Te avisamos</strong>
            <span>Si falta algo, te preguntamos por ahí mismo.</span>
          </li>
          <li>
            <strong>Aparece en Proyectos</strong>
            <span>Con tu nombre y tu perfil de builder.</span>
          </li>
        </ol>
        <Link href={PROJECTS_PATH} className="hm-btn hm-btn-ghost">
          Ver proyectos
        </Link>
      </div>
    )
  }

  const names = d.team.map((m) => m.name.trim()).filter(Boolean)

  return (
    <div className="ep-grid">
      <div className="ep-form-col">
        <ol className="pc-steps" aria-label="Pasos">
          {PROJECT_STEPS.map((label, i) => (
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

        <form className="pc-card pc-form" onSubmit={onSubmit} noValidate>
          {/* Trampa para bots: las personas no ven este campo. */}
          <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hm-sr" aria-hidden="true" />

          {step === 0 && (
            <div className="pc-fields">
              <div className="pc-field" data-bad={bad("title")}>
                <label htmlFor="ep-title">Nombre del proyecto</label>
                <input id="ep-title" type="text" value={d.title} onChange={(e) => set({ title: e.target.value })} maxLength={LIMITS.title} placeholder="Hermes" />
              </div>
              <div className="pc-field" data-bad={bad("one_liner")}>
                <label htmlFor="ep-line" className="pc-label-row">
                  <span>En una línea, qué hace</span>
                  <span className="pc-count">
                    {d.line.length} / {LIMITS.oneLiner}
                  </span>
                </label>
                <input
                  id="ep-line"
                  type="text"
                  value={d.line}
                  onChange={(e) => set({ line: e.target.value })}
                  maxLength={LIMITS.oneLiner}
                  placeholder="Robot humanoide con IA para enseñar robótica en colegios"
                />
                <span className="pc-help">Es lo que se ve en la tarjeta. Sin adornos: qué hace y para quién.</span>
              </div>
              <fieldset className="pc-fieldset" data-bad={bad("categories")}>
                <legend>Categoría</legend>
                <div className="pc-pills">
                  {CATEGORIES.map((c) => {
                    const on = d.categories.includes(c)
                    return (
                      <button
                        key={c}
                        type="button"
                        className="pc-pill"
                        aria-pressed={on}
                        onClick={() => set({ categories: on ? d.categories.filter((x) => x !== c) : [...d.categories, c] })}
                      >
                        {CATEGORY_LABEL[c]}
                      </button>
                    )
                  })}
                </div>
              </fieldset>
              <fieldset className="pc-fieldset" data-bad={bad("stage")}>
                <legend>¿En qué etapa está?</legend>
                <div className="pc-pills">
                  {STAGES.map((s) => (
                    <button key={s} type="button" className="pc-pill" aria-pressed={d.stage === s} onClick={() => set({ stage: s })}>
                      {STAGE_LABEL[s]}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          )}

          {step === 1 && (
            <div className="pc-fields">
              <div className="pc-field" data-bad={bad("problem")}>
                <label htmlFor="ep-problem" className="pc-label-row">
                  <span>Qué problema resuelve y para quién</span>
                  <span className="pc-count">
                    {d.problem.length} / {LIMITS.problem}
                  </span>
                </label>
                <textarea
                  id="ep-problem"
                  rows={6}
                  value={d.problem}
                  onChange={(e) => set({ problem: e.target.value })}
                  maxLength={LIMITS.problem}
                  placeholder="Contalo como se lo contarías a alguien del grupo."
                />
              </div>
              <div className="pc-field" data-bad={bad("models")}>
                <label htmlFor="ep-models">Modelos de IA que usa</label>
                <div className="ep-tokens">
                  {d.models.map((m) => (
                    <button key={m} type="button" className="ep-token" onClick={() => set({ models: d.models.filter((x) => x !== m) })} aria-label={`Quitar ${m}`}>
                      {m} <span aria-hidden="true">×</span>
                    </button>
                  ))}
                  <input
                    id="ep-models"
                    type="text"
                    value={modelDraft}
                    onChange={(e) => setModelDraft(e.target.value)}
                    onKeyDown={onModelKey}
                    onBlur={() => {
                      if (modelDraft.trim()) {
                        addModel(modelDraft)
                        setModelDraft("")
                      }
                    }}
                    placeholder={d.models.length ? "" : "Escribí y presioná Enter"}
                  />
                </div>
                <div className="ep-suggest">
                  {MODEL_SUGGESTIONS.filter((m) => !d.models.includes(m)).map((m) => (
                    <button key={m} type="button" onClick={() => addModel(m)}>
                      + {m}
                    </button>
                  ))}
                </div>
                <span className="pc-help">Es lo que más pregunta la comunidad.</span>
              </div>
              <div className="pc-field" data-bad={bad("stack")}>
                <label htmlFor="ep-stack">
                  Stack <span className="pc-opt">(opcional, separado por comas)</span>
                </label>
                <input id="ep-stack" type="text" value={d.stack} onChange={(e) => set({ stack: e.target.value })} placeholder="Python, Arduino, Next.js" />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="pc-fields">
              <fieldset className="pc-fieldset" data-bad={bad("links")}>
                <legend>Links</legend>
                <p className="pc-help">Al menos uno: repo, demo, video de YouTube o nota de prensa.</p>
                <div className="pc-row">
                  {LINKS.map((l) => (
                    <div key={l.key} className="pc-field" data-bad={bad(l.field)}>
                      <label htmlFor={`ep-${l.key}`}>{l.label}</label>
                      <input
                        id={`ep-${l.key}`}
                        type="url"
                        inputMode="url"
                        value={d.links[l.key]}
                        onChange={(e) => set({ links: { ...d.links, [l.key]: e.target.value } })}
                        placeholder={l.ph}
                      />
                    </div>
                  ))}
                </div>
              </fieldset>
              <fieldset className="pc-fieldset" data-bad={bad("team")}>
                <legend>Quién lo hizo</legend>
                <div className="ep-team">
                  {d.team.map((m, i) => (
                    <div key={i} className="ep-member" data-bad={bad(`team-${i}`)}>
                      <span className="ep-initials" aria-hidden="true">
                        {initials(m.name)}
                      </span>
                      <input aria-label={`Nombre de la persona ${i + 1}`} type="text" value={m.name} onChange={(e) => setMember(i, { name: e.target.value })} placeholder={i === 0 ? "Tu nombre" : "Nombre"} maxLength={LIMITS.name} />
                      <input aria-label={`Qué hizo la persona ${i + 1}`} type="text" value={m.role} onChange={(e) => setMember(i, { role: e.target.value })} placeholder="Qué hizo (opcional)" maxLength={LIMITS.role} />
                      <input aria-label={`LinkedIn o GitHub de la persona ${i + 1}`} type="url" inputMode="url" value={m.link} onChange={(e) => setMember(i, { link: e.target.value })} placeholder="LinkedIn o GitHub" />
                      {d.team.length > 1 && (
                        <button type="button" className="ep-remove" onClick={() => set({ team: d.team.filter((_, j) => j !== i) })} aria-label={`Quitar a la persona ${i + 1}`}>
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {d.team.length < LIMITS.teamMax && (
                  <button type="button" className="hm-btn hm-btn-ghost hm-btn-sm ep-add" onClick={() => set({ team: [...d.team, { name: "", role: "", link: "" }] })}>
                    Agregar a alguien del equipo
                  </button>
                )}
              </fieldset>
            </div>
          )}

          {step === 3 && (
            <div className="pc-fields">
              <p className="pc-note">Esto es privado. Solo lo ven los organizadores y nunca se publica.</p>
              <div className="pc-field" data-bad={bad("contact")}>
                <label htmlFor="ep-contact">Correo o WhatsApp para avisarte</label>
                <input id="ep-contact" type="text" value={d.contact} onChange={(e) => set({ contact: e.target.value })} autoComplete="email" placeholder="tu@correo.com o +502 5555 5555" />
              </div>
              <label className="pc-check" data-bad={bad("consent")}>
                <input type="checkbox" checked={d.consentPublish} onChange={(e) => set({ consentPublish: e.target.checked })} />
                <span>Autorizo que AI Builders GT publique este proyecto.</span>
              </label>
              <label className="pc-check" data-bad={bad("consent")}>
                <input type="checkbox" checked={d.consentTeam} onChange={(e) => set({ consentTeam: e.target.checked })} />
                <span>Las personas que puse en el equipo saben que van a aparecer.</span>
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
              {step < PROJECT_STEPS.length - 1 ? "Seguir" : pending ? "Mandando…" : "Mandar proyecto"}
            </button>
          </div>
        </form>
      </div>

      <aside className="ep-preview" aria-label="Vista previa">
        <p className="ep-preview-label">Así se va a ver en Proyectos</p>
        <div className="ep-card">
          <div className="ep-cover">
            <span className="hm-serif" aria-hidden="true">
              {d.title.trim() || "Tu proyecto"}
            </span>
            <span className="ep-stage">{STAGE_LABEL[d.stage as keyof typeof STAGE_LABEL] ?? ""}</span>
          </div>
          <div className="ep-card-body">
            <p className="hm-serif ep-card-title">{d.title.trim() || "Nombre del proyecto"}</p>
            <p className="ep-card-line">{d.line.trim() || "En una línea, qué hace y para quién."}</p>
            {d.models.length > 0 && (
              <div className="ep-card-models">
                {d.models.map((m) => (
                  <span key={m}>{m}</span>
                ))}
              </div>
            )}
            <div className="ep-card-team">
              <span className="ep-card-faces">
                {(names.length ? names : ["?"]).slice(0, 4).map((n, i) => (
                  <span key={i}>{initials(n)}</span>
                ))}
              </span>
              <span>{names.length ? names.join(", ") : "Quién lo hizo"}</span>
            </div>
          </div>
        </div>
        <p className="pc-help">Tu borrador se guarda en este navegador mientras lo llenás.</p>
      </aside>
    </div>
  )
}
