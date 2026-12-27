import assert from "node:assert/strict"
import { test } from "node:test"
import { rejectionNote } from "./review-note.ts"

test("rejectionNote: el motivo del proyecto, o null", () => {
  const notes = { roya: "Falta un link a un demo que funcione.", vacio: "   ", raro: 3 }
  assert.equal(rejectionNote(notes, "roya"), "Falta un link a un demo que funcione.")
  assert.equal(rejectionNote(notes, "vacio"), null)
  assert.equal(rejectionNote(notes, "raro"), null)
  assert.equal(rejectionNote(notes, "otro"), null)
  assert.equal(rejectionNote(null, "roya"), null)
  assert.equal(rejectionNote(["roya"], "roya"), null)
})
