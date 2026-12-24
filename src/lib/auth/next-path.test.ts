import assert from "node:assert/strict"
import { test } from "node:test"
import { safeNextPath } from "./next-path.ts"

test("deja pasar rutas internas", () => {
  assert.equal(safeNextPath("/proyectos/hermes"), "/proyectos/hermes")
  assert.equal(safeNextPath("/perfil#invitaciones"), "/perfil#invitaciones")
  assert.equal(safeNextPath("/entrar?next=%2Fperfil"), "/entrar?next=%2Fperfil")
})

test("rechaza destinos externos o ambiguos", () => {
  for (const bad of [
    "//evil.com",
    "https://evil.com",
    "javascript:x",
    "/\\evil.com",
    "\\\\evil.com",
    "/\nhttps://evil.com",
    "proyectos",
    "",
    " /proyectos",
  ]) {
    assert.equal(safeNextPath(bad), "/proyectos", JSON.stringify(bad))
  }
})

test("null y vacío caen a /proyectos", () => {
  assert.equal(safeNextPath(null), "/proyectos")
  assert.equal(safeNextPath(undefined as unknown as null), "/proyectos")
})
