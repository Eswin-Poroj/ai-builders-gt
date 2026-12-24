// Corre con: npm test (node --test con tipos removidos; sin dependencias).
import assert from "node:assert/strict"
import { test } from "node:test"
import { NEED_STATUS } from "../status.ts"
import { TOPICS } from "../topics.ts"
import {
  NEED_OPEN,
  NEED_RESOLVED,
  PROJECT_TOPICS,
  classifyLink,
  isHttpsUrl,
  isYouTubeUrl,
  parseNeeds,
  parseProject,
  splitList,
} from "./validate.ts"

type Fields = Record<string, string | string[]>

function form(overrides: Fields = {}): FormData {
  const base: Fields = {
    title: "Ojo de roya",
    one_liner: "Detecta roya en hojas de café con una foto",
    problem: "Los caficultores pierden cosecha porque detectan la roya tarde.",
    stage: "prototipo",
    topic: ["agro"],
    models: "Modelo local, YOLO",
    stack: "Python",
    repo_url: "https://github.com/ejemplo/roya",
    demo_url: "",
    video_url: "",
    press_url: "",
    cover_path: "",
    website: "",
  }
  const fields = { ...base, ...overrides }
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) data.append(key, item)
  }
  return data
}

function fail(result: ReturnType<typeof parseProject>) {
  assert.equal(result.ok, false)
  if (result.ok) throw new Error("unreachable")
  return result.errors
}

test("la lista de temas del proyecto es la de src/lib/topics.ts", () => {
  assert.deepEqual([...PROJECT_TOPICS], [...TOPICS])
})

test("caso feliz arma el payload de la RPC", () => {
  const result = parseProject(form())
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.value.title, "Ojo de roya")
  assert.deepEqual(result.value.topics, ["agro"])
  assert.deepEqual(result.value.models, ["Modelo local", "YOLO"])
  assert.deepEqual(result.value.stack, ["Python"])
  assert.equal(result.value.repo_url, "https://github.com/ejemplo/roya")
  assert.equal(result.value.demo_url, null)
  assert.equal(result.value.cover_path, undefined)
})

test("la portada solo viaja si hay una", () => {
  const result = parseProject(form({ cover_path: "abc/def.jpg" }))
  assert.equal(result.ok && result.value.cover_path, "abc/def.jpg")
})

test("temas vacíos o fuera de la lista", () => {
  assert.equal(fail(parseProject(form({ topic: [] }))).topics, "Elegí de 1 a 3 temas de la lista.")
  assert.ok(fail(parseProject(form({ topic: ["hardware"] }))).topics)
  assert.ok(fail(parseProject(form({ topic: ["agro", "hardware"] }))).topics)
})

test("hasta tres temas, sin repetidos", () => {
  assert.equal(parseProject(form({ topic: ["agro", "salud", "pymes"] })).ok, true)
  assert.ok(fail(parseProject(form({ topic: ["agro", "salud", "pymes", "robots"] }))).topics)
  const dup = parseProject(form({ topic: ["agro", "agro"] }))
  assert.equal(dup.ok && dup.value.topics.length, 1)
})

test("falta el título o es muy largo", () => {
  assert.ok(fail(parseProject(form({ title: " " }))).title)
  assert.ok(fail(parseProject(form({ title: "x".repeat(81) }))).title)
})

test("línea vacía o de más de 120", () => {
  assert.ok(fail(parseProject(form({ one_liner: "" }))).one_liner)
  assert.ok(fail(parseProject(form({ one_liner: "x".repeat(121) }))).one_liner)
})

test("problema demasiado corto o largo", () => {
  assert.ok(fail(parseProject(form({ problem: "muy corto" }))).problem)
  assert.ok(fail(parseProject(form({ problem: "x".repeat(801) }))).problem)
})

test("etapa desconocida", () => {
  assert.ok(fail(parseProject(form({ stage: "listo" }))).stage)
})

test("sin ningún link", () => {
  assert.ok(fail(parseProject(form({ repo_url: "" }))).links)
})

test("link http y javascript: se rechazan", () => {
  assert.ok(fail(parseProject(form({ repo_url: "http://github.com/x/y" }))).repo_url)
  assert.ok(fail(parseProject(form({ demo_url: "javascript:alert(1)" }))).demo_url)
})

test("video que no es YouTube", () => {
  assert.ok(fail(parseProject(form({ video_url: "https://vimeo.com/1" }))).video_url)
  assert.equal(parseProject(form({ video_url: "https://youtu.be/abc" })).ok, true)
})

test("modelos y stack con demasiados items", () => {
  assert.ok(fail(parseProject(form({ models: "a,b,c,d,e,f,g,h,i" }))).models)
  assert.ok(fail(parseProject(form({ stack: "x".repeat(31) }))).stack)
})

test("parseNeeds: caso feliz recorta y ignora filas vacías", () => {
  const result = parseNeeds([
    { title: "  Alguien de diseño ", detail: " Para el logo " },
    { title: "", detail: "" },
    { title: "Mentoría", detail: "" },
  ])
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.deepEqual(result.value, [
    { title: "Alguien de diseño", detail: "Para el logo" },
    { title: "Mentoría", detail: null },
  ])
})

test("parseNeeds: seis es demasiado, cinco está bien", () => {
  const row = (n: number) => ({ title: `Necesidad ${n}`, detail: "" })
  assert.equal(parseNeeds([1, 2, 3, 4, 5].map(row)).ok, true)
  const six = parseNeeds([1, 2, 3, 4, 5, 6].map(row))
  assert.equal(six.ok, false)
})

test("parseNeeds: al editar conserva id y estado, y solo cuenta las abiertas", () => {
  const id = "11111111-1111-1111-1111-111111111111"
  const rows = [1, 2, 3, 4, 5].map((n) => ({ title: `Abierta ${n}`, detail: "", status: "open" }))
  const withResolved = parseNeeds([...rows, { id, title: "Ya resuelta", detail: "", status: "resolved" }])
  assert.equal(withResolved.ok, true)
  if (withResolved.ok) assert.deepEqual(withResolved.value[5], { id, title: "Ya resuelta", detail: null, status: "resolved" })
  assert.equal(parseNeeds([...rows, { title: "Una más", detail: "", status: "open" }]).ok, false)
})

test("parseNeeds: título de 2 caracteres o de más de 80, detalle de más de 200", () => {
  assert.equal(parseNeeds([{ title: "ab", detail: "" }]).ok, false)
  assert.equal(parseNeeds([{ title: "x".repeat(81), detail: "" }]).ok, false)
  assert.equal(parseNeeds([{ title: "abc", detail: "x".repeat(201) }]).ok, false)
  assert.equal(parseNeeds([{ title: "abc", detail: "x".repeat(200) }]).ok, true)
})

test("parseNeeds: detalle sin título es un error", () => {
  assert.equal(parseNeeds([{ title: "", detail: "algo" }]).ok, false)
})

test("parseNeeds: vacío es válido (sin búsquedas)", () => {
  const result = parseNeeds([])
  assert.equal(result.ok && result.value.length, 0)
})

test("splitList recorta, quita vacíos y duplicados sin distinguir mayúsculas", () => {
  assert.deepEqual(splitList(" a, b ,, A ,c"), ["a", "b", "c"])
})

test("splitList rechaza más de 8 o items largos", () => {
  assert.equal(splitList("a,b,c,d,e,f,g,h,i"), null)
  assert.equal(splitList("x".repeat(31)), null)
})

test("helpers de URL", () => {
  assert.equal(isHttpsUrl("https://x.co/a"), true)
  assert.equal(isHttpsUrl("https://x.co/a b"), false)
  assert.equal(isYouTubeUrl("https://youtu.be/abc"), true)
  assert.equal(isYouTubeUrl("https://www.youtube.com/watch?v=abc"), true)
  assert.equal(isYouTubeUrl("https://youtube.com.evil.co/watch"), false)
  assert.equal(classifyLink("https://github.com/x"), "github")
  assert.equal(classifyLink("https://gt.linkedin.com/in/x"), "linkedin")
  assert.equal(classifyLink("https://yeffrimic.github.io/hermes"), "website")
})

test("NEED_OPEN y NEED_RESOLVED son los valores de NEED_STATUS", () => {
  assert.equal(NEED_OPEN, NEED_STATUS.open)
  assert.equal(NEED_RESOLVED, NEED_STATUS.resolved)
})
