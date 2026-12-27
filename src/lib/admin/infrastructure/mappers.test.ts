import assert from "node:assert/strict"
import { test } from "node:test"
import { mapOverview, mapQueueProject, toAdminError } from "./mappers.ts"

const ROW = {
  id: "b0000000-0000-0000-0000-000000000001",
  slug: "roya",
  title: "Ojo de Roya",
  one_liner: "Detecta la roya del café",
  problem: "Los caficultores se enteran tarde.",
  stage: "prototipo",
  repo_url: "https://github.com/x/roya",
  demo_url: "javascript:alert(1)",
  video_url: null,
  press_url: "http://inseguro.example.com",
  submitted_at: "2026-12-25T10:00:00Z",
  needs: [{ title: "Alguien que lo pruebe" }, { title: "" }, "basura"],
  team: [{ name: "Lucía Pérez", handle: "lucia" }, { name: "Sin handle" }],
  first_project: true,
}

test("mapQueueProject: lee la fila de admin_projects_queue", () => {
  const p = mapQueueProject(ROW)
  assert.ok(p)
  assert.equal(p.slug, "roya")
  assert.equal(p.oneLiner, "Detecta la roya del café")
  assert.deepEqual(p.links, { repo: "https://github.com/x/roya", demo: null, video: null, press: null }, "solo links https")
  assert.deepEqual(p.needs, ["Alguien que lo pruebe"])
  assert.deepEqual(p.team, [{ name: "Lucía Pérez", handle: "lucia" }])
  assert.equal(p.firstProject, true)
})

test("mapQueueProject: sin slug o sin título no sirve", () => {
  assert.equal(mapQueueProject({ ...ROW, slug: "" }), null)
  assert.equal(mapQueueProject({ ...ROW, title: null }), null)
  assert.equal(mapQueueProject(null), null)
  assert.equal(mapQueueProject("roya"), null)
})

test("mapOverview: los conteos, con 0 si faltan", () => {
  assert.deepEqual(
    mapOverview({ projects_pending: 2, talks_new: 1, reports_open: "3", emails_today: 12, email_cap: 80, last_decision_at: "2026-12-27T17:46:00Z" }),
    { projectsPending: 2, talksNew: 1, reportsOpen: 3, emailsToday: 12, emailCap: 80, lastDecisionAt: "2026-12-27T17:46:00Z" },
  )
  assert.deepEqual(mapOverview({}), { projectsPending: 0, talksNew: 0, reportsOpen: 0, emailsToday: 0, emailCap: 80, lastDecisionAt: null })
  assert.equal(mapOverview(null), null)
})

test("toAdminError: los códigos de private.fail", () => {
  assert.equal(toAdminError({ message: "CONFLICT" }), "conflict")
  assert.equal(toAdminError({ message: "FORBIDDEN" }), "forbidden")
  assert.equal(toAdminError({ code: "42501", message: "permission denied" }), "forbidden")
  assert.equal(toAdminError({ message: "VALIDATION" }), "validation")
  assert.equal(toAdminError({ message: "RATE_LIMIT" }), "unavailable")
  assert.equal(toAdminError({ message: "fetch failed" }), "unavailable")
})
