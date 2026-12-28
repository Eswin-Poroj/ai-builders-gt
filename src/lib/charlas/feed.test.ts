// Corre con: npm test (node --test con tipos removidos; sin dependencias).
import assert from "node:assert/strict"
import { test } from "node:test"
import {
  buildStrip,
  dayLabel,
  findYouTubeUrl,
  gtDateKey,
  gtTimeLabel,
  longDateLabel,
  nextTuesday,
  openTuesdays,
  parseIcs,
  parseTalkTitle,
  pastSpeakers,
  speakerSlug,
  talksFromEvents,
  type SeasonConfig,
} from "./feed.ts"

// Forma del feed de Luma (api.lu.ma/ics/get?entity=calendar&id=…): UTC, URL
// del evento dentro de DESCRIPTION, líneas largas plegadas con espacio.
const ICS = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-CALNAME:AI Builders GT",
  "BEGIN:VEVENT",
  "UID:evt-1@lu.ma",
  "DTSTART:20261202T000000Z",
  "DTEND:20261202T010000Z",
  "SUMMARY:Builders en Vivo: ¿Qué oportunidades puede haber dentro de una caja?",
  "  con Rocio Magaña",
  "DESCRIPTION:Get up-to-date information at: https://luma.com/vnoixew1\\n\\nH",
  " osted by Eswin Poroj",
  "LOCATION:https://luma.com/event/evt-OFeZZnb9CA1yVCH",
  "STATUS:TENTATIVE",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:evt-2@lu.ma",
  "DTSTART:20261104T020000Z",
  "SUMMARY:Builders en Vivo: Harness Engineering ABC con KAgent\\, ADK y AWS Bedrock con Jossemar Cordero",
  "DESCRIPTION:Get up-to-date information at: https://luma.com/6f3qrdql",
  "LOCATION:https://luma.com/event/evt-mJ7vrxO4VlRQocl",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:evt-3@lu.ma",
  "DTSTART:20261021T200000Z",
  "SUMMARY:Co-work en Xela: traé tu proyecto y construilo con IA",
  "DESCRIPTION:Get up-to-date information at: https://luma.com/v1cwis45",
  "LOCATION:Sucrér coffee experience\\, Quetzaltenango\\, Guatemala",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:evt-4@lu.ma",
  "DTSTART:20261209T000000Z",
  "SUMMARY:Builders en Vivo: Cancelada con Nadie",
  "STATUS:CANCELLED",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n")

const SEASON: SeasonConfig = {
  reserved: [{ date: "2026-12-15", label: "Cierre de temporada" }],
  breaks: [{ from: "2026-12-16", to: "2027-01-04", label: "Volvemos el 5 de enero" }],
}

test("parseIcs lee eventos, despliega líneas y saca el link del evento", () => {
  const events = parseIcs(ICS)
  assert.equal(events.length, 3, "la cancelada no entra")
  const rocio = events[0]
  assert.equal(
    rocio.summary,
    "Builders en Vivo: ¿Qué oportunidades puede haber dentro de una caja? con Rocio Magaña",
  )
  assert.equal(rocio.url, "https://luma.com/vnoixew1")
  assert.equal(rocio.start.toISOString(), "2026-12-02T00:00:00.000Z")
  assert.match(rocio.description, /Hosted by Eswin Poroj/)
  assert.equal(events[2].location, "Sucrér coffee experience, Quetzaltenango, Guatemala")
})

test("parseTalkTitle separa tema y speakers por el último ' con '", () => {
  assert.deepEqual(
    parseTalkTitle("Builders en Vivo: Harness Engineering ABC con KAgent, ADK y AWS Bedrock con Jossemar Cordero"),
    { topic: "Harness Engineering ABC con KAgent, ADK y AWS Bedrock", speakers: ["Jossemar Cordero"] },
  )
  assert.deepEqual(parseTalkTitle("Builders en vivo: Agentes con Ana López y Luis Pérez"), {
    topic: "Agentes",
    speakers: ["Ana López", "Luis Pérez"],
  })
  assert.deepEqual(parseTalkTitle("Builders en Vivo: RAG con Ana, Luis y Sofi")?.speakers, ["Ana", "Luis", "Sofi"])
  assert.equal(parseTalkTitle("Co-work en Xela: traé tu proyecto y construilo con IA"), null)
  assert.equal(parseTalkTitle("Builders en Vivo: Sin speaker"), null)
  assert.equal(parseTalkTitle("Builders en Vivo con Marvin: tema viejo"), null)
})

test("fechas y horas en hora de Guatemala", () => {
  const d = new Date("2026-12-02T00:00:00Z")
  assert.equal(gtDateKey(d), "2026-12-01")
  assert.equal(gtTimeLabel(d), "6:00 pm")
  assert.equal(gtTimeLabel(new Date("2026-11-04T02:00:00Z")), "8:00 pm")
  assert.equal(gtTimeLabel(new Date("2026-11-04T16:30:00Z")), "10:30 am")
  assert.deepEqual(dayLabel("2026-12-08"), { day: "8", month: "dic" })
  assert.equal(nextTuesday("2026-12-05"), "2026-12-08")
  assert.equal(nextTuesday("2026-12-08"), "2026-12-08")
})

test("talksFromEvents deja solo las charlas y las ordena", () => {
  const talks = talksFromEvents(parseIcs(ICS))
  assert.deepEqual(talks.map((t) => t.speakers[0]), ["Jossemar Cordero", "Rocio Magaña"])
  assert.equal(talks[0].dateKey, "2026-11-03")
})

test("buildStrip: libre, cierre, pausa, después las pasadas", () => {
  const talks = talksFromEvents(parseIcs(ICS))
  const now = new Date("2026-12-05T16:00:00Z")
  const strip = buildStrip(talks, now, SEASON, 3)
  assert.deepEqual(
    strip.map((i) => (i.kind === "talk" ? `talk:${i.talk.dateKey}:${i.upcoming}` : i.kind === "open" || i.kind === "reserved" ? `${i.kind}:${i.dateKey}` : i.kind)),
    ["open:2026-12-08", "reserved:2026-12-15", "break", "open:2027-01-05", "divider", "talk:2026-12-01:false", "talk:2026-11-03:false"],
  )
})

test("buildStrip: una charla publicada ocupa su martes", () => {
  const talks = talksFromEvents(
    parseIcs(ICS.replace("UID:evt-4@lu.ma", "UID:evt-5@lu.ma").replace("STATUS:CANCELLED", "STATUS:CONFIRMED").replace("Cancelada con Nadie", "Evals con Ana")),
  )
  const strip = buildStrip(talks, new Date("2026-12-05T16:00:00Z"), SEASON, 2)
  assert.equal(strip[0].kind, "talk")
  assert.equal(strip[0].kind === "talk" && strip[0].upcoming, true)
  assert.equal(strip[1].kind, "reserved")
})

test("buildStrip: el mismo martes de la charla sigue como próxima", () => {
  const talks = talksFromEvents(parseIcs(ICS))
  const strip = buildStrip(talks, new Date("2026-12-01T20:00:00Z"), SEASON, 1)
  assert.equal(strip[0].kind === "talk" && strip[0].talk.dateKey, "2026-12-01")
})

test("openTuesdays salta ocupados, reservados y la pausa", () => {
  const talks = talksFromEvents(parseIcs(ICS))
  assert.deepEqual(openTuesdays(talks, new Date("2026-12-05T16:00:00Z"), SEASON, 4), [
    "2026-12-08",
    "2027-01-05",
    "2027-01-12",
    "2027-01-19",
  ])
  // Un martes ya no se ofrece el mismo día.
  assert.equal(openTuesdays([], new Date("2026-12-08T15:00:00Z"), SEASON, 1)[0], "2027-01-05")
})

test("openTuesdays también salta los martes ya asignados en el panel", () => {
  assert.deepEqual(openTuesdays([], new Date("2026-12-28T16:00:00Z"), SEASON, 3, ["2027-01-12"]), [
    "2027-01-05",
    "2027-01-19",
    "2027-01-26",
  ])
})

test("speakerSlug quita tildes y espacios", () => {
  assert.equal(speakerSlug("Rocio Magaña"), "rocio-magana")
  assert.equal(speakerSlug(" Cristina Coutiño "), "cristina-coutino")
})

test("pastSpeakers junta a cada speaker una vez, solo con charlas pasadas", () => {
  const extra = ICS.replace("UID:evt-4@lu.ma", "UID:evt-6@lu.ma")
    .replace("STATUS:CANCELLED", "STATUS:CONFIRMED")
    .replace("Cancelada con Nadie", "Evals con Ana y Rocio Magaña")
  const talks = talksFromEvents(parseIcs(extra))
  const before = pastSpeakers(talks, new Date("2026-12-05T16:00:00Z"))
  assert.deepEqual(before.map((s) => s.slug), ["jossemar-cordero", "rocio-magana"])
  const after = pastSpeakers(talks, new Date("2026-12-10T16:00:00Z"))
  assert.deepEqual(after.map((s) => s.slug), ["jossemar-cordero", "rocio-magana", "ana"])
  assert.deepEqual(after[1].talks.map((t) => t.dateKey), ["2026-12-01", "2026-12-08"])
  assert.equal(longDateLabel("2026-11-10"), "10 de noviembre de 2026")
})

test("findYouTubeUrl saca la grabación de la descripción", () => {
  assert.equal(findYouTubeUrl("Grabación: https://youtu.be/b6bY0bTZ8AQ\nHosted by"), "https://youtu.be/b6bY0bTZ8AQ")
  assert.equal(findYouTubeUrl("ver https://www.youtube.com/watch?v=G0CYc40BWK4&t=3"), "https://www.youtube.com/watch?v=G0CYc40BWK4")
  assert.equal(findYouTubeUrl("https://luma.com/abc"), "")
  const talks = talksFromEvents(parseIcs(ICS.replace("H\r\n osted by", "Grabación: https://youtu.be/abc123XYZ\\nHosted by")))
  assert.equal(talks.find((t) => t.speakers[0] === "Rocio Magaña")?.recording, "https://youtu.be/abc123XYZ")
})
