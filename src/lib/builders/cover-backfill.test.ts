import assert from "node:assert/strict"
import { test } from "node:test"
import { fillCovers } from "./cover-backfill.ts"

test("fillCovers: busca cada libro pendiente y guarda lo que encontró", async () => {
  const saved: unknown[][] = []
  const result = await fillCovers(
    [
      { builder_id: "b1", handle: "ana", title: "The Lean Startup", author: "Eric Ries" },
      { builder_id: "b1", handle: "ana", title: "Raro" },
      { builder_id: "b2", handle: "beto", title: "Falla" },
      { builder_id: "b3", handle: "cata", title: "Cambió" },
    ],
    async (title) => (title === "The Lean Startup" ? 8231856 : title === "Raro" ? null : title === "Falla" ? undefined : 4),
    async (builderId, title, cover) => {
      saved.push([builderId, title, cover])
      return title !== "Cambió"
    },
  )
  assert.deepEqual(saved, [
    ["b1", "The Lean Startup", 8231856],
    ["b1", "Raro", 0],
    ["b3", "Cambió", 4],
  ])
  assert.deepEqual(result, { checked: 4, found: 1, none: 1, failed: 1, handles: ["ana"] })
})

test("fillCovers: filas que no tienen la forma esperada se saltan", async () => {
  const result = await fillCovers([null, { title: "x" }, "y"] as unknown[], async () => 1, async () => true)
  assert.deepEqual(result, { checked: 0, found: 0, none: 0, failed: 0, handles: [] })
})
