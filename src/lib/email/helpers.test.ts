// Corre con: npm test (node --test con tipos removidos; sin dependencias).
import assert from "node:assert/strict"
import { test } from "node:test"
import { PROJECT_STATUS } from "../status.ts"
import { PUBLISH_TRANSITION, parseEmailList, publishedProject, studioHint } from "./helpers.ts"

test("parseEmailList recorta, quita vacíos y repetidos", () => {
  assert.deepEqual(parseEmailList(" a@x.gt, ,b@x.gt,, a@x.gt "), ["a@x.gt", "b@x.gt"])
  assert.deepEqual(parseEmailList(undefined), [])
  assert.deepEqual(parseEmailList(" , "), [])
})

const row = { id: "p1", slug: "ojo", title: "Ojo", status: "published" }
const payload = {
  type: "UPDATE",
  table: "projects",
  schema: "public",
  record: row,
  old_record: { ...row, status: "pending" },
}

test("publishedProject solo reconoce el paso pending → published en projects", () => {
  assert.deepEqual(publishedProject(payload), { id: "p1", slug: "ojo", title: "Ojo" })
  const ignored: unknown[] = [
    null,
    "x",
    {},
    { ...payload, type: "INSERT", old_record: null },
    { ...payload, table: "builders" },
    { ...payload, schema: "private" },
    { ...payload, old_record: row },
    { ...payload, old_record: { ...row, status: "hidden" } },
    { ...payload, record: { ...row, status: "hidden" } },
    { ...payload, record: { ...row, id: undefined } },
    { ...payload, record: { ...row, slug: "" } },
  ]
  for (const value of ignored) assert.equal(publishedProject(value), null, JSON.stringify(value))
})

test("studioHint enlaza al editor del proyecto de Supabase cuando se puede", () => {
  assert.match(studioHint("ojo", "https://abcd.supabase.co"), /https:\/\/supabase\.com\/dashboard\/project\/abcd\/editor/)
  assert.match(studioHint("ojo", undefined), /projects.*ojo.*published/)
  assert.doesNotMatch(studioHint("ojo", "http://localhost:54321"), /supabase\.com/)
})

test("PUBLISH_TRANSITION usa los valores de PROJECT_STATUS", () => {
  assert.equal(PUBLISH_TRANSITION.from, PROJECT_STATUS.pending)
  assert.equal(PUBLISH_TRANSITION.to, PROJECT_STATUS.published)
})

test("digestIdsToMark: solo los comentarios que les llegaron a todas las personas que los esperaban", async () => {
  const { digestIdsToMark } = await import("./helpers.ts")
  const recipients = [
    { email: "ana@x.com", projects: [{ comments: [{ id: "c1" }, { id: "c2" }] }] },
    { email: "dora@x.com", projects: [{ comments: [{ id: "c2" }, { id: "c3" }] }] },
  ]
  assert.deepEqual(digestIdsToMark(recipients, new Set(["ana@x.com", "dora@x.com"])).sort(), ["c1", "c2", "c3"])
  // A Dora no le salió (tope del día): c2 y c3 vuelven mañana; c1 ya no.
  assert.deepEqual(digestIdsToMark(recipients, new Set(["ana@x.com"])), ["c1"])
  assert.deepEqual(digestIdsToMark(recipients, new Set()), [])
})

test("moderationHint: dice qué fila tocar y lleva a Studio del proyecto", async () => {
  const { moderationHint } = await import("./helpers.ts")
  const hint = moderationHint("c-1", "https://abc123.supabase.co")
  assert.ok(hint.includes("comments") && hint.includes("c-1") && hint.includes("hidden"), hint)
  assert.ok(hint.includes("https://supabase.com/dashboard/project/abc123/editor"), hint)
  assert.ok(moderationHint("c-1", undefined).includes("Supabase Studio"))
})
