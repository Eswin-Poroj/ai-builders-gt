// Corre con: npm test (node --test con tipos removidos; sin dependencias).
import assert from "node:assert/strict"
import { test } from "node:test"
import { DESKTOP_LIMIT, MOBILE_LIMIT, rankForSky, SKY_SLOTS } from "./constellation.ts"

test("rankForSky pone los fijos por rango y después los más activos", () => {
  const ids = rankForSky([
    { id: "a", pinnedRank: null, lastActiveAt: "2026-12-01T00:00:00Z" },
    { id: "b", pinnedRank: 2, lastActiveAt: "2026-01-01T00:00:00Z" },
    { id: "c", pinnedRank: 1, lastActiveAt: "2026-01-01T00:00:00Z" },
    { id: "d", pinnedRank: null, lastActiveAt: "2026-12-05T00:00:00Z" },
  ])
  assert.deepEqual(ids, ["c", "b", "d", "a"])
})

test("rankForSky corta en 24", () => {
  const rows = Array.from({ length: 30 }, (_, i) => ({
    id: `p${i}`,
    pinnedRank: null,
    lastActiveAt: `2026-12-${String(i + 1).padStart(2, "0")}T00:00:00Z`,
  }))
  const ids = rankForSky(rows)
  assert.equal(ids.length, 24)
  assert.equal(ids[0], "p29")
})

test("límites de estrellas", () => {
  assert.equal(DESKTOP_LIMIT, 24)
  assert.equal(MOBILE_LIMIT, 14)
})

test("SKY_SLOTS: 24 lugares dentro del área y sin encimarse", () => {
  assert.equal(SKY_SLOTS.length, 24)
  for (const s of SKY_SLOTS) {
    assert.ok(s.x >= 4 && s.x <= 96, `x fuera: ${s.x}`)
    assert.ok(s.y >= 4 && s.y <= 96, `y fuera: ${s.y}`)
  }
  for (let i = 0; i < SKY_SLOTS.length; i++) {
    for (let j = i + 1; j < SKY_SLOTS.length; j++) {
      const a = SKY_SLOTS[i]
      const b = SKY_SLOTS[j]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      assert.ok(dist > (a.size + b.size) / 2 / 12, `se encimen ${i} y ${j}`)
    }
  }
})

test("SKY_SLOTS: los 8 primeros son los de los builders de hoy", () => {
  assert.deepEqual(SKY_SLOTS.slice(0, 3), [
    { x: 28, y: 30, size: 108 },
    { x: 14, y: 64, size: 78 },
    { x: 62, y: 16, size: 86 },
  ])
})
