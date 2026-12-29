import assert from "node:assert/strict"
import { test } from "node:test"
import { jsonLdHtml, profileJsonLd, talkPageJsonLd, talksJsonLd } from "./structured-data.ts"

const SITE = "https://www.aibuildersgt.com"

test("jsonLdHtml: lo que escribe la gente no puede cerrar el <script>", () => {
  const html = jsonLdHtml({ description: "</script><script>alert(1)</script> & <b>" })
  assert.ok(!html.includes("<"), html)
  assert.ok(!html.includes(">"), html)
  assert.deepEqual(JSON.parse(html), { description: "</script><script>alert(1)</script> & <b>" })
})

test("profileJsonLd: ProfilePage con la persona, su foto y sus redes", () => {
  const data = profileJsonLd({
    siteUrl: SITE,
    path: "/builders/rocio-magana",
    name: "Rocío Magaña",
    headline: "Founder",
    bio: "Construye con IA en Xela.",
    location: "Quetzaltenango",
    imageUrl: "/home/builders/rocio-magana.jpg",
    sameAs: ["https://www.linkedin.com/in/rocio", "http://inseguro.com", "https://github.com/rocio"],
    orgName: "AI Builders GT",
  })
  assert.equal(data["@type"], "ProfilePage")
  assert.equal(data.url, `${SITE}/builders/rocio-magana`)
  assert.deepEqual(data.mainEntity, {
    "@type": "Person",
    name: "Rocío Magaña",
    url: `${SITE}/builders/rocio-magana`,
    jobTitle: "Founder",
    description: "Construye con IA en Xela.",
    image: `${SITE}/home/builders/rocio-magana.jpg`,
    homeLocation: { "@type": "Place", name: "Quetzaltenango" },
    sameAs: ["https://www.linkedin.com/in/rocio", "https://github.com/rocio"],
    memberOf: { "@type": "Organization", "@id": `${SITE}#org`, name: "AI Builders GT" },
  })
})

test("profileJsonLd: sin datos opcionales no deja campos vacíos", () => {
  const data = profileJsonLd({ siteUrl: SITE, path: "/builders/ana", name: "Ana", orgName: "AI Builders GT" })
  assert.deepEqual(Object.keys(data.mainEntity).sort(), ["@type", "memberOf", "name", "url"])
  const remote = profileJsonLd({ siteUrl: SITE, path: "/builders/b", name: "B", orgName: "X", imageUrl: "https://cdn.example/b.jpg" })
  assert.equal(remote.mainEntity.image, "https://cdn.example/b.jpg")
})

const talk = (start: string, topic: string, speakers: string[], url = "https://lu.ma/abc") => ({
  topic,
  speakers,
  start: new Date(start),
  url,
})

test("talksJsonLd: solo las próximas, en línea y gratis, en orden", () => {
  const now = new Date("2026-12-29T12:00:00Z")
  const events = talksJsonLd({
    siteUrl: SITE,
    orgName: "AI Builders GT",
    seriesName: "Builders en Vivo",
    now,
    limit: 2,
    talks: [
      talk("2027-01-12T01:00:00Z", "Agentes en producción", ["Eduardo Arévalo"]),
      talk("2026-12-23T01:00:00Z", "Ya pasó", ["Marco"]),
      talk("2027-01-06T01:00:00Z", "Robots que se construyen solos", ["Yeffri Salazar"]),
      talk("2027-01-20T01:00:00Z", "Tercera", ["Ana"]),
    ],
  })
  assert.equal(events.length, 2)
  assert.deepEqual(events[0], {
    "@context": "https://schema.org",
    "@type": "Event",
    name: "Robots que se construyen solos",
    description: "Builders en Vivo: Robots que se construyen solos, con Yeffri Salazar.",
    startDate: "2027-01-06T01:00:00.000Z",
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    isAccessibleForFree: true,
    url: "https://lu.ma/abc",
    location: { "@type": "VirtualLocation", url: "https://lu.ma/abc" },
    organizer: { "@type": "Organization", "@id": `${SITE}#org`, name: "AI Builders GT", url: SITE },
    performer: [{ "@type": "Person", name: "Yeffri Salazar" }],
  })
  assert.equal(events[1].name, "Agentes en producción")
})

test("talksJsonLd: sin link de Luma no hay evento, y sin speakers no inventa uno", () => {
  const now = new Date("2026-12-29T12:00:00Z")
  const events = talksJsonLd({
    siteUrl: SITE,
    orgName: "X",
    seriesName: "S",
    now,
    talks: [talk("2027-01-06T01:00:00Z", "Sin link", ["A"], ""), talk("2027-01-13T01:00:00Z", "Sin speakers", [])],
  })
  assert.equal(events.length, 1)
  assert.equal(events[0].description, "S: Sin speakers.")
  assert.equal("performer" in events[0], false)
})

test("talkPageJsonLd: la charla como evento en línea, con su página y los perfiles", () => {
  const [event, video] = talkPageJsonLd({
    siteUrl: SITE,
    orgName: "AI Builders GT",
    seriesName: "Builders en Vivo",
    path: "/charlas/2026-11-10-rag",
    topic: "RAG en producción",
    speakers: [{ name: "Ana", profilePath: "/builders/ana" }, { name: "Luis" }],
    start: new Date("2026-11-11T00:00:00Z"),
    lumaUrl: "https://luma.com/abc",
    videoId: "",
  })
  assert.equal(video, undefined)
  assert.equal(event["@type"], "Event")
  assert.equal(event.url, `${SITE}/charlas/2026-11-10-rag`)
  assert.equal(event.startDate, "2026-11-11T00:00:00.000Z")
  assert.deepEqual(event.location, { "@type": "VirtualLocation", url: "https://luma.com/abc" })
  assert.deepEqual(event.performer, [
    { "@type": "Person", name: "Ana", url: `${SITE}/builders/ana` },
    { "@type": "Person", name: "Luis" },
  ])
})

test("talkPageJsonLd: con grabación agrega el video, y sin Luma la ubicación es la página", () => {
  const out = talkPageJsonLd({
    siteUrl: SITE,
    orgName: "AI Builders GT",
    seriesName: "Builders en Vivo",
    path: "/charlas/2026-11-10-rag",
    topic: "RAG en producción",
    speakers: [{ name: "Ana" }],
    start: new Date("2026-11-11T00:00:00Z"),
    lumaUrl: "",
    videoId: "b6bY0bTZ8AQ",
  })
  assert.equal(out.length, 2)
  assert.deepEqual(out[0].location, { "@type": "VirtualLocation", url: `${SITE}/charlas/2026-11-10-rag` })
  const video = out[1]
  assert.equal(video["@type"], "VideoObject")
  assert.equal(video.name, "RAG en producción")
  assert.equal(video.uploadDate, "2026-11-11T00:00:00.000Z")
  assert.equal(video.thumbnailUrl, "https://i.ytimg.com/vi/b6bY0bTZ8AQ/hqdefault.jpg")
  assert.equal(video.embedUrl, "https://www.youtube-nocookie.com/embed/b6bY0bTZ8AQ")
  assert.equal(video.contentUrl, "https://www.youtube.com/watch?v=b6bY0bTZ8AQ")
})
