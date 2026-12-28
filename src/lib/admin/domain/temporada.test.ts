import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import type { Talk } from "../../charlas/feed.ts"
import { ADMIN_ACTION, PROFILE_MODE, SCHEDULE_MAX_DAYS, SEASON_WEEKS, SPEAKER_DEFAULT_HEADLINE, isProfileMode } from "./constants.ts"
import { seasonCalendar, scheduleOptions } from "./season.ts"
import { validateTalkDate } from "./schedule.ts"
import { contactEmail, handleFromName, isHandle, lumaSpeakerKey, speakerAvatarPath } from "./speaker.ts"

const migration = readFileSync(new URL("../../../../supabase/migrations/20261230120000_admin_temporada.sql", import.meta.url), "utf8")

// Lunes 28 de diciembre de 2026.
const TODAY = "2026-12-28"

test("validateTalkDate: un martes desde hoy hasta un año", () => {
  assert.deepEqual(validateTalkDate("2027-01-05", TODAY), { ok: true, date: "2027-01-05" })
  assert.deepEqual(validateTalkDate(" 2027-01-26 ", TODAY), { ok: true, date: "2027-01-26" })
  assert.deepEqual(validateTalkDate("", TODAY), { ok: true, date: null })
  assert.deepEqual(validateTalkDate("2027-01-06", TODAY), { ok: false, reason: "not_tuesday" })
  assert.deepEqual(validateTalkDate("2026-12-22", TODAY), { ok: false, reason: "past" })
  assert.deepEqual(validateTalkDate("2028-01-04", TODAY), { ok: false, reason: "too_far" })
  assert.deepEqual(validateTalkDate("5 de enero", TODAY), { ok: false, reason: "format" })
  assert.deepEqual(validateTalkDate("2027-02-30", TODAY), { ok: false, reason: "format" })
})

test("validateTalkDate: hoy vale si es martes", () => {
  assert.deepEqual(validateTalkDate("2027-01-05", "2027-01-05"), { ok: true, date: "2027-01-05" })
})

test("handleFromName: el usuario que se propone a partir del nombre", () => {
  assert.equal(handleFromName("Andrea Tzoc"), "andrea-tzoc")
  assert.equal(handleFromName("  Rocío Magaña "), "rocio-magana")
  assert.equal(handleFromName("José Ángel Pérez-López"), "jose-angel-perez-lopez")
  assert.equal(handleFromName("Al"), "al-speaker")
  assert.equal(handleFromName("x".repeat(60)).length, 40)
  assert.ok(isHandle(handleFromName("María de los Ángeles Castañeda Quiñónez Batres")))
  assert.ok(!handleFromName("María de los Ángeles Castañeda Quiñónez Batres").endsWith("-"))
})

test("isHandle: el formato de builders.handle", () => {
  assert.ok(isHandle("andrea-tzoc"))
  assert.ok(!isHandle("Andrea Tzoc"))
  assert.ok(!isHandle("-andrea"))
  assert.ok(!isHandle("ab"))
  assert.ok(!isHandle("a".repeat(41)))
  assert.match(migration, /\^\[a-z0-9\]\[a-z0-9-\]\{1,38\}\[a-z0-9\]\$/)
})

test("contactEmail: solo cuando el contacto es un correo", () => {
  assert.equal(contactEmail("  Andrea@Example.com "), "andrea@example.com")
  assert.equal(contactEmail("+502 5555 5555"), null)
  assert.equal(contactEmail("@andrea en LinkedIn"), null)
  assert.equal(contactEmail("andrea@example"), null)
})

test("las constantes coinciden con la migración", () => {
  for (const mode of Object.values(PROFILE_MODE)) assert.ok(migration.includes(`'${mode}'`), mode)
  for (const action of [ADMIN_ACTION.talkSchedule, ADMIN_ACTION.talkUnschedule, ADMIN_ACTION.talkProfile]) {
    assert.ok(migration.includes(`'${action}'`), action)
  }
  assert.ok(migration.includes(`'${SPEAKER_DEFAULT_HEADLINE}'`))
  assert.ok(migration.includes(`v_today + ${SCHEDULE_MAX_DAYS}`))
  assert.equal(isProfileMode("link"), true)
  assert.equal(isProfileMode("borrar"), false)
})

const talk = (dateKey: string, topic: string, speakers: string[]): Talk => ({
  uid: topic,
  topic,
  speakers,
  start: new Date(`${dateKey}T19:00:00-06:00`),
  dateKey,
  url: `https://lu.ma/${topic}`,
  recording: "",
})

const SEASON = {
  reserved: [{ date: "2027-02-16", label: "Cierre de temporada" }],
  breaks: [{ from: "2026-12-16", to: "2027-01-04", label: "Pausa de fin de año" }],
}

test("seasonCalendar: cada martes dice qué tiene", () => {
  const calendar = seasonCalendar({
    today: TODAY,
    season: SEASON,
    talks: [talk("2027-01-12", "Agentes en producción", ["Eduardo Arévalo"]), talk("2026-12-08", "Pasada", ["Cristian"])],
    scheduled: [
      { id: "p1", dateKey: "2027-01-26", title: "Agentes que leen facturas", speakerName: "Andrea Tzoc" },
      { id: "p2", dateKey: "2027-01-12", title: "Ya en Luma", speakerName: "Eduardo Arévalo" },
    ],
  })
  assert.equal(calendar.length, SEASON_WEEKS)
  assert.equal(SEASON_WEEKS, 10)
  assert.deepEqual(calendar[0], { kind: "break", dateKey: "2026-12-29", label: "Pausa de fin de año" })
  assert.deepEqual(calendar[1], { kind: "open", dateKey: "2027-01-05" })
  assert.deepEqual(calendar[2], {
    kind: "luma",
    dateKey: "2027-01-12",
    topic: "Agentes en producción",
    speakers: ["Eduardo Arévalo"],
    url: "https://lu.ma/Agentes en producción",
    proposalId: "p2",
  })
  assert.deepEqual(calendar[3], { kind: "open", dateKey: "2027-01-19" })
  assert.deepEqual(calendar[4], {
    kind: "scheduled",
    dateKey: "2027-01-26",
    proposalId: "p1",
    title: "Agentes que leen facturas",
    speakerName: "Andrea Tzoc",
  })
  assert.deepEqual(calendar[7], { kind: "reserved", dateKey: "2027-02-16", label: "Cierre de temporada" })
  assert.equal(calendar.at(-1)?.dateKey, "2027-03-02")
})

test("seasonCalendar: los martes en pausa salen como pausa", () => {
  const calendar = seasonCalendar({ today: "2026-12-14", season: SEASON, talks: [], scheduled: [] })
  assert.deepEqual(calendar[0], { kind: "open", dateKey: "2026-12-15" })
  assert.deepEqual(calendar[1], { kind: "break", dateKey: "2026-12-22", label: "Pausa de fin de año" })
  assert.deepEqual(calendar[2], { kind: "break", dateKey: "2026-12-29", label: "Pausa de fin de año" })
  assert.deepEqual(calendar[3], { kind: "open", dateKey: "2027-01-05" })
})

test("scheduleOptions: los martes libres más el que ya tiene la charla", () => {
  const calendar = seasonCalendar({
    today: TODAY,
    season: SEASON,
    talks: [talk("2027-01-12", "Tema", ["Eduardo"])],
    scheduled: [{ id: "p1", dateKey: "2027-01-26", title: "Facturas", speakerName: "Andrea" }],
  })
  const free = scheduleOptions(calendar, null)
  assert.deepEqual(free.slice(0, 3), ["2027-01-05", "2027-01-19", "2027-02-02"])
  assert.ok(!free.includes("2027-01-12") && !free.includes("2027-01-26") && !free.includes("2027-02-16"))
  assert.deepEqual(scheduleOptions(calendar, "2027-01-26").slice(0, 3), ["2027-01-05", "2027-01-19", "2027-01-26"])
})

test("speakerAvatarPath: la ruta en builder-avatars que acepta la migración", () => {
  assert.equal(speakerAvatarPath("2026-12/abc-andrea.jpg", "andrea-tzoc"), "speakers/andrea-tzoc.jpg")
  assert.equal(speakerAvatarPath("2026-12/abc-andrea.JPEG", "andrea-tzoc"), "speakers/andrea-tzoc.jpg")
  assert.equal(speakerAvatarPath("x/y.webp", "luis"), "speakers/luis.webp")
  assert.equal(speakerAvatarPath("x/y.gif", "luis"), null)
  assert.match(migration, /\^speakers\/.*\(jpg\|png\|webp\)\$/)
})

test("lumaSpeakerKey: el nombre como lo lee Luma, o null si no da", () => {
  assert.equal(lumaSpeakerKey("Rocío Magaña"), "rocio-magana")
  assert.equal(lumaSpeakerKey("Al"), null)
  assert.equal(lumaSpeakerKey("  "), null)
  assert.ok(isHandle(lumaSpeakerKey("María de los Ángeles Castañeda Quiñónez Batres") ?? ""))
})
