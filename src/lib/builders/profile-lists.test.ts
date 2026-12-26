import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { BOOK_ERROR, BOOK_STORES, bookCoverUrl, bookStore, cleanIsbn, parseBooks, urlHost, validateBooks } from "./books.ts"
import { LINK_ERROR, LINK_NETWORKS, linkList, parseLinks, validateLinks } from "./links.ts"

const SQL = readFileSync(new URL("../../../supabase/migrations/20261227120000_perfil_jsonb.sql", import.meta.url), "utf8")

test("las tiendas del código son las de la migración", () => {
  const block = /private\.book_stores\(\)[\s\S]*?array\[([\s\S]*?)\]::text\[\]/.exec(SQL)
  assert.ok(block, "no encontré book_stores en la migración")
  const sql = [...block[1].matchAll(/'([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(sql, BOOK_STORES.map((s) => s.domain))
})

test("las redes del código son las de la migración", () => {
  const block = /private\.link_networks\(\)[\s\S]*?values([\s\S]*?);\n\$\$/.exec(SQL)
  assert.ok(block, "no encontré link_networks en la migración")
  const sql = [...block[1].matchAll(/\('([a-z]+)', array\[([^\]]*)\]\)/g)].map((m) => ({
    key: m[1],
    domains: [...m[2].matchAll(/'([^']+)'/g)].map((d) => d[1]),
  }))
  const code = LINK_NETWORKS.map((n) => ({ key: n.key, domains: [...n.domains] }))
  const byKey = (a: { key: string }, b: { key: string }) => a.key.localeCompare(b.key)
  assert.deepEqual([...sql].sort(byKey), [...code].sort(byKey))
})

test("urlHost rechaza usuario@ y lo que no es https", () => {
  assert.equal(urlHost("https://www.amazon.com/dp/1"), "www.amazon.com")
  assert.equal(urlHost("https://amazon.com@evil.com/x"), null)
  assert.equal(urlHost("http://amazon.com"), null)
  assert.equal(urlHost("https://amazon.com/a b"), null)
})

test("bookStore acepta solo tiendas de la lista y sus subdominios", () => {
  assert.equal(bookStore("https://tienda.sophosenlinea.com/libro/x_1")?.label, "Sophos")
  assert.equal(bookStore("https://www.amazon.com/dp/1")?.label, "Amazon")
  assert.equal(bookStore("https://amazon.com.evil.com/x"), null)
  assert.equal(bookStore("https://evilamazon.com/x"), null)
})

test("cleanIsbn normaliza ISBN-10 y 13", () => {
  assert.equal(cleanIsbn("978-0-307-88789-4"), "9780307887894")
  assert.equal(cleanIsbn("0-8044-2957-x"), "080442957X")
  assert.equal(cleanIsbn(""), "")
  assert.equal(cleanIsbn("12345"), null)
})

test("validateBooks limpia, ignora vacíos y no repite", () => {
  const r = validateBooks([
    { title: " The Lean  Startup ", author: "Eric Ries", isbn: "978-0-307-88789-4", url: "https://www.amazon.com/dp/0307887898" },
    { title: "" },
    { title: "the lean startup" },
    { title: "Sapiens" },
  ])
  assert.deepEqual(r, {
    ok: true,
    value: [
      { title: "The Lean Startup", author: "Eric Ries", isbn: "9780307887894", url: "https://www.amazon.com/dp/0307887898" },
      { title: "Sapiens" },
    ],
  })
  assert.deepEqual(validateBooks([{ title: "x", url: "https://evil.com/x" }]), { ok: false, error: BOOK_ERROR.url })
  assert.deepEqual(validateBooks([{ author: "Sin título" }]), { ok: false, error: BOOK_ERROR.title })
  assert.deepEqual(validateBooks([{ title: "x", isbn: "123" }]), { ok: false, error: BOOK_ERROR.isbn })
  assert.deepEqual(validateBooks(["1", "2", "3", "4", "5", "6"].map((title) => ({ title }))), { ok: false, error: BOOK_ERROR.tooMany })
})

test("parseBooks lee la forma nueva y la de antes", () => {
  assert.deepEqual(parseBooks(["Sapiens", " "]), [{ title: "Sapiens" }])
  assert.deepEqual(parseBooks([{ title: "A", isbn: "9780307887894", url: "https://evil.com/x" }]), [{ title: "A", isbn: "9780307887894" }])
  assert.deepEqual(parseBooks(null), [])
})

test("bookCoverUrl pide la portada a Open Library sin imagen de relleno", () => {
  assert.equal(bookCoverUrl("9780307887894"), "https://covers.openlibrary.org/b/isbn/9780307887894-M.jpg?default=false")
  assert.equal(bookCoverUrl(undefined), null)
})

test("validateLinks revisa el dominio de cada red", () => {
  const r = validateLinks({
    networks: { linkedin: "https://www.linkedin.com/in/ana", youtube: "https://youtu.be/x", website: "https://ana.dev", github: "" },
    others: [{ label: " Mi blog ", url: "https://blog.ana.dev" }, { label: "", url: "" }],
  })
  assert.deepEqual(r, {
    ok: true,
    value: {
      linkedin: "https://www.linkedin.com/in/ana",
      youtube: "https://youtu.be/x",
      website: "https://ana.dev",
      otros: [{ label: "Mi blog", url: "https://blog.ana.dev" }],
    },
  })
  assert.deepEqual(validateLinks({ networks: { github: "https://gitlab.com/ana" }, others: [] }), {
    ok: false,
    error: LINK_ERROR.domain("GitHub"),
    field: "github",
  })
  assert.equal(validateLinks({ networks: { website: "http://ana.dev" }, others: [] }).ok, false)
  assert.equal(validateLinks({ networks: { myspace: "https://myspace.com/ana" }, others: [] }).ok, false)
  assert.equal(validateLinks({ networks: {}, others: [{ label: "Sin link" }] }).ok, false)
  assert.equal(
    validateLinks({ networks: {}, others: ["1", "2", "3", "4"].map((l) => ({ label: l, url: `https://${l}.com` })) }).ok,
    false,
  )
})

test("parseLinks y linkList: solo https, en orden fijo, otros al final", () => {
  const links = parseLinks({
    website: "https://ana.dev",
    github: "https://github.com/ana",
    linkedin: "javascript:alert(1)",
    otros: [{ label: "Blog", url: "https://blog.ana.dev" }, { label: "x", url: "http://no" }],
  })
  assert.deepEqual(
    linkList(links).map((l) => l.label),
    ["GitHub", "Sitio web", "Blog"],
  )
})
