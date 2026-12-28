import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  BOOK_ERROR,
  BOOK_STORES,
  bookCoverUrl,
  bookStore,
  cleanIsbn,
  coverSearchUrl,
  parseBooks,
  parseCoverSearch,
  urlHost,
  validateBooks,
  withCovers,
} from "./books.ts"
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
  assert.equal(bookCoverUrl({ isbn: "9780307887894" }), "https://covers.openlibrary.org/b/isbn/9780307887894-M.jpg?default=false")
  assert.equal(bookCoverUrl({}), null)
})

test("bookCoverUrl: sin ISBN, la portada que se encontró por título", () => {
  assert.equal(bookCoverUrl({ cover: 8231856 }, "S"), "https://covers.openlibrary.org/b/id/8231856-S.jpg?default=false")
  // 0: se buscó y no había portada.
  assert.equal(bookCoverUrl({ cover: 0 }), null)
  // El ISBN que escribió la persona manda.
  assert.equal(bookCoverUrl({ isbn: "9780307887894", cover: 1 }), "https://covers.openlibrary.org/b/isbn/9780307887894-M.jpg?default=false")
})

test("parseBooks guarda la portada encontrada y descarta la que no sirve", () => {
  assert.deepEqual(parseBooks([{ title: "A", cover: 8231856 }]), [{ title: "A", cover: 8231856 }])
  assert.deepEqual(parseBooks([{ title: "A", cover: 0 }]), [{ title: "A", cover: 0 }])
  assert.deepEqual(parseBooks([{ title: "A", cover: -1 }, { title: "B", cover: "9" }, { title: "C", cover: 1.5 }]), [
    { title: "A" },
    { title: "B" },
    { title: "C" },
  ])
})

test("validateBooks no deja que el formulario elija la portada", () => {
  assert.deepEqual(validateBooks([{ title: "A", cover: 99 } as never]), { ok: true, value: [{ title: "A" }] })
})

test("coverSearchUrl: búsqueda por título y autor en Open Library", () => {
  assert.equal(
    coverSearchUrl("The Lean Startup", "Eric Ries"),
    "https://openlibrary.org/search.json?title=The+Lean+Startup&author=Eric+Ries&limit=5&fields=cover_i",
  )
  assert.equal(coverSearchUrl("Co-Intelligence"), "https://openlibrary.org/search.json?title=Co-Intelligence&limit=5&fields=cover_i")
})

test("parseCoverSearch: el número de portada, null si no hay, undefined si no se entiende", () => {
  assert.equal(parseCoverSearch({ docs: [{ cover_i: 8231856 }] }), 8231856)
  assert.equal(parseCoverSearch({ docs: [{}] }), null)
  assert.equal(parseCoverSearch({ docs: [] }), null)
  assert.equal(parseCoverSearch({ numFound: 0 }), undefined)
  assert.equal(parseCoverSearch(null), undefined)
  assert.equal(parseCoverSearch({ docs: [{ cover_i: -3 }] }), null)
})

test("parseCoverSearch: si la primera edición no tiene portada, usa la siguiente que sí", () => {
  assert.equal(parseCoverSearch({ docs: [{}, { cover_i: -1 }, { cover_i: 9274687 }, { cover_i: 1 }] }), 9274687)
})

test("withCovers: busca solo lo nuevo y reutiliza lo que ya tenía", async () => {
  const calls: unknown[][] = []
  const lookup = async (title: string, author?: string) => {
    calls.push([title, author])
    if (title === "Nuevo") return 77
    if (title === "Raro") return null
    return undefined
  }
  const stored = [
    { title: "The Phoenix Project", author: "Gene Kim", cover: 12 },
    { title: "Sin suerte", cover: 0 },
  ]
  const result = await withCovers(
    [
      { title: "the phoenix  project", author: "Gene Kim" },
      { title: "Sin suerte" },
      { title: "Con ISBN", isbn: "9780307887894" },
      { title: "Nuevo", author: "Ana" },
      { title: "Raro" },
      { title: "Falla la red" },
    ],
    stored,
    lookup,
  )
  assert.deepEqual(result, [
    { title: "the phoenix  project", author: "Gene Kim", cover: 12 },
    { title: "Sin suerte", cover: 0 },
    { title: "Con ISBN", isbn: "9780307887894" },
    { title: "Nuevo", author: "Ana", cover: 77 },
    { title: "Raro", cover: 0 },
    { title: "Falla la red" },
  ])
  assert.deepEqual(calls, [["Nuevo", "Ana"], ["Raro", undefined], ["Falla la red", undefined]])
})

test("withCovers: cambiar el autor vuelve a buscar", async () => {
  const calls: string[] = []
  const result = await withCovers([{ title: "A", author: "Otra" }], [{ title: "A", author: "Una", cover: 5 }], async (t) => {
    calls.push(t)
    return 6
  })
  assert.deepEqual(result, [{ title: "A", author: "Otra", cover: 6 }])
  assert.deepEqual(calls, ["A"])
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
