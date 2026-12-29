import assert from "node:assert/strict"
import { test } from "node:test"
import {
  GOOGLE_USER_DATA_POLICY_URL,
  LEGAL_CONTACT_EMAIL,
  LEGAL_LINKS,
  LEGAL_UPDATED,
  LEGAL_UPDATED_ISO,
  PRIVACY_PATH,
  PRIVACY_SECTION_IDS,
  SIGN_IN_NOTICE,
  TERMS_PATH,
  TERMS_SECTION_IDS,
  privacyDoc,
  termsDoc,
  type LegalBlock,
  type LegalDoc,
  type LegalInline,
} from "./legal.ts"

const docs: [string, LegalDoc][] = [
  ["privacidad", privacyDoc],
  ["condiciones", termsDoc],
]

const inlineText = (parts: LegalInline[]) => parts.map((x) => (typeof x === "string" ? x : x.text)).join("")
const blockText = (b: LegalBlock) =>
  b.type === "p" ? inlineText(b.parts) : b.items.map((i) => `${i.term ?? ""}${inlineText(i.parts)}`).join(" ")
const hrefs = (doc: LegalDoc) =>
  doc.sections.flatMap((s) =>
    s.blocks.flatMap((b) => {
      const parts = b.type === "p" ? b.parts : b.items.flatMap((i) => i.parts)
      return parts.flatMap((x) => (typeof x === "string" ? [] : [x.href]))
    }),
  )

test("rutas legales", () => {
  assert.equal(PRIVACY_PATH, "/privacidad")
  assert.equal(TERMS_PATH, "/condiciones")
  assert.equal(privacyDoc.path, PRIVACY_PATH)
  assert.equal(termsDoc.path, TERMS_PATH)
})

const privacyText = () => JSON.stringify(privacyDoc)

test("privacidad: dice cómo medimos visitas, sin prometer que no medimos nada", () => {
  const text = privacyText()
  assert.match(text, /Vercel Web Analytics/)
  assert.match(text, /sin cookies/)
  assert.doesNotMatch(text, /ni herramientas que sigan lo que hacés en el sitio/)
})

test("privacidad: las portadas sin ISBN se buscan por título y autor", () => {
  assert.match(privacyText(), /título y autor/)
})

test("fecha de actualización", () => {
  assert.equal(LEGAL_UPDATED, "28 de diciembre de 2026")
  assert.equal(LEGAL_UPDATED_ISO, "2026-12-28")
  assert.match(LEGAL_UPDATED_ISO, /^\d{4}-\d{2}-\d{2}$/)
  assert.ok(!Number.isNaN(new Date(LEGAL_UPDATED_ISO).getTime()))
})

for (const [name, doc] of docs) {
  test(`${name}: título, descripción y secciones con texto`, () => {
    assert.ok(doc.metaTitle.endsWith("· AI Builders GT"))
    assert.ok(doc.description.length > 40)
    assert.ok(doc.sections.length > 0)
    for (const s of doc.sections) {
      assert.ok(s.heading.trim().length > 0, `${s.id} sin título`)
      assert.ok(s.blocks.length > 0, `${s.id} sin bloques`)
      for (const b of s.blocks) {
        assert.ok(blockText(b).trim().length > 0, `${s.id} con un bloque vacío`)
        if (b.type === "ul") assert.ok(b.items.length > 0, `${s.id} con una lista vacía`)
      }
    }
  })

  test(`${name}: el resumen tiene tres grupos con puntos`, () => {
    assert.equal(doc.summary.length, 3)
    for (const g of doc.summary) {
      assert.ok(g.heading.trim().length > 0)
      assert.ok(g.points.length > 0)
      for (const point of g.points) assert.ok(point.trim().length > 0, `${g.heading} con un punto vacío`)
    }
  })

  test(`${name}: ids únicos y con formato de ancla`, () => {
    const ids = doc.sections.map((s) => s.id)
    assert.equal(new Set(ids).size, ids.length)
    for (const id of ids) assert.match(id, /^[a-z]+(-[a-z]+)*$/)
  })

  test(`${name}: los enlaces internos (#) apuntan a una sección`, () => {
    const ids = new Set(doc.sections.map((s) => s.id))
    for (const href of hrefs(doc)) {
      if (href.startsWith("#")) assert.ok(ids.has(href.slice(1)), `ancla rota: ${href}`)
      else assert.match(href, /^(\/|https:\/\/|mailto:)/, `enlace raro: ${href}`)
    }
  })
}

test("privacidad: tiene todas las secciones pedidas, en orden", () => {
  assert.deepEqual(
    privacyDoc.sections.map((s) => s.id),
    [...PRIVACY_SECTION_IDS],
  )
  for (const id of [
    "quienes-somos",
    "datos",
    "uso",
    "publico",
    "google-github",
    "compartir",
    "cookies",
    "conservacion",
    "derechos",
    "seguridad",
    "edad",
    "cambios",
    "contacto",
  ]) {
    assert.ok(privacyDoc.sections.some((s) => s.id === id), `falta ${id}`)
  }
})

test("condiciones: tiene todas las secciones pedidas, en orden", () => {
  assert.deepEqual(
    termsDoc.sections.map((s) => s.id),
    [...TERMS_SECTION_IDS],
  )
})

test("privacidad: enlaza la política de datos de Google y nombra el Uso Limitado", () => {
  const google = privacyDoc.sections.find((s) => s.id === "google-github")
  assert.ok(google)
  const text = google.blocks.map(blockText).join(" ")
  assert.match(text, /Uso Limitado/)
  assert.ok(hrefs({ ...privacyDoc, sections: [google] }).includes(GOOGLE_USER_DATA_POLICY_URL))
})

test("las dos páginas dan el correo de contacto", () => {
  for (const [, doc] of docs) assert.ok(hrefs(doc).includes(`mailto:${LEGAL_CONTACT_EMAIL}`))
})

test("el pie enlaza privacidad y condiciones", () => {
  const paths = LEGAL_LINKS.map((l) => l.href)
  assert.ok(paths.includes(PRIVACY_PATH))
  assert.ok(paths.includes(TERMS_PATH))
})

test("el aviso de /entrar enlaza las dos páginas", () => {
  const links = SIGN_IN_NOTICE.filter((x) => typeof x !== "string").map((x) => (typeof x === "string" ? x : x.href))
  assert.deepEqual(links.sort(), [TERMS_PATH, PRIVACY_PATH].sort())
  assert.equal(inlineText(SIGN_IN_NOTICE), "Al entrar aceptás las Condiciones de uso y la Política de privacidad.")
})
