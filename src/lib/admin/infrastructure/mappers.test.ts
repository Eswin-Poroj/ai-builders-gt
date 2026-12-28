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
  assert.equal(p.creatorName, null)
  assert.equal(mapQueueProject({ ...ROW, creator_name: "Beto" })?.creatorName, "Beto")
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

// ---------------------------------------------------------------- PR 2
import { mapHistoryEntry, mapReport, mapScheduledDates, mapSearchResults, mapSpeakerProfile, mapTalkProposal } from "./mappers.ts"

const TALK = {
  id: "d0000000-0000-0000-0000-000000000001",
  title: "Agentes que leen facturas",
  takeaways: ["Cómo medir", "", 3],
  level: "construye",
  format: "charla",
  speaker_name: "Andrea Tzoc",
  speaker_role: null,
  bio: "Data engineer en Xela.",
  profile_url: "https://linkedin.com/in/andrea",
  previous_talk_url: "javascript:alert(1)",
  photo_path: "p/andrea.jpg",
  preferred_dates: ["2027-01-26", "no-es-fecha", "2027-02-30", "2027-02-02"],
  contact: "andrea@example.com",
  notes: null,
  created_at: "2026-12-20T10:00:00Z",
  status: "nueva",
}

test("mapTalkProposal: fechas válidas, links https y estado conocido", () => {
  const t = mapTalkProposal(TALK)
  assert.ok(t)
  assert.deepEqual(t.preferredDates, ["2027-01-26", "2027-02-02"])
  assert.deepEqual(t.takeaways, ["Cómo medir"])
  assert.equal(t.profileUrl, "https://linkedin.com/in/andrea")
  assert.equal(t.previousTalkUrl, null)
  assert.equal(t.speakerName, "Andrea Tzoc")
  assert.equal(mapTalkProposal({ ...TALK, status: "otra" }), null)
  assert.equal(mapTalkProposal({ ...TALK, id: "" }), null)
})

test("mapTalkProposal: el martes asignado y el perfil", () => {
  assert.equal(mapTalkProposal(TALK)?.scheduledOn, null)
  assert.equal(mapTalkProposal(TALK)?.builderHandle, null)
  const t = mapTalkProposal({ ...TALK, status: "aceptada", scheduled_on: "2027-01-26", builder_handle: "andrea-tzoc" })
  assert.equal(t?.scheduledOn, "2027-01-26")
  assert.equal(t?.builderHandle, "andrea-tzoc")
  assert.equal(mapTalkProposal({ ...TALK, scheduled_on: "mañana" })?.scheduledOn, null)
})

test("mapSpeakerProfile", () => {
  assert.deepEqual(mapSpeakerProfile({ action_id: "a1", handle: "andrea-tzoc", created: true, claimed: false }), {
    actionId: "a1",
    handle: "andrea-tzoc",
    created: true,
    claimed: false,
  })
  assert.equal(mapSpeakerProfile({ action_id: "a1", created: true }), null)
})

test("mapScheduledDates: solo fechas válidas", () => {
  assert.deepEqual(mapScheduledDates(["2027-01-12", "x", 3, "2027-02-30"]), ["2027-01-12"])
  assert.deepEqual(mapScheduledDates(null), [])
})

const REPORT = {
  id: "e1",
  reason: "spam",
  created_at: "2026-12-27T10:00:00Z",
  resolved_at: null,
  resolution: null,
  reporter_name: "Dora",
  comment: { id: "c1", body: "Mi agencia hace landings", status: "visible", author_name: "Beto", author_first_comment: true },
  project: { slug: "hermes", title: "Hermes", status: "published" },
  same_target_count: 2,
}

test("mapReport: comentario o proyecto", () => {
  const r = mapReport(REPORT)
  assert.ok(r)
  assert.equal(r.comment?.authorName, "Beto")
  assert.equal(r.comment?.authorFirstComment, true)
  assert.equal(r.sameTargetCount, 2)
  assert.equal(r.resolution, null)
  const p = mapReport({ ...REPORT, comment: null })
  assert.ok(p)
  assert.equal(p.comment, null)
  assert.equal(mapReport({ ...REPORT, project: null }), null, "sin proyecto no sirve")
  assert.equal(mapReport({ ...REPORT, resolution: "borrado" })?.resolution, null, "una resolución desconocida queda en null")
  assert.equal(mapReport({ ...REPORT, resolution: "hidden" })?.resolution, "hidden")
})

test("mapSearchResults y mapHistoryEntry", () => {
  const s = mapSearchResults({
    builders: [{ id: "b1", handle: "beto", name: "Beto", status: "published" }, { id: "b2" }],
    projects: [{ id: "p1", slug: "hermes", title: "Hermes", status: "published" }],
    comments: [{ id: "c1", body: "hola", project_slug: "hermes", status: "visible" }],
  })
  assert.equal(s?.builders.length, 1)
  assert.equal(s?.comments[0].projectSlug, "hermes")
  assert.deepEqual(mapSearchResults({}), { builders: [], projects: [], comments: [] })
  assert.equal(mapSearchResults(null), null)

  const h = mapHistoryEntry({
    id: "a1", action: "project.publish", target_type: "project", target_id: "p1",
    note: null, created_at: "2026-12-27T17:46:00Z", admin_name: "Eswin", target_label: "Therapy Bot",
  })
  assert.equal(h?.adminName, "Eswin")
  assert.equal(h?.targetLabel, "Therapy Bot")
  assert.equal(mapHistoryEntry({ id: "a1" }), null)
})
