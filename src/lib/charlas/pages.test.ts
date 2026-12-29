// Corre con: npm test
import assert from "node:assert/strict"
import { test } from "node:test"
import {
  CHARLAS_PATH,
  findTalkBySlug,
  joinNames,
  neighbors,
  talkPath,
  talkRecording,
  talkSlug,
  weekdayName,
  youTubeId,
} from "./pages.ts"

type T = { uid: string; dateKey: string; topic: string; recording: string }
const talk = (dateKey: string, topic: string, recording = ""): T => ({ uid: dateKey, dateKey, topic, recording })

test("talkSlug: fecha y tema sin tildes ni signos", () => {
  assert.equal(talkSlug(talk("2026-10-27", "¿Por qué la IA acierta… y por qué se equivoca?")), "2026-10-27-por-que-la-ia-acierta-y-por-que-se-equivoca")
  assert.equal(talkPath(talk("2026-11-10", "RAG en producción")), `${CHARLAS_PATH}/2026-11-10-rag-en-produccion`)
})

test("talkSlug: un tema muy largo se corta en una palabra, y uno vacío deja solo la fecha", () => {
  const slug = talkSlug(talk("2027-01-05", "Robots que se construyen solos, del filamento a un cerebro que decide y mucho más todavía"))
  assert.ok(slug.length <= 10 + 1 + 60, slug)
  assert.ok(!slug.endsWith("-"))
  assert.ok("robots-que-se-construyen-solos-del-filamento-a-un-cerebro-que-decide".startsWith(slug.slice(11)))
  assert.equal(talkSlug(talk("2027-01-05", "¿?")), "2027-01-05")
})

test("findTalkBySlug: encuentra por la fecha y dice si el link está al día", () => {
  const talks = [talk("2026-11-03", "Agentes"), talk("2026-11-10", "RAG en producción")]
  assert.deepEqual(findTalkBySlug(talks, "2026-11-10-rag-en-produccion"), { talk: talks[1], canonical: true })
  // El tema cambió en Luma: el link viejo sigue funcionando y redirige.
  assert.deepEqual(findTalkBySlug(talks, "2026-11-10-rag"), { talk: talks[1], canonical: false })
  assert.deepEqual(findTalkBySlug(talks, "2026-11-10"), { talk: talks[1], canonical: false })
  assert.equal(findTalkBySlug(talks, "2026-11-17-otra"), null)
  assert.equal(findTalkBySlug(talks, "2026-11-100"), null)
  assert.equal(findTalkBySlug(talks, "rag-en-produccion"), null)
})

test("youTubeId: watch, youtu.be, live y embed; nada más", () => {
  assert.equal(youTubeId("https://www.youtube.com/watch?v=_Y1rS3lDpDE"), "_Y1rS3lDpDE")
  assert.equal(youTubeId("https://youtube.com/watch?t=3&v=G0CYc40BWK4"), "G0CYc40BWK4")
  assert.equal(youTubeId("https://youtu.be/b6bY0bTZ8AQ?si=x"), "b6bY0bTZ8AQ")
  assert.equal(youTubeId("https://www.youtube.com/live/gXzQXcZhrQw"), "gXzQXcZhrQw")
  assert.equal(youTubeId("https://www.youtube-nocookie.com/embed/F9QWZ7SRf8U"), "F9QWZ7SRf8U")
  assert.equal(youTubeId("https://www.youtube.com/@AIBuildersGT"), "")
  assert.equal(youTubeId("https://evil.com/watch?v=_Y1rS3lDpDE"), "")
  assert.equal(youTubeId(""), "")
})

test("talkRecording: la de Luma gana, si no la del panel", () => {
  assert.equal(talkRecording(talk("2026-11-10", "x", "https://youtu.be/aaaaaaa"), { "2026-11-10": "https://youtu.be/bbbbbbb" }), "https://youtu.be/aaaaaaa")
  assert.equal(talkRecording(talk("2026-11-10", "x"), { "2026-11-10": "https://youtu.be/bbbbbbb" }), "https://youtu.be/bbbbbbb")
  assert.equal(talkRecording(talk("2026-11-10", "x"), {}), "")
})

test("neighbors: la charla anterior y la siguiente por fecha", () => {
  const talks = [talk("2026-11-10", "c"), talk("2026-10-27", "a"), talk("2026-11-03", "b")]
  assert.deepEqual(neighbors(talks, talks[2]), { prev: talks[1], next: talks[0] })
  assert.deepEqual(neighbors(talks, talks[1]), { prev: null, next: talks[2] })
  assert.deepEqual(neighbors(talks, talks[0]), { prev: talks[2], next: null })
})

test("joinNames: uno, dos o más", () => {
  assert.equal(joinNames(["Ana"]), "Ana")
  assert.equal(joinNames(["Ana", "Luis"]), "Ana y Luis")
  assert.equal(joinNames(["Ana", "Luis", "Sofi"]), "Ana, Luis y Sofi")
  assert.equal(joinNames([]), "")
})

test("weekdayName: el día de la semana de la fecha, sin depender de la zona del servidor", () => {
  assert.equal(weekdayName("2026-11-10"), "martes")
  assert.equal(weekdayName("2027-01-05"), "martes")
  assert.equal(weekdayName("2026-12-31"), "jueves")
})
