import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { ADMIN_ACTION, ADMIN_ERROR, NOTE_LIMITS, PROJECT_DECISION, isProjectDecision } from "./constants.ts"
import { validateNote } from "./note.ts"
import { nextProjectStatus } from "./transitions.ts"

const migration = readFileSync(new URL("../../../../supabase/migrations/20261229120000_admin.sql", import.meta.url), "utf8")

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
