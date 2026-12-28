import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { ADMIN_ACTION, ADMIN_ERROR, NOTE_LIMITS, PROJECT_DECISION, isProjectDecision } from "./constants.ts"
import { validateNote } from "./note.ts"
import { nextProjectStatus } from "./transitions.ts"

const migrationFile = (name: string) => readFileSync(new URL(`../../../../supabase/migrations/${name}`, import.meta.url), "utf8")
const migration = migrationFile("20261229120000_admin.sql") + migrationFile("20261230120000_admin_temporada.sql")

test("nextProjectStatus: las transiciones válidas", () => {
  assert.equal(nextProjectStatus("pending", PROJECT_DECISION.publish), "published")
  assert.equal(nextProjectStatus("pending", PROJECT_DECISION.reject), "rejected")
  assert.equal(nextProjectStatus("published", PROJECT_DECISION.undo), "pending")
  assert.equal(nextProjectStatus("rejected", PROJECT_DECISION.undo), "pending")
})

test("nextProjectStatus: lo demás no vale", () => {
  assert.equal(nextProjectStatus("published", PROJECT_DECISION.publish), null)
  assert.equal(nextProjectStatus("rejected", PROJECT_DECISION.reject), null)
  assert.equal(nextProjectStatus("pending", PROJECT_DECISION.undo), null)
  assert.equal(nextProjectStatus("hidden", PROJECT_DECISION.undo), null)
  assert.equal(nextProjectStatus("hidden", PROJECT_DECISION.publish), null)
})

test("validateNote: obligatorio", () => {
  assert.deepEqual(validateNote("   ", true), { ok: false, reason: "required" })
  assert.deepEqual(validateNote("corto", true), { ok: false, reason: "too_short" })
  assert.deepEqual(validateNote("  Falta un link al repo  ", true), { ok: true, note: "Falta un link al repo" })
})

test("validateNote: opcional", () => {
  assert.deepEqual(validateNote("", false), { ok: true, note: null })
  assert.deepEqual(validateNote("ok", false), { ok: true, note: "ok" })
  assert.deepEqual(validateNote("x".repeat(NOTE_LIMITS.max + 1), false), { ok: false, reason: "too_long" })
  assert.deepEqual(validateNote("x".repeat(NOTE_LIMITS.max), true).ok, true)
})

test("los límites del motivo coinciden con la migración", () => {
  assert.equal(NOTE_LIMITS.min, 10)
  assert.equal(NOTE_LIMITS.max, 500)
  assert.match(migration, /char_length\(v_note\) not between 10 and 500/)
})

test("las decisiones y acciones coinciden con la migración", () => {
  for (const decision of Object.values(PROJECT_DECISION)) {
    assert.ok(migration.includes(`'${decision}'`), `la migración acepta ${decision}`)
    assert.ok(migration.includes(`project.${decision}`), `la migración registra project.${decision}`)
  }
  for (const action of Object.values(ADMIN_ACTION)) {
    assert.ok(migration.includes(action), `la migración nombra ${action}`)
  }
})

test("isProjectDecision", () => {
  assert.equal(isProjectDecision("publish"), true)
  assert.equal(isProjectDecision("borrar"), false)
  assert.equal(isProjectDecision(undefined), false)
})

test("ADMIN_ERROR", () => {
  assert.deepEqual(Object.values(ADMIN_ERROR).sort(), ["conflict", "forbidden", "unavailable", "validation"])
})

// ---------------------------------------------------------------- PR 2: charlas, reportes y moderación
import { MODERATION_TARGET, REPORT_OUTCOME, REPORT_RESOLUTION, SEARCH_LIMITS, TALK_DECISION, TALK_STATUS, HISTORY_LIMITS } from "./constants.ts"
import { nextReportOutcome, nextTalkStatus } from "./transitions.ts"

test("nextTalkStatus", () => {
  assert.equal(nextTalkStatus(TALK_STATUS.nueva, TALK_DECISION.accept), TALK_STATUS.aceptada)
  assert.equal(nextTalkStatus(TALK_STATUS.nueva, TALK_DECISION.discard), TALK_STATUS.descartada)
  assert.equal(nextTalkStatus(TALK_STATUS.aceptada, TALK_DECISION.undo), TALK_STATUS.nueva)
  assert.equal(nextTalkStatus(TALK_STATUS.descartada, TALK_DECISION.undo), TALK_STATUS.nueva)
  assert.equal(nextTalkStatus(TALK_STATUS.aceptada, TALK_DECISION.discard), null)
  assert.equal(nextTalkStatus(TALK_STATUS.nueva, TALK_DECISION.undo), null)
})

test("nextReportOutcome", () => {
  assert.deepEqual(nextReportOutcome(null, REPORT_RESOLUTION.hide), { resolution: REPORT_OUTCOME.hidden })
  assert.deepEqual(nextReportOutcome(null, REPORT_RESOLUTION.dismiss), { resolution: REPORT_OUTCOME.dismissed })
  assert.deepEqual(nextReportOutcome(REPORT_OUTCOME.hidden, REPORT_RESOLUTION.undo), { resolution: null })
  assert.equal(nextReportOutcome(REPORT_OUTCOME.dismissed, REPORT_RESOLUTION.hide), null)
  assert.equal(nextReportOutcome(null, REPORT_RESOLUTION.undo), null)
})

test("los valores del PR 2 coinciden con la migración", () => {
  for (const s of Object.values(TALK_STATUS)) assert.ok(migration.includes(`'${s}'`), s)
  for (const d of Object.values(TALK_DECISION)) assert.ok(migration.includes(`talk.${d}`), d)
  for (const r of Object.values(REPORT_RESOLUTION)) assert.ok(migration.includes(`report.${r}`), r)
  for (const o of Object.values(REPORT_OUTCOME)) assert.ok(migration.includes(`'${o}'`), o)
  for (const t of Object.values(MODERATION_TARGET)) assert.ok(migration.includes(`'${t}'`), t)
  assert.match(migration, /char_length\(v_query\) < 2 or char_length\(v_query\) > 80/)
  assert.equal(SEARCH_LIMITS.min, 2)
  assert.equal(SEARCH_LIMITS.max, 80)
  assert.match(migration, /p_limit not between 1 and 100/)
  assert.equal(HISTORY_LIMITS.max, 100)
})
