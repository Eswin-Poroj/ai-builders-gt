import assert from "node:assert/strict"
import { test } from "node:test"
import { ADMIN_ERROR, PROJECT_DECISION, type ProjectDecision } from "../domain/constants.ts"
import { fail, ok, type AdminResult } from "../domain/result.ts"
import type { Overview, ProjectReviewOutcome, QueueProject } from "../domain/types.ts"
import { nextProjectStatus } from "../domain/transitions.ts"
import type { ProjectStatus } from "../../status.ts"
import { getOverview } from "./get-overview.ts"
import { listProjectQueue } from "./list-project-queue.ts"
import type { NotifierPort, ProjectReviewPort } from "./ports.ts"
import { reviewProject } from "./review-project.ts"

// Adaptadores en memoria: cumplen el mismo contrato que los de Supabase.
function memoryReviews(statuses: Record<string, ProjectStatus>, failWith?: (typeof ADMIN_ERROR)[keyof typeof ADMIN_ERROR]) {
  const calls: { slug: string; decision: ProjectDecision; note: string | null }[] = []
  let n = 0
  const port: ProjectReviewPort = {
    async queue() {
      return ok<QueueProject[]>([])
    },
    async review(slug, decision, note): Promise<AdminResult<ProjectReviewOutcome>> {
      calls.push({ slug, decision, note })
      if (failWith) return fail(failWith)
      const from = statuses[slug]
      if (!from) return fail(ADMIN_ERROR.validation)
      const next = nextProjectStatus(from, decision)
      if (!next) return fail(ADMIN_ERROR.conflict)
      statuses[slug] = next
      return ok({ actionId: `accion-${++n}`, status: next })
    },
  }
  return { port, calls }
}

function memoryNotifier(throws = false) {
  const sent: string[] = []
  const port: NotifierPort = {
    async projectRejected(actionId) {
      if (throws) throw new Error("Resend no responde")
      sent.push(actionId)
    },
  }
  return { port, sent }
}

const NOTE = "Falta un link a un demo que funcione."

test("reviewProject: una decisión desconocida no llega a los puertos", async () => {
  const reviews = memoryReviews({ roya: "pending" })
  const notifier = memoryNotifier()
  const result = await reviewProject({ reviews: reviews.port, notifier: notifier.port }, { slug: "roya", decision: "borrar", note: "" })
  assert.deepEqual(result, { ok: false, error: ADMIN_ERROR.validation })
  assert.equal(reviews.calls.length, 0)
})

test("reviewProject: sin slug no llega a los puertos", async () => {
  const reviews = memoryReviews({})
  const result = await reviewProject({ reviews: reviews.port, notifier: memoryNotifier().port }, { slug: "  ", decision: PROJECT_DECISION.publish, note: "" })
  assert.deepEqual(result, { ok: false, error: ADMIN_ERROR.validation })
  assert.equal(reviews.calls.length, 0)
})

test("reviewProject: rechazar sin motivo no llega a los puertos", async () => {
  const reviews = memoryReviews({ roya: "pending" })
  const result = await reviewProject({ reviews: reviews.port, notifier: memoryNotifier().port }, { slug: "roya", decision: PROJECT_DECISION.reject, note: "  " })
  assert.deepEqual(result, { ok: false, error: ADMIN_ERROR.validation })
  assert.equal(reviews.calls.length, 0)
})

test("reviewProject: rechazar guarda el motivo recortado y avisa", async () => {
  const reviews = memoryReviews({ roya: "pending" })
  const notifier = memoryNotifier()
  const result = await reviewProject(
    { reviews: reviews.port, notifier: notifier.port },
    { slug: "roya", decision: PROJECT_DECISION.reject, note: `  ${NOTE}  ` },
  )
  assert.deepEqual(result, { ok: true, value: { status: "rejected" } })
  assert.deepEqual(reviews.calls, [{ slug: "roya", decision: PROJECT_DECISION.reject, note: NOTE }])
  assert.deepEqual(notifier.sent, ["accion-1"])
})

test("reviewProject: publicar y deshacer no mandan el correo de rechazo", async () => {
  const reviews = memoryReviews({ roya: "pending" })
  const notifier = memoryNotifier()
  const ports = { reviews: reviews.port, notifier: notifier.port }
  assert.deepEqual(await reviewProject(ports, { slug: "roya", decision: PROJECT_DECISION.publish, note: "ignorado" }), {
    ok: true,
    value: { status: "published" },
  })
  assert.equal(reviews.calls[0].note, null, "publicar no guarda motivo")
  assert.deepEqual(await reviewProject(ports, { slug: "roya", decision: PROJECT_DECISION.undo, note: "" }), {
    ok: true,
    value: { status: "pending" },
  })
  assert.deepEqual(notifier.sent, [])
})

test("reviewProject: si otra persona ya decidió, conflict y sin correo", async () => {
  const reviews = memoryReviews({ roya: "published" })
  const notifier = memoryNotifier()
  const result = await reviewProject({ reviews: reviews.port, notifier: notifier.port }, { slug: "roya", decision: PROJECT_DECISION.reject, note: NOTE })
  assert.deepEqual(result, { ok: false, error: ADMIN_ERROR.conflict })
  assert.deepEqual(notifier.sent, [])
})

test("reviewProject: si el correo falla, la decisión igual queda", async () => {
  const reviews = memoryReviews({ roya: "pending" })
  const result = await reviewProject({ reviews: reviews.port, notifier: memoryNotifier(true).port }, { slug: "roya", decision: PROJECT_DECISION.reject, note: NOTE })
  assert.deepEqual(result, { ok: true, value: { status: "rejected" } })
})

test("reviewProject: los errores del puerto pasan tal cual", async () => {
  const reviews = memoryReviews({ roya: "pending" }, ADMIN_ERROR.forbidden)
  const result = await reviewProject({ reviews: reviews.port, notifier: memoryNotifier().port }, { slug: "roya", decision: PROJECT_DECISION.publish, note: "" })
  assert.deepEqual(result, { ok: false, error: ADMIN_ERROR.forbidden })
})

test("getOverview y listProjectQueue delegan en su puerto", async () => {
  const overview: Overview = { projectsPending: 2, talksNew: 1, reportsOpen: 1, emailsToday: 12, emailCap: 80, lastDecisionAt: null }
  assert.deepEqual(await getOverview({ overview: { overview: async () => ok(overview) } }), { ok: true, value: overview })
  assert.deepEqual(await listProjectQueue({ reviews: memoryReviews({}).port }), { ok: true, value: [] })
})
