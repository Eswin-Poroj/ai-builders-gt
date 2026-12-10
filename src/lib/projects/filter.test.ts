import assert from "node:assert/strict"
import { test } from "node:test"
import { filterProjects, needsSummary } from "./filter.ts"

const projects = [
  { id: 1, topics: ["agro"], models: ["Claude"], needs: [{ title: "Diseño" }] },
  { id: 2, topics: ["agro", "pymes"], models: ["GPT-4o"], needs: [] },
  { id: 3, topics: ["salud"], models: ["claude "], needs: [{ title: "Datos" }] },
]
const none = { topic: null, model: null, seeksHelp: false }

test("filterProjects sin filtros devuelve todo", () => {
  assert.equal(filterProjects(projects, none).length, 3)
})

test("filterProjects combina tema, modelo y buscan ayuda", () => {
  assert.deepEqual(filterProjects(projects, { ...none, topic: "agro" }).map((p) => p.id), [1, 2])
  assert.deepEqual(filterProjects(projects, { ...none, model: "claude" }).map((p) => p.id), [1, 3])
  assert.deepEqual(filterProjects(projects, { ...none, seeksHelp: true }).map((p) => p.id), [1, 3])
  assert.deepEqual(
    filterProjects(projects, { topic: "agro", model: "claude", seeksHelp: true }).map((p) => p.id),
    [1],
  )
})

test("needsSummary corta y cuenta el resto", () => {
  assert.equal(needsSummary([{ title: "A" }]), "A")
  assert.equal(needsSummary([{ title: "A" }, { title: "B" }]), "A, B")
  assert.equal(needsSummary([{ title: "A" }, { title: "B" }, { title: "C" }, { title: "D" }]), "A, B +2")
  assert.equal(needsSummary([]), "")
})
