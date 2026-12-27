import assert from "node:assert/strict"
import { test } from "node:test"
import { canSendEmail } from "./environment.ts"

test("en un preview de Vercel no se mandan correos", () => {
  assert.equal(canSendEmail({ VERCEL_ENV: "preview" }), false)
})

test("en producción sí", () => {
  assert.equal(canSendEmail({ VERCEL_ENV: "production" }), true)
})

test("un preview puede mandar si se pide a propósito", () => {
  assert.equal(canSendEmail({ VERCEL_ENV: "preview", EMAIL_ALLOW_PREVIEW: "1" }), true)
})

test("sin VERCEL_ENV (local) no se manda", () => {
  assert.equal(canSendEmail({}), false)
})
