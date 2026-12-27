import type { EventDay, EventTalk, Speaker } from "@/content/types"

export type AgendaItem = {
  key: string
  time: string
  title: string
  /** Quién habla o en qué lugar fue. */
  detail?: string
  online?: boolean
}

const TALK_KIND_BREAK: NonNullable<EventTalk["kind"]> = "break"
const MODALITY_ONLINE: NonNullable<EventTalk["modality"]> = "en-linea"
/** En el horario, estos bloques solo dicen «Charlas»: el detalle está en `rooms`. */
const TALKS_BLOCK = /^charlas/i

function startMinutes(time: string): number {
  const match = time.match(/(\d{1,2}):(\d{2})/)
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0
}

/** Un solo listado por hora: los momentos del día más cada charla en su lugar. */
export function dayAgenda(day: EventDay, speakers: Speaker[]): AgendaItem[] {
  const names = new Map(speakers.map((s) => [s.id, s]))
  const talks = (day.rooms ?? []).flatMap((room) => room.talks)
  const slots = (day.schedule ?? []).filter((slot) => talks.length === 0 || !TALKS_BLOCK.test(slot.label))

  const items: AgendaItem[] = [
    ...slots.map((slot) => ({ key: `${slot.time}-${slot.label}`, time: slot.time, title: slot.label, detail: slot.place })),
    ...talks.map((talk) => {
      const speaker = talk.speakerId ? names.get(talk.speakerId) : undefined
      return {
        key: `${talk.time}-${talk.speakerId ?? talk.kind ?? talk.title}`,
        time: talk.time,
        title: talk.title ?? speaker?.topic ?? "",
        detail: talk.kind === TALK_KIND_BREAK ? undefined : speaker?.name,
        online: talk.modality === MODALITY_ONLINE,
      }
    }),
  ]
  return items.sort((a, b) => startMinutes(a.time) - startMinutes(b.time))
}
