import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { BUILDER_STATUS, MEMBER_STATUS, NEED_STATUS, PROJECT_STATUS, isProjectStatus } from "./status.ts"

// Los enums de Postgres son la fuente de verdad: si alguien los cambia, esta prueba avisa.
const sql = readFileSync(new URL("../../supabase/migrations/20261203120000_projects_builders.sql", import.meta.url), "utf8")

const red = readFileSync(new URL("../../supabase/migrations/20261210120000_red_entrega_1.sql", import.meta.url), "utf8")

/** Valores de un `constraint <name> check (status in (...))` de 20261210120000. */
function checkValues(name: string): string[] {
  const m = red.match(new RegExp(`constraint ${name} check \\(status in \\(([^)]*)\\)\\)`))
  assert.ok(m, `check ${name} en la migración`)
  return m[1].split(",").map((v) => v.trim().replace(/^'|'$/g, ""))
}

function enumValues(name: string): string[] {
  const m = sql.match(new RegExp(`create type public\\.${name} as enum \\(([^)]*)\\)`))
  assert.ok(m, `enum ${name} en la migración`)
  return m[1].split(",").map((v) => v.trim().replace(/^'|'$/g, ""))
}

test("BUILDER_STATUS coincide con public.builder_status", () => {
  assert.deepEqual(Object.values(BUILDER_STATUS).sort(), enumValues("builder_status").sort())
})

test("PROJECT_STATUS coincide con public.project_status", () => {
  assert.deepEqual(Object.values(PROJECT_STATUS).sort(), enumValues("project_status").sort())
})

test("MEMBER_STATUS coincide con project_builders_status_valid", () => {
  assert.deepEqual(Object.values(MEMBER_STATUS).sort(), checkValues("project_builders_status_valid").sort())
})

test("NEED_STATUS coincide con project_needs_status_valid", () => {
  assert.deepEqual(Object.values(NEED_STATUS).sort(), checkValues("project_needs_status_valid").sort())
})

test("isProjectStatus acepta solo los valores del enum", () => {
  for (const status of Object.values(PROJECT_STATUS)) assert.equal(isProjectStatus(status), true)
  for (const value of ["", "Published", "borrador", null, undefined, 1]) assert.equal(isProjectStatus(value), false)
})
