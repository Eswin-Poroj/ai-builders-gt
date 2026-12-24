import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { RPC_ERROR, rpcErrorKind } from "./rpc-error.ts"

test("cada código de private.fail tiene su tipo, con el SQLSTATE que lanza la base", () => {
  assert.equal(rpcErrorKind({ code: "P0001", message: "RATE_LIMIT" }), "rate")
  assert.equal(rpcErrorKind({ code: "23505", message: "CONFLICT" }), "conflict")
  assert.equal(rpcErrorKind({ code: "42501", message: "FORBIDDEN" }), "forbidden")
  assert.equal(rpcErrorKind({ code: "22023", message: "VALIDATION" }), "validation")
})

test("un P0001 cualquiera no se lee como límite de intentos", () => {
  assert.equal(rpcErrorKind({ code: "P0001", message: "unknown error code NOPE" }), "other")
  assert.equal(rpcErrorKind({ code: "P0001" }), "other")
})

test("sin mensaje de private.fail, cuenta el SQLSTATE", () => {
  assert.equal(rpcErrorKind({ code: "23505", message: 'duplicate key value violates unique constraint "builders_handle_key"' }), "conflict")
  assert.equal(rpcErrorKind({ code: "42501", message: "permission denied for function create_project" }), "forbidden")
  assert.equal(rpcErrorKind({ code: "22023" }), "validation")
  assert.equal(rpcErrorKind({ code: "PGRST202", message: "Could not find the function" }), "other")
  assert.equal(rpcErrorKind({}), "other")
})

test("RPC_ERROR son los mensajes que lanza private.fail", () => {
  const sql = readFileSync(new URL("../../../supabase/migrations/20261210120000_red_entrega_1.sql", import.meta.url), "utf8")
  const fail = sql.slice(sql.indexOf("create or replace function private.fail"), sql.indexOf("end case;"))
  for (const code of Object.values(RPC_ERROR)) {
    assert.ok(fail.includes(`raise exception '${code}'`), code)
  }
})
