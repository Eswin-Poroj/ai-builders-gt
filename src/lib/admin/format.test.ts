import assert from "node:assert/strict"
import { test } from "node:test"
import { andList, initials, orList, stamp, talkDate } from "./format.ts"

test("talkDate: el día de la fecha, sin correrse por la zona", () => {
  assert.equal(talkDate("2027-01-26"), "martes, 26 de enero")
})

test("orList", () => {
  assert.equal(orList([]), "")
  assert.equal(orList(["a"]), "a")
  assert.equal(orList(["a", "b"]), "a o b")
  assert.equal(orList(["a", "b", "c"]), "a, b o c")
})

test("stamp: en hora de Guatemala", () => {
  assert.match(stamp("2026-12-27T17:46:00Z"), /27/)
  assert.match(stamp("2026-12-27T17:46:00Z"), /11:46/)
})

test("initials", () => {
  assert.equal(initials("Andrea Tzoc"), "AT")
  assert.equal(initials("  luis "), "L")
  assert.equal(initials(""), "")
})

test("andList", () => {
  assert.equal(andList([]), "")
  assert.equal(andList(["Ana"]), "Ana")
  assert.equal(andList(["Ana", "Luis"]), "Ana y Luis")
  assert.equal(andList(["Ana", "Luis", "Sofi"]), "Ana, Luis y Sofi")
})
