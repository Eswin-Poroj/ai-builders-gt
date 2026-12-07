// Corre con: npm test (node --test con tipos removidos; sin dependencias).
import assert from "node:assert/strict"
import { test } from "node:test"
import {
  classifyLink,
  isHttpsUrl,
  isYouTubeUrl,
  parseSubmission,
  splitList,
  draftToFormData,
  projectStepError,
  type ProjectDraft,
} from "./validate.ts"

type Fields = Record<string, string | string[]>

function form(overrides: Fields = {}): FormData {
  const base: Fields = {
    title: "Ojo de roya",
    one_liner: "Detecta roya en hojas de café con una foto",
    problem: "Los caficultores pierden cosecha porque detectan la roya tarde.",
    stage: "prototipo",
    categories: ["rural-agricola"],
    models: "Modelo local, YOLO",
    stack: "Python",
    repo_url: "https://github.com/ejemplo/roya",
    demo_url: "",
    video_url: "",
    press_url: "",
    member_name: ["Marta Ejemplo"],
    member_role: ["Visión"],
    member_headline: ["Agrónoma y dev"],
    member_link: ["https://www.linkedin.com/in/marta"],
    contact: "marta@example.com",
    consent_publish: "on",
    consent_team: "on",
    website: "",
  }
  const fields = { ...base, ...overrides }
  const data = new FormData()
  for (const [key, value] of Object.entries(fields)) {
    for (const item of Array.isArray(value) ? value : [value]) data.append(key, item)
  }
  return data
}

function fail(result: ReturnType<typeof parseSubmission>) {
  assert.equal(result.ok, false)
  if (result.ok) throw new Error("unreachable")
  return result
}

test("caso feliz arma el payload de la RPC", () => {
  const result = parseSubmission(form())
  assert.equal(result.ok, true)
  if (!result.ok) return
  assert.equal(result.data.project.title, "Ojo de roya")
  assert.deepEqual(result.data.project.models, ["Modelo local", "YOLO"])
  assert.equal(result.data.project.repo_url, "https://github.com/ejemplo/roya")
  assert.equal(result.data.project.demo_url, null)
  assert.deepEqual(result.data.team, [
    {
      name: "Marta Ejemplo",
      role: "Visión",
      headline: "Agrónoma y dev",
      links: { linkedin: "https://www.linkedin.com/in/marta" },
    },
  ])
  assert.equal(result.data.contact, "marta@example.com")
})

test("honeypot lleno se rechaza sin decir por qué", () => {
  const result = fail(parseSubmission(form({ website: "http://spam.example" })))
  assert.equal(result.field, undefined)
})

test("falta el título", () => {
  assert.equal(fail(parseSubmission(form({ title: " " }))).field, "title")
})

test("problema demasiado corto", () => {
  assert.equal(fail(parseSubmission(form({ problem: "corto" }))).field, "problem")
})

test("sin ningún link", () => {
  assert.equal(fail(parseSubmission(form({ repo_url: "" }))).field, "links")
})

test("link http se rechaza", () => {
  assert.equal(fail(parseSubmission(form({ repo_url: "http://github.com/x" }))).field, "repo_url")
})

test("javascript: se rechaza", () => {
  assert.equal(fail(parseSubmission(form({ demo_url: "javascript:alert(1)" }))).field, "demo_url")
})

test("video que no es YouTube", () => {
  assert.equal(fail(parseSubmission(form({ video_url: "https://vimeo.com/1" }))).field, "video_url")
})

test("categoría desconocida o ninguna", () => {
  assert.equal(fail(parseSubmission(form({ categories: ["deportes"] }))).field, "categories")
  assert.equal(fail(parseSubmission(form({ categories: [] }))).field, "categories")
})

test("etapa desconocida", () => {
  assert.equal(fail(parseSubmission(form({ stage: "listo" }))).field, "stage")
})

test("seis personas es demasiado", () => {
  const six = Array.from({ length: 6 }, (_, i) => `Persona ${i + 1}`)
  const blank = six.map(() => "")
  const result = fail(
    parseSubmission(
      form({ member_name: six, member_role: blank, member_headline: blank, member_link: blank }),
    ),
  )
  assert.equal(result.field, "team")
})

test("filas vacías del equipo se ignoran", () => {
  const result = parseSubmission(
    form({
      member_name: ["Marta Ejemplo", " "],
      member_role: ["", ""],
      member_headline: ["", ""],
      member_link: ["", ""],
    }),
  )
  assert.equal(result.ok, true)
  if (result.ok) assert.equal(result.data.team.length, 1)
})

test("persona con link pero sin nombre", () => {
  const result = fail(
    parseSubmission(
      form({
        member_name: ["Marta Ejemplo", ""],
        member_role: ["", ""],
        member_headline: ["", ""],
        member_link: ["", "https://github.com/alguien"],
      }),
    ),
  )
  assert.equal(result.field, "member_name-1")
})

test("contacto inválido", () => {
  assert.equal(fail(parseSubmission(form({ contact: "hola" }))).field, "contact")
  assert.equal(parseSubmission(form({ contact: "+502 5555-1234" })).ok, true)
})

test("consentimientos obligatorios", () => {
  assert.equal(fail(parseSubmission(form({ consent_team: "" }))).field, "consent")
})

test("splitList recorta, quita vacíos y duplicados sin distinguir mayúsculas", () => {
  assert.deepEqual(splitList(" Claude, ,GPT-4o ,claude"), ["Claude", "GPT-4o"])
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

const DRAFT: ProjectDraft = {
  title: "Hermes",
  line: "Robot humanoide con IA para enseñar robótica",
  categories: ["salud-educacion"],
  stage: "prototipo",
  problem: "Los colegios no tienen cómo enseñar robótica con algo que se mueva y hable.",
  models: ["Claude", "Whisper"],
  stack: "Python, Arduino",
  links: { repo: "https://github.com/yeffri/hermes", demo: "", video: "", press: "" },
  team: [{ name: "Yeffri Salazar", role: "Hardware", link: "https://www.linkedin.com/in/yeffrimic" }, { name: "", role: "", link: "" }],
  contact: "yeffri@example.com",
  consentPublish: true,
  consentTeam: true,
}

test("los pasos aceptan un borrador completo y parseSubmission también", () => {
  for (let step = 0; step < 4; step++) assert.equal(projectStepError(step, DRAFT), null, `paso ${step}`)
  const parsed = parseSubmission(draftToFormData(DRAFT))
  assert.equal(parsed.ok, true)
  if (parsed.ok) {
    assert.deepEqual(parsed.data.project.models, ["Claude", "Whisper"])
    assert.equal(parsed.data.team.length, 1)
    assert.deepEqual(parsed.data.team[0].links, { linkedin: "https://www.linkedin.com/in/yeffrimic" })
  }
})

test("cada paso marca su primer campo con problema", () => {
  assert.equal(projectStepError(0, { ...DRAFT, title: "H" })?.field, "title")
  assert.equal(projectStepError(0, { ...DRAFT, categories: [] })?.field, "categories")
  assert.equal(projectStepError(1, { ...DRAFT, problem: "corto" })?.field, "problem")
  assert.equal(projectStepError(1, { ...DRAFT, models: Array(9).fill("x").map((x, i) => x + i) })?.field, "models")
  assert.equal(projectStepError(2, { ...DRAFT, links: { repo: "", demo: "", video: "", press: "" } })?.field, "links")
  assert.equal(projectStepError(2, { ...DRAFT, links: { ...DRAFT.links, video: "https://vimeo.com/1" } })?.field, "video_url")
  assert.equal(projectStepError(2, { ...DRAFT, team: [{ name: "", role: "Diseño", link: "" }] })?.field, "team-0")
  assert.equal(projectStepError(2, { ...DRAFT, team: [{ name: "", role: "", link: "" }] })?.field, "team")
  assert.equal(projectStepError(3, { ...DRAFT, contact: "nope" })?.field, "contact")
  assert.equal(projectStepError(3, { ...DRAFT, consentTeam: false })?.field, "consent")
})

test("lo que rechaza un paso también lo rechaza parseSubmission", () => {
  for (const bad of [
    { ...DRAFT, title: "H" },
    { ...DRAFT, problem: "corto" },
    { ...DRAFT, links: { repo: "http://x.com", demo: "", video: "", press: "" } },
    { ...DRAFT, contact: "nope" },
  ]) {
    assert.equal(parseSubmission(draftToFormData(bad)).ok, false)
  }
})
