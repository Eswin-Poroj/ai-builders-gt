import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { adminCopy } from "./admin.ts"

function strings(value: unknown): string[] {
  if (typeof value === "string") return [value]
  if (typeof value === "function") return strings(value(2, 80))
  if (Array.isArray(value)) return value.flatMap(strings)
  if (value && typeof value === "object") return Object.values(value).flatMap(strings)
  return []
}

test("la copy del panel no une datos con ·", () => {
  for (const s of strings(adminCopy)) assert.ok(!s.includes("·"), s)
})

test("la copy del panel no deja llaves de plantilla", () => {
  for (const s of strings(adminCopy)) assert.ok(!/[{}]/.test(s), s)
})

test("los motivos frecuentes cumplen el mínimo del motivo", () => {
  for (const r of adminCopy.projects.reasons) assert.ok(r.text.length >= 10 && r.text.length <= 500, r.label)
})

test("los textos de la UI del panel no usan ·", () => {
  const source = readFileSync(new URL("../components/admin/review-queue.tsx", import.meta.url), "utf8")
  assert.ok(!source.includes("·"))
})
