import { test } from "node:test"
import assert from "node:assert/strict"
import {
  PERFIL_SECTIONS,
  PERFIL_SECTION_COPY,
  PRIVATE_SECTIONS,
  PUBLIC_SECTIONS,
  isPerfilSection,
  perfilSavedPath,
  perfilSectionPath,
  profileChecklist,
} from "./sections.ts"

test("cada sección tiene ruta, título y está en el índice una sola vez", () => {
  assert.deepEqual([...PUBLIC_SECTIONS, ...PRIVATE_SECTIONS].sort(), [...PERFIL_SECTIONS].sort())
  for (const s of PERFIL_SECTIONS) {
    assert.ok(PERFIL_SECTION_COPY[s].title)
    assert.equal(perfilSectionPath(s), `/perfil/${s}`)
  }
  assert.equal(perfilSavedPath("libros"), "/perfil?guardado=libros")
  assert.ok(isPerfilSection("links"))
  assert.ok(!isPerfilSection("admin"))
})

test("profileChecklist cuenta las 8 partes", () => {
  const empty = profileChecklist({ hasPhoto: false, name: "", headline: "", location: "", bio: "", topics: 0, books: 0, links: 0 })
  assert.equal(empty.length, 8)
  assert.equal(empty.filter((p) => p.done).length, 0)
  const some = profileChecklist({ hasPhoto: true, name: "Ana", headline: "Agentes", location: "Totonicapán", bio: " ", topics: 2, books: 0, links: 1 })
  assert.deepEqual(some.filter((p) => !p.done).map((p) => p.section), ["presentacion", "libros"])
})
