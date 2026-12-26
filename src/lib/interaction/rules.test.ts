import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  COMMENT_KIND,
  COMMENT_LIMITS,
  REACTION,
  REACTION_KINDS,
  mapComment,
  reactionLabel,
  threadComments,
  timeAgo,
  statsLine,
  validateCommentBody,
  type CommentRow,
} from "./rules.ts"

const MIGRATION = readFileSync(new URL("../../../supabase/migrations/20261228120000_red_entrega_2.sql", import.meta.url), "utf8")

test("validateCommentBody: vacío o solo espacios es error", () => {
  assert.equal(validateCommentBody("   ").ok, false)
  assert.equal(validateCommentBody("").ok, false)
})

test("validateCommentBody: más de 1,000 caracteres es error", () => {
  assert.equal(validateCommentBody("a".repeat(COMMENT_LIMITS.body + 1)).ok, false)
  assert.equal(validateCommentBody("a".repeat(COMMENT_LIMITS.body)).ok, true)
})

test("validateCommentBody: quita los espacios de los extremos y conserva los saltos", () => {
  const r = validateCommentBody("  Hola\nmundo  ")
  assert.deepEqual(r, { ok: true, value: "Hola\nmundo" })
})

test("reactionLabel", () => {
  assert.equal(reactionLabel(0, false), "Sé la primera persona")
  assert.equal(reactionLabel(1, false), "1 persona")
  assert.equal(reactionLabel(14, false), "14 personas")
  assert.equal(reactionLabel(1, true), "Vos")
  assert.equal(reactionLabel(2, true), "Vos y 1 persona más")
  assert.equal(reactionLabel(15, true), "Vos y 14 personas más")
})

test("los límites y los tipos son los de la migración", () => {
  assert.ok(MIGRATION.includes(`char_length(body) between 1 and ${COMMENT_LIMITS.body}`))
  assert.ok(MIGRATION.includes(`>= ${COMMENT_LIMITS.perHour} then`))
  assert.ok(MIGRATION.includes(`>= ${COMMENT_LIMITS.offersPerHour} then`))
  assert.ok(MIGRATION.includes(`kind in ('${REACTION.probe}', '${REACTION.usaria}')`))
  assert.ok(MIGRATION.includes(`kind in ('${COMMENT_KIND.comment}', '${COMMENT_KIND.offer}')`))
  assert.deepEqual(REACTION_KINDS, ["probe", "usaria"])
})

const row = (over: Partial<CommentRow>): CommentRow => ({
  id: "c1",
  kind: "comment",
  body: "Hola",
  need_id: null,
  parent_id: null,
  created_at: "2026-12-26T10:00:00Z",
  edited_at: null,
  builder: { handle: "beto", display_name: "Beto", avatar_path: "u/b.jpg" },
  need: null,
  ...over,
})

test("mapComment: autor con foto, búsqueda y cuenta borrada", () => {
  const avatar = (p: string | null) => (p ? `https://x/${p}` : null)
  const c = mapComment(row({ kind: "offer", need: { title: "Probar en aula" } }), avatar)
  assert.equal(c.author?.name, "Beto")
  assert.equal(c.author?.avatarUrl, "https://x/u/b.jpg")
  assert.equal(c.needTitle, "Probar en aula")
  assert.equal(c.kind, "offer")
  assert.equal(mapComment(row({ builder: null }), avatar).author, null)
})

test("mapComment: PostgREST puede devolver la relación como arreglo", () => {
  const c = mapComment(
    row({ builder: [{ handle: "beto", display_name: "Beto", avatar_path: null }] as unknown as CommentRow["builder"] }),
    () => null,
  )
  assert.equal(c.author?.handle, "beto")
})

test("threadComments: lo nuevo arriba, respuestas debajo de su comentario en orden", () => {
  const avatar = () => null
  const list = [
    row({ id: "a", created_at: "2026-12-20T10:00:00Z" }),
    row({ id: "b", created_at: "2026-12-22T10:00:00Z" }),
    row({ id: "r2", parent_id: "a", created_at: "2026-12-21T12:00:00Z" }),
    row({ id: "r1", parent_id: "a", created_at: "2026-12-21T10:00:00Z" }),
    row({ id: "huerfana", parent_id: "no-esta", created_at: "2026-12-23T10:00:00Z" }),
  ].map((r) => mapComment(r, avatar))
  const t = threadComments(list)
  assert.deepEqual(t.map((x) => x.comment.id), ["b", "a"])
  assert.deepEqual(t[1].replies.map((x) => x.id), ["r1", "r2"])
})

test("timeAgo: en palabras, del momento a la fecha", () => {
  const now = new Date("2026-12-26T12:00:00Z")
  assert.equal(timeAgo("2026-12-26T11:59:40Z", now), "ahora")
  assert.equal(timeAgo("2026-12-26T11:59:00Z", now), "hace 1 minuto")
  assert.equal(timeAgo("2026-12-26T11:15:00Z", now), "hace 45 minutos")
  assert.equal(timeAgo("2026-12-26T09:00:00Z", now), "hace 3 horas")
  assert.equal(timeAgo("2026-12-25T11:00:00Z", now), "ayer")
  assert.equal(timeAgo("2026-12-23T12:00:00Z", now), "hace 3 días")
  assert.equal(timeAgo("2026-11-01T12:00:00Z", now), "1 nov 2026")
  // Un reloj adelantado no da "hace -1 minutos".
  assert.equal(timeAgo("2026-12-26T12:05:00Z", now), "ahora")
})

test("statsLine: lo que dice la tarjeta del proyecto", () => {
  assert.equal(statsLine({ probe: 14, usaria: 9 }), "14 lo probaron · 9 lo usarían")
  assert.equal(statsLine({ probe: 1, usaria: 1 }), "1 lo probó · 1 lo usaría")
  assert.equal(statsLine({ probe: 3, usaria: 0 }), "3 lo probaron")
  assert.equal(statsLine({ probe: 0, usaria: 0 }), null)
  assert.equal(statsLine(undefined), null)
})
