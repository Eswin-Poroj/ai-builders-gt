"use client"

import { startTransition, useActionState, useState, type FormEvent } from "react"
import { saveBio, saveTopics, type SectionState } from "@/app/actions/profile"
import { PROFILE_LIMITS } from "@/lib/builders/validate"
import { TOPICS, TOPIC_LABEL, type Topic } from "@/lib/topics"
import { SaveBar } from "./section-frame"

/** /perfil/presentacion, con cómo se lee en tu página. */
export function BioForm({ initial, name }: { initial: string; name: string }) {
  const [state, dispatch, pending] = useActionState<SectionState, FormData>(saveBio, {})
  const [bio, setBio] = useState(initial)
  const tooLong = bio.length > PROFILE_LIMITS.bioMax
  const error = state.fieldErrors?.bio

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (tooLong || pending) return
    const fd = new FormData()
    fd.set("bio", bio)
    startTransition(() => dispatch(fd))
  }

  return (
    <form className="pc-form" onSubmit={onSubmit} noValidate>
      <div className="bv-field pf-field" data-bad={error || tooLong ? "" : undefined}>
        <label htmlFor="pc-bio" className="bv-label-row">
          <span>Tu presentación</span>
          <span className="bv-count">
            {bio.length} / {PROFILE_LIMITS.bioMax}
          </span>
        </label>
        <textarea id="pc-bio" rows={6} value={bio} maxLength={PROFILE_LIMITS.bioMax} onChange={(e) => setBio(e.target.value)} />
        {error ? <span className="bv-field-error">{error}</span> : null}
      </div>
      {bio.trim() ? (
        <div className="pc-readas">
          <span className="bv-help">Así se lee en tu página</span>
          <p className="hm-serif pc-readas-name">{name}</p>
          <p className="pc-readas-text">{bio.trim()}</p>
        </div>
      ) : null}
      <SaveBar label="Guardar presentación" busy={pending} error={state.error} />
    </form>
  )
}

/** /perfil/temas: hasta 3; con ellos te encuentran en la constelación. */
export function TopicsForm({ initial }: { initial: Topic[] }) {
  const [state, dispatch, pending] = useActionState<SectionState, FormData>(saveTopics, {})
  const [topics, setTopics] = useState<Topic[]>(initial.slice(0, PROFILE_LIMITS.topicsMax))
  const full = topics.length >= PROFILE_LIMITS.topicsMax

  function toggle(topic: Topic) {
    setTopics((cur) => (cur.includes(topic) ? cur.filter((t) => t !== topic) : full ? cur : [...cur, topic]))
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (pending) return
    const fd = new FormData()
    topics.forEach((t) => fd.append("topic", t))
    startTransition(() => dispatch(fd))
  }

  return (
    <form className="pc-form" onSubmit={onSubmit} noValidate>
      <fieldset className="bv-fieldset" data-bad={state.fieldErrors?.topics ? "" : undefined}>
        <legend>
          Elegí hasta {PROFILE_LIMITS.topicsMax} <span className="bv-req">({topics.length} de {PROFILE_LIMITS.topicsMax})</span>
        </legend>
        <div className="bv-chips">
          {TOPICS.map((t) => {
            const on = topics.includes(t)
            return (
              <button key={t} type="button" className="bv-chip" aria-pressed={on} disabled={!on && full} onClick={() => toggle(t)}>
                {TOPIC_LABEL[t]}
              </button>
            )
          })}
        </div>
        {state.fieldErrors?.topics ? <span className="bv-field-error">{state.fieldErrors.topics}</span> : null}
      </fieldset>
      <SaveBar label="Guardar temas" busy={pending} error={state.error} />
    </form>
  )
}
