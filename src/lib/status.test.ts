import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { BUILDER_STATUS, PROJECT_STATUS } from "./status.ts"

// Los enums de Postgres son la fuente de verdad: si alguien los cambia, esta prueba avisa.
const sql = readFileSync(new URL("../../supabase/migrations/20261203120000_projects_builders.sql", import.meta.url), "utf8")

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
