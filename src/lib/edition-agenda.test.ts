import assert from "node:assert/strict"
import { test } from "node:test"
import type { EventDay, Speaker } from "../content/types.ts"
import { dayAgenda } from "./edition-agenda.ts"

const speakers = [{ id: "ana", name: "Ana", role: "", topic: "Robots", photoSrc: null, href: null, confirmed: true }] as Speaker[]
const base = { id: "day-1", dateLabel: "", title: "", subtitle: "", bullets: [] } satisfies EventDay

test("mezcla horario y charlas por hora, y quita el bloque genérico de charlas", () => {
  const items = dayAgenda(
    {
      ...base,
      schedule: [
        { time: "8:00 – 9:30", label: "Bienvenida", place: "Auditorio" },
        { time: "9:30 – 13:00", label: "Charlas — Bloque 1" },
        { time: "13:00 – 14:00", label: "Almuerzo" },
      ],
      rooms: [
        {
          id: "a",
          name: "A",
          talks: [
            { time: "10:30 – 10:45", title: "Coffee break", kind: "break" },
            { time: "9:30 – 10:15", speakerId: "ana", modality: "en-linea" },
          ],
        },
      ],
    },
    speakers,
  )
  assert.deepEqual(
    items.map((i) => i.title),
    ["Bienvenida", "Robots", "Coffee break", "Almuerzo"],
  )
  assert.equal(items[1].detail, "Ana")
  assert.equal(items[1].online, true)
})

test("sin aulas, deja el horario tal cual", () => {
  const items = dayAgenda({ ...base, schedule: [{ time: "15:30", label: "Freeze de código" }] }, speakers)
  assert.equal(items.length, 1)
  assert.equal(items[0].title, "Freeze de código")
})
