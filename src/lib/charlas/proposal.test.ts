import assert from "node:assert/strict"
import { test } from "node:test"
import { checkStep, isEmailOrWhatsApp, parseProposal, type ProposalInput } from "./proposal.ts"

const ALLOWED = ["2026-12-08", "2027-01-05", "2027-01-12"]

function input(over: Partial<ProposalInput> = {}): ProposalInput {
  return {
    title: "  Agentes   por WhatsApp ",
    takeaways: ["Armar un agente", " ", "Medir respuestas"],
    level: "construye",
    format: "demo",
    name: " Ana  López ",
    role: "",
    bio: "Construyo bots para cooperativas desde Xela.",
    link: "https://www.linkedin.com/in/ana",
    prev: "",
    dates: ["2027-01-05", "2026-12-08", "2027-01-05"],
    contact: "+502 5555 5555",
    consent: true,
    photo: { type: "image/jpeg", size: 120_000 },
    ...over,
  }
}

test("parseProposal limpia y ordena lo que se guarda", () => {
  const r = parseProposal(input(), ALLOWED)
  assert.equal(r.ok, true)
  if (!r.ok) return
  assert.equal(r.data.title, "Agentes por WhatsApp")
  assert.deepEqual(r.data.takeaways, ["Armar un agente", "Medir respuestas"])
  assert.equal(r.data.speaker_name, "Ana López")
  assert.equal(r.data.speaker_role, null)
  assert.equal(r.data.previous_talk_url, null)
  assert.deepEqual(r.data.dates, ["2026-12-08", "2027-01-05"])
})

test("cada paso devuelve el primer campo con problema", () => {
  assert.equal(checkStep(0, input({ title: "abc" }))?.field, "title")
  assert.equal(checkStep(0, input({ takeaways: ["", ""] }))?.field, "takeaways")
  assert.equal(checkStep(0, input({ level: "" }))?.field, "level")
  assert.equal(checkStep(0, input({ format: "taller" }))?.field, "format")
  assert.equal(checkStep(1, input({ photo: null }))?.field, "photo")
  assert.equal(checkStep(1, input({ photo: { type: "image/gif", size: 10 } }))?.field, "photo")
  assert.equal(checkStep(1, input({ photo: { type: "image/png", size: 5_000_000 } }))?.field, "photo")
  assert.equal(checkStep(1, input({ bio: "corta" }))?.field, "bio")
  assert.equal(checkStep(1, input({ link: "http://inseguro.com" }))?.field, "link")
  assert.equal(checkStep(1, input({ prev: "youtube.com/x" }))?.field, "prev")
  assert.equal(checkStep(2, input({ dates: [] }))?.field, "dates")
  assert.equal(checkStep(2, input({ contact: "ana" }))?.field, "contact")
  assert.equal(checkStep(2, input({ consent: false }))?.field, "consent")
  assert.equal(checkStep(0, input()), null)
})

test("las fechas tienen que estar entre los martes libres", () => {
  const r = parseProposal(input({ dates: ["2026-12-15"] }), ALLOWED)
  assert.equal(r.ok, false)
  if (!r.ok) assert.equal(r.field, "dates")
  // Sin lista (en el navegador antes de enviar) no se compara.
  assert.equal(checkStep(2, input({ dates: ["2026-12-15"] })), null)
})

test("contacto: correo o número de WhatsApp", () => {
  assert.equal(isEmailOrWhatsApp("ana@example.com"), true)
  assert.equal(isEmailOrWhatsApp("+502 5555-5555"), true)
  assert.equal(isEmailOrWhatsApp("55555555"), true)
  assert.equal(isEmailOrWhatsApp("ana@"), false)
  assert.equal(isEmailOrWhatsApp("1234"), false)
})
