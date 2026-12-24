"use client"

import Link from "next/link"
import { startTransition, useActionState, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react"
import {
  createProject,
  inviteMember,
  saveNeeds,
  updateProject,
  type InviteState,
  type NeedsState,
  type ProjectFormState,
} from "@/app/actions/my-projects"
import { ProjectCover } from "@/components/projects/project-cover"
import { PHOTO_READ_ERROR, PHOTO_UPLOAD_ERROR, prepareAvatar, uploadCover } from "@/lib/builders/avatar-upload"
import { ImageReadError } from "@/lib/images/resize"
import { STAGE_LABEL, projectEditPath, projectPath } from "@/lib/projects/constants"
import {
  LIMITS,
  parseNeeds,
  parseProject,
  splitList,
  type ProjectErrors,
  type ProjectStage,
} from "@/lib/projects/validate"
import { MEMBER_STATUS, NEED_STATUS, PROJECT_STATUS, type MemberStatus, type NeedStatus } from "@/lib/status"
import { TOPICS, TOPIC_LABEL, type Topic } from "@/lib/topics"
import "@/components/auth/bienvenida.css"
import "@/components/auth/perfil.css"
import "@/components/projects/proyectos.css"
import "@/components/projects/nuevo.css"

export type NeedRow = { id?: string; status?: NeedStatus; title: string; detail: string }

export type ProjectInitial = {
  title: string
  oneLiner: string
  problem: string
  stage: ProjectStage
  topics: Topic[]
  models: string
  stack: string
  repoUrl: string
  demoUrl: string
  videoUrl: string
  pressUrl: string
  coverUrl: string | null
}

const EMPTY: ProjectInitial = {
  title: "",
  oneLiner: "",
  problem: "",
  stage: "prototipo",
  topics: [],
  models: "",
  stack: "",
  repoUrl: "",
  demoUrl: "",
  videoUrl: "",
  pressUrl: "",
  coverUrl: null,
}

/** Las tres etapas que se ofrecen al subir; "negocio" solo aparece si el proyecto ya la tiene. */
const FORM_STAGES: ProjectStage[] = ["idea", "prototipo", "en-uso"]

type Errors = ProjectErrors & { needs?: string; cover_path?: string }

type Props =
  | { mode: "create"; userId: string; authorName: string }
  | { mode: "edit"; userId: string; authorName: string; slug: string; initial: ProjectInitial }

export function ProjectForm(props: Props) {
  const edit = props.mode === "edit"
  const initial = props.mode === "edit" ? props.initial : EMPTY
  const slug = props.mode === "edit" ? props.slug : null

  const [state, dispatch, pending] = useActionState<ProjectFormState, FormData>(
    props.mode === "edit" ? updateProject.bind(null, props.slug) : createProject,
    {},
  )

  const [title, setTitle] = useState(initial.title)
  const [oneLiner, setOneLiner] = useState(initial.oneLiner)
  const [problem, setProblem] = useState(initial.problem)
  const [stage, setStage] = useState<ProjectStage>(initial.stage)
  const [topics, setTopics] = useState<Topic[]>(initial.topics)
  const [models, setModels] = useState(initial.models)
  const [stack, setStack] = useState(initial.stack)
  const [repoUrl, setRepoUrl] = useState(initial.repoUrl)
  const [demoUrl, setDemoUrl] = useState(initial.demoUrl)
  const [videoUrl, setVideoUrl] = useState(initial.videoUrl)
  const [pressUrl, setPressUrl] = useState(initial.pressUrl)
  const [needs, setNeeds] = useState<NeedRow[]>([])
  const [invites, setInvites] = useState<string[]>([])
  const [inviteDraft, setInviteDraft] = useState("")

  const [cover, setCover] = useState<Blob | null>(null)
  const [coverUrl, setCoverUrl] = useState(initial.coverUrl ?? "")
  const [coverErr, setCoverErr] = useState("")
  const [uploadedPath, setUploadedPath] = useState("")
  const [uploading, setUploading] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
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

  async function onCover(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      const blob = await prepareAvatar(file)
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = URL.createObjectURL(blob)
      setCover(blob)
      setCoverUrl(objectUrl.current)
      setUploadedPath("")
      setCoverErr("")
      setErrors((prev) => ({ ...prev, cover_path: undefined }))
    } catch (error) {
      if (!(error instanceof ImageReadError)) console.error("[proyectos] portada", error)
      setCoverErr(PHOTO_READ_ERROR)
    }
  }

  function toggleTopic(topic: Topic) {
    setTopics((cur) => {
      if (cur.includes(topic)) return cur.filter((t) => t !== topic)
      return cur.length >= LIMITS.topicsMax ? cur : [...cur, topic]
    })
  }

  function addInvite() {
    const handle = inviteDraft.trim().replace(/^@/, "").toLowerCase()
    if (!handle) return
    setInviteDraft("")
    setInvites((cur) => (cur.includes(handle) || cur.length >= LIMITS.teamMax - 1 ? cur : [...cur, handle]))
  }

  function buildFormData(coverPath: string) {
    const fd = new FormData()
    fd.set("title", title)
    fd.set("one_liner", oneLiner)
    fd.set("problem", problem)
    fd.set("stage", stage)
    topics.forEach((t) => fd.append("topic", t))
    fd.set("models", models)
    fd.set("stack", stack)
    fd.set("repo_url", repoUrl)
    fd.set("demo_url", demoUrl)
    fd.set("video_url", videoUrl)
    fd.set("press_url", pressUrl)
    fd.set("cover_path", coverPath)
    if (!edit) {
      for (const n of needs) {
        fd.append("need_title", n.title)
        fd.append("need_detail", n.detail)
        fd.append("need_id", "")
        fd.append("need_status", "")
      }
      invites.forEach((h) => fd.append("invite", h))
    }
    return fd
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (uploading || pending) return
    setFormError("")

    const parsed = parseProject(buildFormData(uploadedPath || "pendiente"))
    const needsCheck = edit ? ({ ok: true } as const) : parseNeeds(needs)
    if (!parsed.ok || !needsCheck.ok) {
      setErrors({
        ...(parsed.ok ? {} : parsed.errors),
        ...(needsCheck.ok ? {} : { needs: needsCheck.error }),
      })
      return
    }
    setErrors({})

    let path = uploadedPath
    if (!path && cover) {
      setUploading(true)
      try {
        const target = await uploadCover(props.userId, cover)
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
    startTransition(() => dispatch(buildFormData(path)))
  }

  const busy = uploading || pending
  const stages: ProjectStage[] = FORM_STAGES.includes(stage) ? FORM_STAGES : [...FORM_STAGES, stage]
  const coverError = coverErr || errors.cover_path

  if (state.created) {
    const made = state.created
    const failed = made.invites.filter((i) => !i.ok)
    return (
      <div className="bv-card bv-card-narrow pn-done" role="status">
        <h2 className="hm-serif bv-title pn-done-title">
          {made.title} {made.status === PROJECT_STATUS.pending ? "quedó en revisión" : "ya está publicado"}
        </h2>
        <p className="bv-lede">
          {made.status === PROJECT_STATUS.pending
            ? "Lo revisamos antes de publicarlo y te avisamos por correo. Mientras tanto lo ves y lo editás desde tu perfil, en Tus proyectos."
            : "Ya lo puede ver toda la comunidad."}
        </p>
        {failed.length > 0 ? (
          <ul className="pn-invite-errors">
            {failed.map((f) => (
              <li key={f.handle}>
                <strong>{f.handle}</strong>: {f.error}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="pf-actions">
          <Link href={projectEditPath(made.slug)} className="hm-btn hm-btn-mint">
            Editar el proyecto
          </Link>
          {made.status === PROJECT_STATUS.published ? (
            <Link href={projectPath(made.slug)} className="hm-btn hm-btn-ghost">
              Verlo publicado
            </Link>
          ) : null}
          <Link href="/perfil" className="hm-btn hm-btn-ghost">
            Ir a mi perfil
          </Link>
        </div>
      </div>
    )
  }

  const previewTitle = title.trim() || "Nombre del proyecto"
  const modelTags = splitList(models) ?? []

  return (
    <div className="bv-grid">
      <form className="bv-card" onSubmit={onSubmit} noValidate>
        <div className="bv-field" data-bad={errors.title ? "" : undefined}>
          <label htmlFor="pn-title">Nombre del proyecto</label>
          <input
            id="pn-title"
            type="text"
            value={title}
            maxLength={LIMITS.title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={errors.title ? true : undefined}
          />
          {errors.title ? <span className="bv-field-error">{errors.title}</span> : null}
        </div>

        <div className="bv-field" data-bad={errors.one_liner ? "" : undefined}>
          <label htmlFor="pn-line" className="bv-label-row">
            <span>En una línea, ¿qué hace?</span>
            <span className="bv-count">
              {oneLiner.length} / {LIMITS.oneLiner}
            </span>
          </label>
          <input
            id="pn-line"
            type="text"
            value={oneLiner}
            maxLength={LIMITS.oneLiner}
            placeholder="Detecta roya en hojas de café con una foto"
            onChange={(e) => setOneLiner(e.target.value)}
            aria-invalid={errors.one_liner ? true : undefined}
          />
          {errors.one_liner ? <span className="bv-field-error">{errors.one_liner}</span> : null}
        </div>

        <div className="bv-field pf-field" data-bad={errors.problem ? "" : undefined}>
          <label htmlFor="pn-problem" className="bv-label-row">
            <span>¿Qué problema resuelve y para quién?</span>
            <span className="bv-count">
              {problem.length} / {LIMITS.problem}
            </span>
          </label>
          <textarea
            id="pn-problem"
            value={problem}
            maxLength={LIMITS.problem}
            onChange={(e) => setProblem(e.target.value)}
            aria-invalid={errors.problem ? true : undefined}
          />
          {errors.problem ? <span className="bv-field-error">{errors.problem}</span> : null}
        </div>

        <fieldset className="bv-fieldset" data-bad={errors.stage ? "" : undefined}>
          <legend>Etapa</legend>
          <div className="bv-chips">
            {stages.map((s) => (
              <button key={s} type="button" className="bv-chip" aria-pressed={stage === s} onClick={() => setStage(s)}>
                {STAGE_LABEL[s]}
              </button>
            ))}
          </div>
          {errors.stage ? <span className="bv-field-error">{errors.stage}</span> : null}
        </fieldset>

        <fieldset className="bv-fieldset" data-bad={errors.topics ? "" : undefined}>
          <legend>
            Temas <span className="bv-req">(de {LIMITS.topicsMin} a {LIMITS.topicsMax})</span>
          </legend>
          <div className="bv-chips">
            {TOPICS.map((t) => {
              const on = topics.includes(t)
              const full = !on && topics.length >= LIMITS.topicsMax
              return (
                <button key={t} type="button" className="bv-chip" aria-pressed={on} disabled={full} onClick={() => toggleTopic(t)}>
                  {TOPIC_LABEL[t]}
                </button>
              )
            })}
          </div>
          {errors.topics ? <span className="bv-field-error">{errors.topics}</span> : null}
        </fieldset>

        <div className="pn-row">
          <div className="bv-field" data-bad={errors.models ? "" : undefined}>
            <label htmlFor="pn-models">Modelos que usa</label>
            <input
              id="pn-models"
              type="text"
              value={models}
              placeholder="Claude, Whisper"
              onChange={(e) => setModels(e.target.value)}
              aria-invalid={errors.models ? true : undefined}
            />
            <span className="bv-help">Separados por coma.</span>
            {errors.models ? <span className="bv-field-error">{errors.models}</span> : null}
          </div>
          <div className="bv-field" data-bad={errors.stack ? "" : undefined}>
            <label htmlFor="pn-stack">Con qué está hecho</label>
            <input
              id="pn-stack"
              type="text"
              value={stack}
              placeholder="Python, Next.js"
              onChange={(e) => setStack(e.target.value)}
              aria-invalid={errors.stack ? true : undefined}
            />
            <span className="bv-help">Separado por coma.</span>
            {errors.stack ? <span className="bv-field-error">{errors.stack}</span> : null}
          </div>
        </div>

        <fieldset className="bv-fieldset" data-bad={errors.links ? "" : undefined}>
          <legend>
            Repositorio, demo o video <span className="bv-req">(al menos uno)</span>
          </legend>
          <div className="pn-row">
            <div className="bv-field" data-bad={errors.repo_url ? "" : undefined}>
              <label htmlFor="pn-repo">Repositorio</label>
              <input id="pn-repo" type="url" inputMode="url" value={repoUrl} placeholder="https://github.com/…" onChange={(e) => setRepoUrl(e.target.value)} />
              {errors.repo_url ? <span className="bv-field-error">{errors.repo_url}</span> : null}
            </div>
            <div className="bv-field" data-bad={errors.demo_url ? "" : undefined}>
              <label htmlFor="pn-demo">Demo</label>
              <input id="pn-demo" type="url" inputMode="url" value={demoUrl} placeholder="https://…" onChange={(e) => setDemoUrl(e.target.value)} />
              {errors.demo_url ? <span className="bv-field-error">{errors.demo_url}</span> : null}
            </div>
          </div>
          <div className="pn-row">
            <div className="bv-field" data-bad={errors.video_url ? "" : undefined}>
              <label htmlFor="pn-video">Video de YouTube</label>
              <input id="pn-video" type="url" inputMode="url" value={videoUrl} placeholder="https://youtu.be/…" onChange={(e) => setVideoUrl(e.target.value)} />
              {errors.video_url ? <span className="bv-field-error">{errors.video_url}</span> : null}
            </div>
            <div className="bv-field" data-bad={errors.press_url ? "" : undefined}>
              <label htmlFor="pn-press">Nota de prensa</label>
              <input id="pn-press" type="url" inputMode="url" value={pressUrl} placeholder="https://…" onChange={(e) => setPressUrl(e.target.value)} />
              {errors.press_url ? <span className="bv-field-error">{errors.press_url}</span> : null}
            </div>
          </div>
          {errors.links ? <span className="bv-field-error">{errors.links}</span> : null}
        </fieldset>

        <div className="bv-photo" data-bad={coverError ? "" : undefined}>
          <label htmlFor="pn-cover" className="bv-photo-circle pn-cover-box" data-empty={!coverUrl || undefined}>
            {coverUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) o portada pública
              <img src={coverUrl} alt="Vista previa de la portada" />
            ) : (
              <span aria-hidden="true">+</span>
            )}
          </label>
          <input id="pn-cover" className="hm-sr" type="file" accept="image/jpeg,image/png,image/webp" onChange={onCover} aria-describedby="pn-cover-help" />
          <div>
            <label htmlFor="pn-cover" className="bv-photo-title">
              {coverUrl ? "Cambiar portada" : "Subir portada"} <span className="bv-req">(opcional)</span>
            </label>
            <p id="pn-cover-help" className="bv-help">
              Una captura o foto del proyecto. JPG, PNG o WebP. Sin portada usamos una con el nombre.
            </p>
            {coverError ? (
              <p className="bv-field-error" role="alert">
                {coverError}
              </p>
            ) : null}
          </div>
        </div>

        {!edit ? (
          <>
            <NeedsFields needs={needs} setNeeds={setNeeds} error={errors.needs} />

            <fieldset className="bv-fieldset">
              <legend>Equipo</legend>
              <ul className="pn-team">
                <li className="pn-member">{props.authorName} (vos)</li>
                {invites.map((h) => (
                  <li key={h} className="pn-member pn-member-invited">
                    {h}
                    <button type="button" className="pn-x" aria-label={`Quitar a ${h}`} onClick={() => setInvites((cur) => cur.filter((x) => x !== h))}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
              <div className="pf-book">
                <input
                  type="text"
                  aria-label="Usuario de la persona que querés invitar"
                  placeholder="usuario de alguien de la red"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={inviteDraft}
                  onChange={(e) => setInviteDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault()
                      addInvite()
                    }
                  }}
                />
                <button type="button" className="hm-btn hm-btn-ghost hm-btn-sm" onClick={addInvite} disabled={invites.length >= LIMITS.teamMax - 1}>
                  Invitar a alguien de la red
                </button>
              </div>
              <p className="bv-help">Aparece en el proyecto cuando acepta. Si no acepta, no sale.</p>
            </fieldset>
          </>
        ) : null}

        {formError ? (
          <p className="bv-error" role="alert">
            {formError}
          </p>
        ) : null}
        {state.saved ? (
          <p className="pf-ok" role="status">
            Guardado.{" "}
            {slug ? (
              <Link href={projectPath(slug)} className="bv-link">
                Ver el proyecto
              </Link>
            ) : null}
          </p>
        ) : null}

        <button type="submit" className="hm-btn hm-btn-mint bv-submit" disabled={busy}>
          {busy ? "Guardando…" : edit ? "Guardar cambios" : "Publicar"}
        </button>
        {!edit ? <p className="bv-help">Tu primer proyecto lo revisamos antes. Los siguientes salen al momento.</p> : null}
      </form>

      <aside className="bv-preview" aria-label="Vista previa">
        <p className="bv-preview-label">Así se ve en Proyectos</p>
        <div className="pr-card pn-card">
          <ProjectCover title={previewTitle} slug={slug ?? "vista-previa"} coverUrl={coverUrl || null}>
            <span className="pr-stage">{STAGE_LABEL[stage]}</span>
          </ProjectCover>
          <span className="pr-card-body">
            <span className="hm-serif pr-card-title">{previewTitle}</span>
            <span className="pr-card-line">{oneLiner.trim() || "Lo que hace, en una línea"}</span>
            {topics.length > 0 || modelTags.length > 0 ? (
              <span className="hm-tags pr-card-tags">
                {topics.map((t) => (
                  <span key={t} className="hm-tag">
                    {TOPIC_LABEL[t]}
                  </span>
                ))}
                {modelTags.map((m) => (
                  <span key={m} className="hm-tag">
                    {m}
                  </span>
                ))}
              </span>
            ) : null}
            <span className="pr-card-who">
              <span>{props.authorName}</span>
            </span>
          </span>
        </div>
      </aside>
    </div>
  )
}

/** Lista "¿Qué buscás?": agregar y quitar, máximo 5 abiertas. Emite los datos por estado, no por inputs. */
function NeedsFields({
  needs,
  setNeeds,
  error,
  editing = false,
}: {
  needs: NeedRow[]
  setNeeds: (fn: (cur: NeedRow[]) => NeedRow[]) => void
  error?: string
  editing?: boolean
}) {
  const open = needs.filter((n) => n.status !== NEED_STATUS.resolved).length
  const patch = (i: number, change: Partial<NeedRow>) =>
    setNeeds((cur) => cur.map((n, j) => (j === i ? { ...n, ...change } : n)))
  return (
    <fieldset className="bv-fieldset bv-contact pn-needs" data-bad={error ? "" : undefined}>
      <legend>¿Qué buscás?</legend>
      <p className="bv-help">Una mano concreta: diseño, datos, un mentor. Sale en la página del proyecto cuando está publicado.</p>
      {needs.map((n, i) => (
        <div key={n.id ?? i} className="pn-need">
          <input
            type="text"
            aria-label={`Título de la búsqueda ${i + 1}`}
            placeholder="Alguien que sepa de…"
            maxLength={LIMITS.needTitle}
            value={n.title}
            onChange={(e) => patch(i, { title: e.target.value })}
          />
          <input
            type="text"
            aria-label={`Detalle de la búsqueda ${i + 1}`}
            placeholder="Detalle (opcional)"
            maxLength={LIMITS.needDetail}
            value={n.detail}
            onChange={(e) => patch(i, { detail: e.target.value })}
          />
          <div className="pn-need-actions">
            {editing && n.id ? (
              <label className="bv-check">
                <input
                  type="checkbox"
                  checked={n.status === NEED_STATUS.resolved}
                  onChange={(e) => patch(i, { status: e.target.checked ? NEED_STATUS.resolved : NEED_STATUS.open })}
                />
                <span>Ya la resolvimos</span>
              </label>
            ) : null}
            <button type="button" className="hm-btn hm-btn-ghost hm-btn-sm" onClick={() => setNeeds((cur) => cur.filter((_, j) => j !== i))}>
              Quitar
            </button>
          </div>
        </div>
      ))}
      <div>
        <button
          type="button"
          className="hm-btn hm-btn-ghost hm-btn-sm"
          disabled={open >= LIMITS.needsMax}
          onClick={() => setNeeds((cur) => [...cur, { status: NEED_STATUS.open, title: "", detail: "" }])}
        >
          Agregar una búsqueda
        </button>
        <span className="bv-help pn-count">
          {open} de {LIMITS.needsMax} abiertas
        </span>
      </div>
      {error ? <span className="bv-field-error">{error}</span> : null}
    </fieldset>
  )
}

// ---------------------------------------------------------------------------
// Editar: búsquedas y equipo (cada sección guarda por su lado)
// ---------------------------------------------------------------------------

export function NeedsPanel({ slug, initial }: { slug: string; initial: NeedRow[] }) {
  const [state, dispatch, pending] = useActionState<NeedsState, FormData>(saveNeeds.bind(null, slug), {})
  const [needs, setNeeds] = useState<NeedRow[]>(initial)
  const [error, setError] = useState("")

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    const check = parseNeeds(needs)
    if (!check.ok) {
      setError(check.error)
      return
    }
    setError("")
    const fd = new FormData()
    for (const n of needs) {
      fd.append("need_title", n.title)
      fd.append("need_detail", n.detail)
      fd.append("need_id", n.id ?? "")
      fd.append("need_status", n.status ?? NEED_STATUS.open)
    }
    startTransition(() => dispatch(fd))
  }

  return (
    <form className="bv-card pf-section" onSubmit={onSubmit} noValidate>
      <NeedsFields needs={needs} setNeeds={setNeeds} error={error} editing />
      {state.error ? (
        <p className="bv-error" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.saved ? (
        <p className="pf-ok" role="status">
          Búsquedas guardadas.
        </p>
      ) : null}
      <button type="submit" className="hm-btn hm-btn-mint bv-submit" disabled={pending}>
        {pending ? "Guardando…" : "Guardar búsquedas"}
      </button>
    </form>
  )
}

export type TeamMember = { handle: string; name: string; status: MemberStatus; isMe: boolean }

export function TeamPanel({ slug, team }: { slug: string; team: TeamMember[] }) {
  const [state, dispatch, pending] = useActionState<InviteState, FormData>(inviteMember.bind(null, slug), {})
  const formRef = useRef<HTMLFormElement>(null)
  const last = useRef(state)
  useEffect(() => {
    if (state !== last.current && state.invited) formRef.current?.reset()
    last.current = state
  }, [state])

  return (
    <section className="bv-card pf-section" aria-labelledby="pn-team-h">
      <h2 id="pn-team-h" className="hm-serif pf-h2">
        Equipo
      </h2>
      <ul className="pn-team">
        {team.map((m) => (
          <li key={m.handle} className={m.status === MEMBER_STATUS.invited ? "pn-member pn-member-invited" : "pn-member"}>
            {m.name}
            {m.isMe ? " (vos)" : ""}
            {m.status === MEMBER_STATUS.invited ? <span className="pn-member-note"> · invitación enviada</span> : null}
          </li>
        ))}
      </ul>
      <form ref={formRef} action={dispatch} className="pf-book">
        <input
          name="handle"
          type="text"
          aria-label="Usuario de la persona que querés invitar"
          placeholder="usuario de alguien de la red"
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <button type="submit" className="hm-btn hm-btn-ghost hm-btn-sm" disabled={pending}>
          {pending ? "Invitando…" : "Invitar a alguien de la red"}
        </button>
      </form>
      <p className="bv-help">Aparece en el proyecto cuando acepta. Equipo de hasta 6 personas, contando invitaciones.</p>
      {state.error ? (
        <p className="bv-error" role="alert">
          {state.error}
        </p>
      ) : null}
      {state.invited ? (
        <p className="pf-ok" role="status">
          Invitamos a {state.invited}.
        </p>
      ) : null}
    </section>
  )
}
