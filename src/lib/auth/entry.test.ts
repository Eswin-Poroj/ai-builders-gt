import { test } from "node:test"
import assert from "node:assert/strict"
import { ENTRAR_DELETED_PATH, ENTRY_ERROR, entrarErrorPath, entrarNextPath, isEntryError } from "./entry.ts"

test("entrarErrorPath arma la ruta con el código y next codificado", () => {
  assert.equal(entrarErrorPath(ENTRY_ERROR.hidden), "/entrar?error=oculto")
  assert.equal(
    entrarErrorPath(ENTRY_ERROR.failed, "/proyectos/nuevo?x=1"),
    "/entrar?error=1&next=%2Fproyectos%2Fnuevo%3Fx%3D1",
  )
})

test("ENTRAR_DELETED_PATH", () => {
  assert.equal(ENTRAR_DELETED_PATH, "/entrar?cuenta=borrada")
})

test("isEntryError solo acepta códigos conocidos", () => {
  assert.equal(isEntryError("oculto"), true)
  assert.equal(isEntryError("1"), true)
  assert.equal(isEntryError("otro"), false)
  assert.equal(isEntryError(undefined), false)
})

test("entrarNextPath codifica la ruta de vuelta", () => {
  assert.equal(entrarNextPath("/perfil"), "/entrar?next=%2Fperfil")
})
