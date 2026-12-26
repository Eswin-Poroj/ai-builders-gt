import assert from "node:assert/strict"
import { test } from "node:test"
import { isCronAuthorized } from "./cron-auth.ts"

test("el cron solo corre con el secreto exacto", () => {
  assert.equal(isCronAuthorized("Bearer s3cr3t", "s3cr3t"), true)
  assert.equal(isCronAuthorized("Bearer otro", "s3cr3t"), false)
  assert.equal(isCronAuthorized("s3cr3t", "s3cr3t"), false)
  assert.equal(isCronAuthorized(null, "s3cr3t"), false)
  // Sin CRON_SECRET configurado, nadie entra (ni con "Bearer undefined").
  assert.equal(isCronAuthorized("Bearer undefined", undefined), false)
  assert.equal(isCronAuthorized("Bearer ", ""), false)
})
