import assert from "node:assert/strict"
import { test } from "node:test"
import {
  ADMIN_ERROR,
  MODERATION_TARGET,
  REPORT_OUTCOME,
  REPORT_RESOLUTION,
  TALK_DECISION,
  TALK_STATUS,
  type ReportOutcome,
  type TalkStatus,
} from "../domain/constants.ts"
import { fail, ok } from "../domain/result.ts"
import { nextReportOutcome, nextTalkStatus } from "../domain/transitions.ts"
import type { SearchResults } from "../domain/types.ts"
import { decideTalk } from "./decide-talk.ts"
import { moderate } from "./moderate.ts"
import type { HistoryPort, ModerationPort, ReportPort, TalkProposalPort } from "./ports.ts"
import { history, listReports, listTalks, search } from "./queries.ts"
import { resolveReport } from "./resolve-report.ts"

function memoryTalks(statuses: Record<string, TalkStatus>) {
  const calls: unknown[][] = []
  const port: TalkProposalPort = {
    async list(status) {
      calls.push(["list", status])
      return ok([])
    },
    async decide(id, decision, note) {
      calls.push(["decide", id, decision, note])
      const from = statuses[id]
      if (!from) return fail(ADMIN_ERROR.validation)
      const next = nextTalkStatus(from, decision)
      if (!next) return fail(ADMIN_ERROR.conflict)
      statuses[id] = next
      return ok({ actionId: "a1", status: next })
    },
  }
  return { port, calls }
}

function memoryReports(state: Record<string, ReportOutcome | null>) {
  const calls: unknown[][] = []
  const port: ReportPort = {
    async list(open) {
      calls.push(["list", open])
      return ok([])
    },
    async resolve(id, resolution) {
      calls.push(["resolve", id, resolution])
      if (!(id in state)) return fail(ADMIN_ERROR.validation)
      const next = nextReportOutcome(state[id], resolution)
      if (!next) return fail(ADMIN_ERROR.conflict)
      state[id] = next.resolution
      return ok({ actionId: "a2", resolution: next.resolution })
    },
  }
  return { port, calls }
}

const EMPTY: SearchResults = { builders: [], projects: [], comments: [] }

function memoryModeration() {
  const calls: unknown[][] = []
  const port: ModerationPort = {
    async search(query) {
      calls.push(["search", query])
      return ok(EMPTY)
    },
    async moderate(type, id, visible) {
      calls.push(["moderate", type, id, visible])
      return ok({ actionId: "a3", status: visible ? "visible" : "hidden" })
    },
  }
  return { port, calls }
}

test("decideTalk: decisión desconocida o sin id no llega al puerto", async () => {
  const talks = memoryTalks({ t1: TALK_STATUS.nueva })
  assert.deepEqual(await decideTalk({ talks: talks.port }, { id: "t1", decision: "borrar", note: "" }), { ok: false, error: ADMIN_ERROR.validation })
  assert.deepEqual(await decideTalk({ talks: talks.port }, { id: " ", decision: TALK_DECISION.accept, note: "" }), { ok: false, error: ADMIN_ERROR.validation })
  assert.equal(talks.calls.length, 0)
})

test("decideTalk: la nota es opcional, hasta 500, y va recortada", async () => {
  const talks = memoryTalks({ t1: TALK_STATUS.nueva, t2: TALK_STATUS.nueva })
  assert.deepEqual(await decideTalk({ talks: talks.port }, { id: "t1", decision: TALK_DECISION.accept, note: "  Fijar el 26  " }), {
    ok: true,
    value: { status: TALK_STATUS.aceptada },
  })
  assert.deepEqual(talks.calls[0], ["decide", "t1", TALK_DECISION.accept, "Fijar el 26"])
  assert.deepEqual(await decideTalk({ talks: talks.port }, { id: "t2", decision: TALK_DECISION.discard, note: "" }), {
    ok: true,
    value: { status: TALK_STATUS.descartada },
  })
  assert.equal(talks.calls[1][3], null)
  assert.deepEqual(await decideTalk({ talks: talks.port }, { id: "t2", decision: TALK_DECISION.undo, note: "x".repeat(501) }), {
    ok: false,
    error: ADMIN_ERROR.validation,
  })
})

test("decideTalk: conflict pasa tal cual", async () => {
  const talks = memoryTalks({ t1: TALK_STATUS.aceptada })
  assert.deepEqual(await decideTalk({ talks: talks.port }, { id: "t1", decision: TALK_DECISION.discard, note: "" }), { ok: false, error: ADMIN_ERROR.conflict })
})

test("resolveReport", async () => {
  const reports = memoryReports({ r1: null })
  assert.deepEqual(await resolveReport({ reports: reports.port }, { id: "r1", resolution: "borrar" }), { ok: false, error: ADMIN_ERROR.validation })
  assert.equal(reports.calls.length, 0)
  assert.deepEqual(await resolveReport({ reports: reports.port }, { id: "r1", resolution: REPORT_RESOLUTION.hide }), {
    ok: true,
    value: { resolution: REPORT_OUTCOME.hidden },
  })
  assert.deepEqual(await resolveReport({ reports: reports.port }, { id: "r1", resolution: REPORT_RESOLUTION.dismiss }), { ok: false, error: ADMIN_ERROR.conflict })
  assert.deepEqual(await resolveReport({ reports: reports.port }, { id: "r1", resolution: REPORT_RESOLUTION.undo }), { ok: true, value: { resolution: null } })
})

test("moderate: solo tipos conocidos", async () => {
  const m = memoryModeration()
  assert.deepEqual(await moderate({ moderation: m.port }, { type: "usuario", id: "x", visible: false }), { ok: false, error: ADMIN_ERROR.validation })
  assert.deepEqual(await moderate({ moderation: m.port }, { type: MODERATION_TARGET.comment, id: "", visible: false }), { ok: false, error: ADMIN_ERROR.validation })
  assert.equal(m.calls.length, 0)
  assert.deepEqual(await moderate({ moderation: m.port }, { type: MODERATION_TARGET.comment, id: "c1", visible: false }), { ok: true, value: { status: "hidden" } })
})

test("search: de 2 a 80 caracteres, recortada, sin llamar al puerto si no cumple", async () => {
  const m = memoryModeration()
  assert.deepEqual(await search({ moderation: m.port }, " a "), { ok: false, error: ADMIN_ERROR.validation })
  assert.deepEqual(await search({ moderation: m.port }, "x".repeat(81)), { ok: false, error: ADMIN_ERROR.validation })
  assert.equal(m.calls.length, 0)
  assert.deepEqual(await search({ moderation: m.port }, "  herm "), { ok: true, value: EMPTY })
  assert.deepEqual(m.calls[0], ["search", "herm"])
})

test("listTalks y listReports", async () => {
  const talks = memoryTalks({})
  assert.deepEqual(await listTalks({ talks: talks.port }, "otra"), { ok: false, error: ADMIN_ERROR.validation })
  assert.deepEqual(await listTalks({ talks: talks.port }, TALK_STATUS.aceptada), { ok: true, value: [] })
  assert.deepEqual(talks.calls, [["list", TALK_STATUS.aceptada]])
  const reports = memoryReports({})
  assert.deepEqual(await listReports({ reports: reports.port }, false), { ok: true, value: [] })
  assert.deepEqual(reports.calls, [["list", false]])
})

test("history: el límite va de 1 a 100", async () => {
  const calls: number[] = []
  const port: HistoryPort = {
    async history(limit) {
      calls.push(limit)
      return ok([])
    },
  }
  assert.deepEqual(await history({ history: port }, 0), { ok: false, error: ADMIN_ERROR.validation })
  assert.deepEqual(await history({ history: port }, 101), { ok: false, error: ADMIN_ERROR.validation })
  assert.deepEqual(await history({ history: port }), { ok: true, value: [] })
  assert.deepEqual(calls, [50])
})
