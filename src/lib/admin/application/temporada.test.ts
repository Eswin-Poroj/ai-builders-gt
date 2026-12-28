import assert from "node:assert/strict"
import { test } from "node:test"
import { ADMIN_ERROR, PROFILE_MODE, TALK_STATUS } from "../domain/constants.ts"
import { fail, ok } from "../domain/result.ts"
import type { TalkProposal } from "../domain/types.ts"
import type { LumaPort, SpeakerPhotoPort, TalkProposalPort, TalkSeasonPort } from "./ports.ts"
import { createSpeakerProfile, getSeason, scheduleTalk } from "./temporada.ts"

const TODAY = "2026-12-28"
const SEASON = { reserved: [], breaks: [] }

function memorySeason() {
  const calls: unknown[][] = []
  const port: TalkSeasonPort = {
    async schedule(id, date) {
      calls.push(["schedule", id, date])
      if (id === "taken") return fail(ADMIN_ERROR.conflict)
      return ok({ actionId: "a1", scheduledOn: date })
    },
    async speakerProfile(input) {
      calls.push(["profile", input])
      return ok({ actionId: "a2", handle: input.handle, created: input.mode === PROFILE_MODE.create, claimed: false })
    },
  }
  return { port, calls }
}

function memoryPhotos(result: string | null) {
  const calls: unknown[][] = []
  const port: SpeakerPhotoPort = {
    async copy(photoPath, handle) {
      calls.push([photoPath, handle])
      return result
    },
  }
  return { port, calls }
}

test("scheduleTalk: valida la fecha antes de llamar a la base", async () => {
  const season = memorySeason()
  assert.deepEqual(await scheduleTalk({ season: season.port }, { id: "t1", date: "2027-01-06", today: TODAY }), fail(ADMIN_ERROR.validation))
  assert.deepEqual(await scheduleTalk({ season: season.port }, { id: " ", date: "2027-01-05", today: TODAY }), fail(ADMIN_ERROR.validation))
  assert.equal(season.calls.length, 0)
  assert.deepEqual(await scheduleTalk({ season: season.port }, { id: "t1", date: "2027-01-05", today: TODAY }), ok({ scheduledOn: "2027-01-05" }))
  assert.deepEqual(await scheduleTalk({ season: season.port }, { id: "t1", date: "", today: TODAY }), ok({ scheduledOn: null }))
  assert.deepEqual(season.calls, [["schedule", "t1", "2027-01-05"], ["schedule", "t1", null]])
})

test("scheduleTalk: el conflicto de la base pasa tal cual", async () => {
  const season = memorySeason()
  assert.deepEqual(await scheduleTalk({ season: season.port }, { id: "taken", date: "2027-01-05", today: TODAY }), fail(ADMIN_ERROR.conflict))
})

test("createSpeakerProfile: copia la foto y crea el perfil", async () => {
  const season = memorySeason()
  const photos = memoryPhotos("speakers/andrea-tzoc.jpg")
  const result = await createSpeakerProfile(
    { season: season.port, photos: photos.port },
    { id: "t1", handle: " Andrea-Tzoc ", mode: "create", photoPath: "p/andrea.jpg", speakerName: "Andrea Tzoc" },
  )
  assert.deepEqual(result, ok({ handle: "andrea-tzoc", created: true, claimed: false, photoMissing: false }))
  assert.deepEqual(photos.calls, [["p/andrea.jpg", "andrea-tzoc"]])
  assert.deepEqual(season.calls, [["profile", { id: "t1", handle: "andrea-tzoc", mode: "create", avatarPath: "speakers/andrea-tzoc.jpg", speakerKey: "andrea-tzoc" }]])
})

test("createSpeakerProfile: si la foto no se copia, el perfil sale sin foto y lo dice", async () => {
  const season = memorySeason()
  const result = await createSpeakerProfile(
    { season: season.port, photos: memoryPhotos(null).port },
    { id: "t1", handle: "andrea-tzoc", mode: "create", photoPath: "p/andrea.jpg", speakerName: "Andrea Tzoc" },
  )
  assert.deepEqual(result, ok({ handle: "andrea-tzoc", created: true, claimed: false, photoMissing: true }))
  assert.equal((season.calls[0][1] as { avatarPath: unknown }).avatarPath, null)
})

test("createSpeakerProfile: ligar no toca la foto", async () => {
  const season = memorySeason()
  const photos = memoryPhotos("speakers/x.jpg")
  const result = await createSpeakerProfile(
    { season: season.port, photos: photos.port },
    { id: "t1", handle: "rocio", mode: "link", photoPath: "p/rocio.jpg", speakerName: "Rocío Magaña" },
  )
  assert.deepEqual(result, ok({ handle: "rocio", created: false, claimed: false, photoMissing: false }))
  assert.equal(photos.calls.length, 0)
  // El usuario es "rocio", pero sus charlas en Luma salen como "Rocío Magaña".
  assert.equal((season.calls[0][1] as { speakerKey: unknown }).speakerKey, "rocio-magana")
})

test("createSpeakerProfile: usuario o modo inválidos no llegan a la base", async () => {
  const season = memorySeason()
  const photos = memoryPhotos("speakers/x.jpg")
  const ports = { season: season.port, photos: photos.port }
  assert.deepEqual(await createSpeakerProfile(ports, { id: "t1", handle: "Andrea Tzoc", mode: "create", photoPath: null, speakerName: "Andrea" }), fail(ADMIN_ERROR.validation))
  assert.deepEqual(await createSpeakerProfile(ports, { id: "t1", handle: "andrea", mode: "borrar", photoPath: null, speakerName: "Andrea" }), fail(ADMIN_ERROR.validation))
  assert.equal(season.calls.length + photos.calls.length, 0)
})

const proposal = (id: string, scheduledOn: string | null): TalkProposal => ({
  id,
  title: `Charla ${id}`,
  takeaways: [],
  level: "construye",
  format: "charla",
  speakerName: `Speaker ${id}`,
  speakerRole: null,
  bio: "bio",
  profileUrl: null,
  previousTalkUrl: null,
  photoPath: null,
  preferredDates: [],
  contact: "x@example.com",
  notes: null,
  createdAt: "2026-12-20T00:00:00Z",
  status: TALK_STATUS.aceptada,
  scheduledOn,
  builderHandle: null,
})

test("getSeason: junta Luma, las aceptadas con fecha y la temporada", async () => {
  const listed: string[] = []
  const talks: TalkProposalPort = {
    async list(status) {
      listed.push(status)
      return ok([proposal("p1", "2027-01-05"), proposal("p2", null)])
    },
    async decide() {
      return fail(ADMIN_ERROR.unavailable)
    },
  }
  const luma: LumaPort = { talks: async () => [] }
  const result = await getSeason({ talks, luma }, { today: TODAY, season: SEASON })
  assert.ok(result.ok)
  assert.deepEqual(listed, [TALK_STATUS.aceptada])
  assert.deepEqual(result.value.calendar.find((slot) => slot.dateKey === "2027-01-05"), {
    kind: "scheduled",
    dateKey: "2027-01-05",
    proposalId: "p1",
    title: "Charla p1",
    speakerName: "Speaker p1",
  })
  assert.deepEqual(result.value.unscheduled.map((p) => p.id), ["p2"])
})

test("getSeason: si la base falla, falla", async () => {
  const talks: TalkProposalPort = { list: async () => fail(ADMIN_ERROR.forbidden), decide: async () => fail(ADMIN_ERROR.forbidden) }
  const result = await getSeason({ talks, luma: { talks: async () => [] } }, { today: TODAY, season: SEASON })
  assert.deepEqual(result, fail(ADMIN_ERROR.forbidden))
})
