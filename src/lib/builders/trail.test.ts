import assert from "node:assert/strict"
import { test } from "node:test"
import { buildTrail } from "./trail.ts"

test("buildTrail mezcla hitos, charlas y proyectos en orden cronológico", () => {
  const trail = buildTrail({
    milestones: [{ happenedOn: "2026-09-19", label: "Hackathon AI Builders Xela" }],
    talks: [
      { dateKey: "2026-11-10", topic: "RAG en producción", url: "https://lu.ma/x" },
      { dateKey: "2026-10-27", topic: "Agentes", url: "" },
    ],
    recordings: { "2026-11-10": "https://youtu.be/abc" },
    projects: [{ title: "Quetzal", href: "/proyectos/quetzal", date: "2026-12-01" }],
  })
  assert.deepEqual(
    trail.map((e) => [e.date, e.kind]),
    [
      ["2026-09-19", "hito"],
      ["2026-10-27", "charla"],
      ["2026-11-10", "charla"],
      ["2026-12-01", "proyecto"],
    ],
  )
  assert.equal(trail[1]?.href, null)
  assert.equal(trail[2]?.href, "https://youtu.be/abc")
  assert.equal(trail[3]?.what, "Publicó Quetzal")
})

test("buildTrail vacío si no hay nada", () => {
  assert.deepEqual(buildTrail({ milestones: [], talks: [], recordings: {}, projects: [] }), [])
})
