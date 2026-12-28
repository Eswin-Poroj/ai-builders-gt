// La pestaña Temporada: qué tiene cada uno de los próximos martes.
import { addDays, inBreak, nextTuesday, type SeasonConfig, type Talk } from "../../charlas/feed.ts"
import { SEASON_WEEKS } from "./constants.ts"

/** Una charla aceptada con fecha en el panel. */
export type ScheduledTalk = { id: string; dateKey: string; title: string; speakerName: string }

export type SeasonSlot =
  | { kind: "luma"; dateKey: string; topic: string; speakers: string[]; url: string; proposalId: string | null }
  | { kind: "scheduled"; dateKey: string; proposalId: string; title: string; speakerName: string }
  | { kind: "break"; dateKey: string; label: string }
  | { kind: "reserved"; dateKey: string; label: string }
  | { kind: "open"; dateKey: string }

export type SeasonInput = {
  /** Hoy en Guatemala, YYYY-MM-DD. */
  today: string
  season: SeasonConfig
  talks: Talk[]
  scheduled: ScheduledTalk[]
}

/** Los próximos SEASON_WEEKS martes, desde hoy si hoy es martes. Luma manda sobre el panel. */
export function seasonCalendar({ today, season, talks, scheduled }: SeasonInput): SeasonSlot[] {
  const slots: SeasonSlot[] = []
  let dateKey = nextTuesday(today)
  for (let week = 0; week < SEASON_WEEKS; week++, dateKey = addDays(dateKey, 7)) {
    const luma = talks.find((t) => t.dateKey === dateKey)
    const proposal = scheduled.find((s) => s.dateKey === dateKey)
    const pause = inBreak(dateKey, season)
    const reserved = season.reserved.find((r) => r.date === dateKey)
    if (luma) {
      slots.push({ kind: "luma", dateKey, topic: luma.topic, speakers: luma.speakers, url: luma.url, proposalId: proposal?.id ?? null })
    } else if (proposal) {
      slots.push({ kind: "scheduled", dateKey, proposalId: proposal.id, title: proposal.title, speakerName: proposal.speakerName })
    } else if (pause) {
      slots.push({ kind: "break", dateKey, label: pause.label })
    } else if (reserved) {
      slots.push({ kind: "reserved", dateKey, label: reserved.label })
    } else {
      slots.push({ kind: "open", dateKey })
    }
  }
  return slots
}

/** Los martes que se le pueden poner a una charla: los libres y, si tiene, el suyo. */
export function scheduleOptions(calendar: SeasonSlot[], current: string | null): string[] {
  const free = calendar.filter((slot) => slot.kind === "open").map((slot) => slot.dateKey)
  return current && !free.includes(current) ? [...free, current].sort() : free
}
