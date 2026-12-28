"use client"

import { useActionState, useId } from "react"
import { scheduleTalkAction, speakerProfileAction, type TalkToolState } from "@/app/actions/admin"
import { adminCopy as copy } from "@/content/admin"
import { talkDate } from "@/lib/admin/format"
import { PROFILE_MODE } from "@/lib/admin/domain/constants"
import { builderPath } from "@/lib/projects/constants"

const IDLE: TalkToolState = { kind: "idle" }
const s = copy.talks.schedule
const p = copy.talks.profile

function Feedback({ state }: { state: TalkToolState }) {
  if (state.kind === "done") {
    return (
      <p className="ad-tool-done" role="status">
        {state.message}
      </p>
    )
  }
  if (state.kind === "error") {
    return (
      <p className="ad-alert" role="alert">
        {state.message}
      </p>
    )
  }
  return null
}

export type TalkToolsProps = {
  id: string
  scheduledOn: string | null
  /** Martes libres (YYYY-MM-DD), con el suyo si ya tiene. */
  options: string[]
  builderHandle: string | null
  suggestedHandle: string
  /** El correo de su propuesta, si el contacto es uno. */
  claimEmail: string | null
}

/** Fecha y perfil del speaker en una charla aceptada. */
export function TalkTools({ id, scheduledOn, options, builderHandle, suggestedHandle, claimEmail }: TalkToolsProps) {
  const [scheduleState, scheduleAction, scheduling] = useActionState(scheduleTalkAction, IDLE)
  const [profileState, profileAction, saving] = useActionState(speakerProfileAction, IDLE)
  const baseId = useId()
  const dateId = `${baseId}-date`
  const handleId = `${baseId}-handle`

  return (
    <div className="ad-tools">
      <section className="ad-tool" aria-labelledby={`${baseId}-schedule`}>
        <h3 id={`${baseId}-schedule`} className="ad-h3">
          {s.title}
        </h3>
        <p className="ad-muted">{scheduledOn ? s.current(talkDate(scheduledOn)) : s.unscheduled}</p>
        {options.length > 0 || scheduledOn ? (
          <form action={scheduleAction} className="ad-tool-form">
            <input type="hidden" name="id" value={id} />
            <label htmlFor={dateId} className="ad-label">
              {s.label}
            </label>
            <select id={dateId} name="date" className="ad-select" defaultValue={scheduledOn ?? options[0] ?? ""}>
              {options.map((date) => (
                <option key={date} value={date}>
                  {talkDate(date)}
                </option>
              ))}
              {scheduledOn ? <option value="">{s.none}</option> : null}
            </select>
            <button type="submit" className="ad-btn" disabled={scheduling}>
              {s.save}
            </button>
          </form>
        ) : (
          <p className="ad-muted">{s.noOptions}</p>
        )}
        <Feedback state={scheduleState} />
      </section>

      <section className="ad-tool" aria-labelledby={`${baseId}-profile`}>
        <h3 id={`${baseId}-profile`} className="ad-h3">
          {p.title}
        </h3>
        {builderHandle ? (
          <div className="ad-row">
            <p className="ad-tool-line">{p.has(builderHandle)}</p>
            <a href={builderPath(builderHandle)} className="ad-btn ad-btn-sm">
              {p.see}
            </a>
          </div>
        ) : (
          <form action={profileAction} className="ad-tool-form">
            <input type="hidden" name="id" value={id} />
            <label htmlFor={handleId} className="ad-label">
              {p.handleLabel}
            </label>
            <input
              id={handleId}
              name="handle"
              className="ad-input ad-input-block"
              defaultValue={suggestedHandle}
              required
              minLength={3}
              maxLength={40}
              pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-describedby={`${handleId}-help ${handleId}-claim`}
            />
            <p id={`${handleId}-help`} className="ad-muted">
              {p.handleHelp}
            </p>
            <p id={`${handleId}-claim`} className="ad-muted">
              {claimEmail ? p.claimable(claimEmail) : p.notClaimable}
            </p>
            <div className="ad-row">
              <button type="submit" name="mode" value={PROFILE_MODE.create} className="ad-btn ad-btn-lilac" disabled={saving}>
                {p.create}
              </button>
              <button type="submit" name="mode" value={PROFILE_MODE.link} className="ad-btn ad-btn-light" disabled={saving}>
                {p.link}
              </button>
            </div>
          </form>
        )}
        <Feedback state={profileState} />
      </section>
    </div>
  )
}
