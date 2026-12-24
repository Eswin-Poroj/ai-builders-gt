import assert from "node:assert/strict"
import { test } from "node:test"
import { RESERVED_HANDLES, toHandle, validateContacts, validateProfile, validateProfileEdit, type ProfileEditInput, type ProfileInput } from "./validate.ts"

const HANDLE_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/

function valid(over: Partial<ProfileInput> = {}): ProfileInput {
  return {
    display_name: "Sofía Ajú",
    handle: "sofia-aju",
    headline: "Construyo agentes para pymes",
    location: "Quetzaltenango",
    topics: ["agentes", "pymes"],
    avatar_path: "00000000-0000-0000-0000-000000000000/foto.jpg",
    contacts: { whatsapp: "", linkedin_url: "", share_email: true, share_whatsapp: false, share_linkedin: false },
    ...over,
  }
}
const opts = { requireHandle: true, requirePhoto: true }

test("toHandle quita tildes y eñes y usa guiones", () => {
  assert.equal(toHandle("Sofía Ajú"), "sofia-aju")
  assert.equal(toHandle("Begoña Muñoz"), "begona-munoz")
})
test("toHandle colapsa espacios dobles y símbolos", () => {
  assert.equal(toHandle("  Juan   Pérez  "), "juan-perez")
  assert.equal(toHandle("Ana_María (dev) #1!"), "ana-maria-dev-1")
  assert.equal(toHandle("--ab--cd--"), "ab-cd")
})
test("toHandle completa nombres cortos o vacíos a un handle válido", () => {
  for (const name of ["A", "ñ", "", "!!!", "Al"]) {
    const h = toHandle(name)
    assert.match(h, HANDLE_RE, `"${name}" -> "${h}"`)
  }
})
test("toHandle no devuelve handles reservados ni pasa de 40 caracteres", () => {
  for (const r of RESERVED_HANDLES) {
    const h = toHandle(r)
    assert.ok(!RESERVED_HANDLES.includes(h), h)
    assert.match(h, HANDLE_RE)
  }
  const long = toHandle("Maximiliano ".repeat(10))
  assert.ok(long.length <= 40)
  assert.match(long, HANDLE_RE)
})
test("RESERVED_HANDLES es la lista acordada", () => {
  assert.deepEqual([...RESERVED_HANDLES], ["entrar", "salir", "perfil", "bienvenida", "nuevo", "editar", "admin", "api", "auth", "builders", "proyectos"])
})

test("validateProfile acepta un perfil válido y normaliza", () => {
  const r = validateProfile(valid({ display_name: "  Sofía   Ajú ", handle: " Sofia-Aju ", headline: " hola  mundo " }), opts)
  assert.equal(r.ok, true)
  if (r.ok) {
    assert.equal(r.value.display_name, "Sofía Ajú")
    assert.equal(r.value.handle, "sofia-aju")
    assert.equal(r.value.headline, "hola mundo")
  }
})
test("validateProfile pide la foto", () => {
  const r = validateProfile(valid({ avatar_path: "" }), opts)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.errors.avatar_path, "Falta tu foto.")
  assert.equal(validateProfile(valid({ avatar_path: "" }), { requireHandle: true, requirePhoto: false }).ok, true)
})
test("validateProfile rechaza handle reservado, mal formado o ausente", () => {
  const reserved = validateProfile(valid({ handle: "admin" }), opts)
  assert.equal(reserved.ok, false)
  if (!reserved.ok) assert.equal(reserved.errors.handle, "Elegí otro usuario: ese está reservado.")
  for (const h of ["a", "ab-", "-ab", "Sofía", "con espacio", "x".repeat(41), ""]) {
    const r = validateProfile(valid({ handle: h }), opts)
    assert.equal(r.ok, false, h)
  }
  assert.equal(validateProfile(valid({ handle: "" }), { requireHandle: false, requirePhoto: true }).ok, true)
})
test("validateProfile limita temas a 3 y rechaza repetidos", () => {
  const r = validateProfile(valid({ topics: ["agentes", "robots", "pymes", "agro"] }), opts)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.errors.topics, "Elegí hasta 3 temas.")
  assert.equal(validateProfile(valid({ topics: [] }), opts).ok, true)
  assert.equal(validateProfile(valid({ topics: ["agentes", "agentes"] }), opts).ok, true)
})
test("validateProfile limita la línea a 80 caracteres", () => {
  const r = validateProfile(valid({ headline: "a".repeat(81) }), opts)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.errors.headline, "La línea puede tener hasta 80 caracteres.")
  assert.equal(validateProfile(valid({ headline: "a".repeat(80) }), opts).ok, true)
})
test("validateProfile valida el nombre (2 a 80)", () => {
  assert.equal(validateProfile(valid({ display_name: "A" }), opts).ok, false)
  assert.equal(validateProfile(valid({ display_name: "A".repeat(81) }), opts).ok, false)
  assert.equal(validateProfile(valid({ display_name: "   " }), opts).ok, false)
})
test("validateProfile valida departamento (máx. 60) y contactos", () => {
  assert.equal(validateProfile(valid({ location: "x".repeat(61) }), opts).ok, false)
  const none = validateProfile(valid({ contacts: { whatsapp: "", linkedin_url: "", share_email: false, share_whatsapp: false, share_linkedin: false } }), opts)
  assert.equal(none.ok, false)
  const wa = validateProfile(valid({ contacts: { whatsapp: "", linkedin_url: "", share_email: false, share_whatsapp: true, share_linkedin: false } }), opts)
  assert.equal(wa.ok, false)
  const li = validateProfile(valid({ contacts: { whatsapp: "", linkedin_url: "http://x.com", share_email: true, share_whatsapp: false, share_linkedin: true } }), opts)
  assert.equal(li.ok, false)
  const ok = validateProfile(valid({ contacts: { whatsapp: "+502 5555 5555", linkedin_url: "https://linkedin.com/in/sofia", share_email: true, share_whatsapp: true, share_linkedin: true } }), opts)
  assert.equal(ok.ok, true)
})

function edit(over: Partial<ProfileEditInput> = {}): ProfileEditInput {
  return {
    display_name: "Sofía Ajú",
    headline: "Agentes para pymes",
    location: "Quetzaltenango",
    bio: "Hola",
    topics: ["agentes"],
    books: ["Dune", "  Sapiens "],
    links: { github: "https://github.com/sofia", linkedin: "", website: "" },
    ...over,
  }
}

test("validateProfileEdit acepta y normaliza libros y links", () => {
  const r = validateProfileEdit(edit({ books: ["Dune", "dune", " ", "Sapiens  "] }))
  assert.equal(r.ok, true)
  if (r.ok) assert.deepEqual(r.value.books, ["Dune", "Sapiens"])
})
test("validateProfileEdit limita libros, bio, temas y links https", () => {
  const six = ["a", "b", "c", "d", "e", "f"]
  const cases: [Partial<ProfileEditInput>, string][] = [
    [{ books: six }, "books"],
    [{ books: ["x".repeat(81)] }, "books"],
    [{ bio: "x".repeat(281) }, "bio"],
    [{ topics: ["agentes", "pymes", "agro", "salud"] }, "topics"],
    [{ links: { github: "http://github.com/x", linkedin: "", website: "" } }, "links"],
    [{ links: { github: "", linkedin: "", website: "javascript:alert(1)" } }, "links"],
    [{ display_name: "A" }, "display_name"],
    [{ location: "Narnia" }, "location"],
  ]
  for (const [over, key] of cases) {
    const r = validateProfileEdit(edit(over))
    assert.equal(r.ok, false, key)
    if (!r.ok) assert.ok(r.errors[key as keyof typeof r.errors], key)
  }
})
test("validateContacts exige un contacto compartido y sus datos", () => {
  const base = { whatsapp: "", linkedin_url: "", share_email: false, share_whatsapp: false, share_linkedin: false }
  assert.equal(validateContacts(base).ok, false)
  assert.equal(validateContacts({ ...base, share_whatsapp: true }).ok, false)
  assert.equal(validateContacts({ ...base, share_linkedin: true }).ok, false)
  assert.equal(validateContacts({ ...base, share_email: true }).ok, true)
  assert.equal(validateContacts({ ...base, share_email: true, whatsapp: "abc" }).ok, false)
  assert.equal(validateContacts({ ...base, share_whatsapp: true, whatsapp: "+502 5555 5555" }).ok, true)
})
