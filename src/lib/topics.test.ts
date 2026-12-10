import assert from "node:assert/strict"
import { test } from "node:test"
import {
  TOPICS,
  TOPIC_LABEL,
  categoriesToTopics,
  isTopic,
  parseTopics,
} from "./topics.ts"

test("TOPICS tiene el orden de la lista única", () => {
  assert.deepEqual(TOPICS, [
    "robots",
    "agentes",
    "producto",
    "infraestructura",
    "educacion",
    "startups",
    "lenguas-mayas",
    "agro",
    "salud",
    "pymes",
  ])
})
test("isTopic solo acepta temas de la lista", () => {
  assert.equal(isTopic("robots"), true)
  assert.equal(isTopic("hardware"), false)
  assert.equal(isTopic(42), false)
})
test("parseTopics valida, quita duplicados y respeta el rango", () => {
  assert.deepEqual(parseTopics(["agentes", "agentes", "robots"], 1, 3), ["agentes", "robots"])
  assert.equal(parseTopics(["hardware"], 0, 3), null)
  assert.equal(parseTopics([], 1, 3), null)
  assert.equal(parseTopics(["robots", "agentes", "producto", "pymes"], 1, 3), null)
})
test("categoriesToTopics mapea las categorías viejas", () => {
  assert.deepEqual(categoriesToTopics(["salud-educacion", "rural-agricola"]), ["salud", "educacion", "agro"])
  assert.deepEqual(categoriesToTopics(["otro"]), [])
})
test("TOPIC_LABEL tiene etiqueta para cada tema", () => {
  for (const t of TOPICS) assert.ok(TOPIC_LABEL[t].length > 0)
})
