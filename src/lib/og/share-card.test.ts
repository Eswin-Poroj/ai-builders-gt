import assert from "node:assert/strict"
import { test } from "node:test"
import { OG_LINKS, OG_SIZE, OG_SLOTS, ogMemberLine, ogPhotoSource } from "./share-card.ts"

test("ogPhotoSource: las fotos del sitio se leen del disco y las subidas, de Storage", () => {
  assert.deepEqual(ogPhotoSource("/home/builders/rocio-magana.jpg"), { kind: "file", path: "public/home/builders/rocio-magana.jpg" })
  assert.deepEqual(ogPhotoSource("3f1a/3982.jpg"), { kind: "storage", path: "3f1a/3982.jpg" })
  assert.deepEqual(ogPhotoSource("speakers/ana.png"), { kind: "storage", path: "speakers/ana.png" })
  // La tarjeta no sabe dibujar WebP, y nada fuera de public/.
  assert.equal(ogPhotoSource("speakers/ana.webp"), null)
  assert.equal(ogPhotoSource("/home/../../etc/passwd.jpg"), null)
  assert.equal(ogPhotoSource(null), null)
  assert.equal(ogPhotoSource(""), null)
})

test("ogMemberLine: cuántos son, si se sabe", () => {
  assert.equal(ogMemberLine(14), "Ya somos 14.")
  assert.equal(ogMemberLine(1), null)
  assert.equal(ogMemberLine(null), null)
})

test("la constelación cabe en la tarjeta y no se monta sobre el texto", () => {
  for (const s of OG_SLOTS) {
    assert.ok(s.x - s.size / 2 >= 600, `cara en ${s.x},${s.y} se mete en el texto`)
    assert.ok(s.x + s.size / 2 <= OG_SIZE.width && s.y + s.size / 2 <= OG_SIZE.height && s.y - s.size / 2 >= 0, `cara en ${s.x},${s.y} se sale`)
  }
  for (let i = 0; i < OG_SLOTS.length; i++) {
    for (let j = i + 1; j < OG_SLOTS.length; j++) {
      const a = OG_SLOTS[i]
      const b = OG_SLOTS[j]
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - (a.size + b.size) / 2
      assert.ok(gap >= 16, `las caras ${i} y ${j} se tocan`)
    }
  }
  for (const [a, b] of OG_LINKS) assert.ok(OG_SLOTS[a] && OG_SLOTS[b] && a !== b, `línea ${a}-${b}`)
})
