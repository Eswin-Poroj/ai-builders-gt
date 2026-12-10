// Sin imports a propósito: se prueba con `npm test` (Node sin bundler).

export type TrailEntry = {
  /** YYYY-MM-DD. */
  date: string
  what: string
  kind: "hito" | "charla" | "proyecto"
  href: string | null
}

type TrailInput = {
  milestones: { happenedOn: string; label: string }[]
  /** Charlas ya dadas por la persona (por `speaker_key`). */
  talks: { dateKey: string; topic: string; url: string }[]
  /** Fecha de la charla → grabación en YouTube. */
  recordings: Record<string, string>
  /** `date` ya en YYYY-MM-DD (hora de Guatemala). */
  projects: { title: string; href: string; date: string }[]
}

/** "Su paso por la comunidad": hitos, charlas y proyectos publicados, del más viejo al más nuevo. */
export function buildTrail(input: TrailInput): TrailEntry[] {
  const entries: TrailEntry[] = [
    ...input.milestones.map<TrailEntry>((m) => ({
      date: m.happenedOn,
      what: m.label,
      kind: "hito",
      href: null,
    })),
    ...input.talks.map<TrailEntry>((t) => ({
      date: t.dateKey,
      what: t.topic,
      kind: "charla",
      href: input.recordings[t.dateKey] || t.url || null,
    })),
    ...input.projects.map<TrailEntry>((p) => ({
      date: p.date,
      what: `Publicó ${p.title}`,
      kind: "proyecto",
      href: p.href,
    })),
  ]
  return entries.sort((a, b) => a.date.localeCompare(b.date))
}
