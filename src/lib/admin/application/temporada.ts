// La temporada de Builders en Vivo: el calendario, la fecha y el perfil del speaker.
import { ADMIN_ERROR, PROFILE_MODE, TALK_STATUS, isProfileMode } from "../domain/constants.ts"
import { fail, ok, type AdminResult } from "../domain/result.ts"
import { seasonCalendar, type SeasonInput, type SeasonSlot } from "../domain/season.ts"
import { validateTalkDate } from "../domain/schedule.ts"
import { isHandle, lumaSpeakerKey } from "../domain/speaker.ts"
import type { TalkProposal } from "../domain/types.ts"
import type { LumaPort, SpeakerPhotoPort, TalkProposalPort, TalkSeasonPort } from "./ports.ts"

export type ScheduleTalkInput = { id: string; date: string; today: string }

/** Le pone (o quita, con fecha vacía) el martes a una charla aceptada. */
export async function scheduleTalk(
  ports: { season: TalkSeasonPort },
  input: ScheduleTalkInput,
): Promise<AdminResult<{ scheduledOn: string | null }>> {
  const id = input.id.trim()
  const date = validateTalkDate(input.date, input.today)
  if (!id || !date.ok) return fail(ADMIN_ERROR.validation)
  const result = await ports.season.schedule(id, date.date)
  return result.ok ? ok({ scheduledOn: result.value.scheduledOn }) : result
}

export type SpeakerProfileInput = {
  id: string
  handle: string
  mode: string
  /** De la propuesta en la base, nunca del formulario. */
  photoPath: string | null
  speakerName: string
}

export type SpeakerProfileResult = {
  handle: string
  created: boolean
  /** Le llega el perfil cuando entre con el correo de su propuesta. */
  claimed: boolean
  /** Tenía foto pero no se pudo copiar: el perfil salió sin foto. */
  photoMissing: boolean
}

/** Crea el perfil del speaker desde su propuesta, o liga la propuesta a uno que ya existe (ADR-0006). */
export async function createSpeakerProfile(
  ports: { season: TalkSeasonPort; photos: SpeakerPhotoPort },
  input: SpeakerProfileInput,
): Promise<AdminResult<SpeakerProfileResult>> {
  const id = input.id.trim()
  const handle = input.handle.trim().toLowerCase()
  if (!id || !isHandle(handle) || !isProfileMode(input.mode)) return fail(ADMIN_ERROR.validation)

  const copyPhoto = input.mode === PROFILE_MODE.create && Boolean(input.photoPath)
  const avatarPath = copyPhoto && input.photoPath ? await ports.photos.copy(input.photoPath, handle) : null
  const speakerKey = lumaSpeakerKey(input.speakerName)
  const result = await ports.season.speakerProfile({ id, handle, mode: input.mode, avatarPath, speakerKey })
  if (!result.ok) return result
  const { created, claimed } = result.value
  return ok({ handle: result.value.handle, created, claimed, photoMissing: copyPhoto && avatarPath === null })
}

export type Season = {
  calendar: SeasonSlot[]
  /** Las aceptadas sin martes, para ofrecerlas en los martes libres. */
  unscheduled: TalkProposal[]
  accepted: TalkProposal[]
}

/** Los próximos martes con lo que tiene cada uno: Luma, el panel, la pausa o nada. */
export async function getSeason(
  ports: { talks: TalkProposalPort; luma: LumaPort },
  input: Pick<SeasonInput, "today" | "season">,
): Promise<AdminResult<Season>> {
  const [accepted, talks] = await Promise.all([ports.talks.list(TALK_STATUS.aceptada), ports.luma.talks()])
  if (!accepted.ok) return accepted
  const scheduled = accepted.value.flatMap((p) =>
    p.scheduledOn ? [{ id: p.id, dateKey: p.scheduledOn, title: p.title, speakerName: p.speakerName }] : [],
  )
  return ok({
    calendar: seasonCalendar({ ...input, talks, scheduled }),
    unscheduled: accepted.value.filter((p) => !p.scheduledOn),
    accepted: accepted.value,
  })
}
