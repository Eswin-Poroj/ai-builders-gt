import { test } from "node:test"
import assert from "node:assert/strict"
import {
  COUNTRIES,
  COUNTRY_OPTIONS,
  DEFAULT_COUNTRY,
  WHATSAPP_ERROR,
  countryByIso,
  joinWhatsapp,
  splitWhatsapp,
  whatsappLengthError,
} from "./whatsapp.ts"

// Mismo patrón que private.clean_whatsapp.
const DB_RE = /^\+?[0-9][0-9 ()-]{4,28}[0-9]$/

test("la lista no repite países, va por nombre y Guatemala sale primero", () => {
  assert.equal(new Set(COUNTRIES.map((c) => c.iso)).size, COUNTRIES.length)
  const names = COUNTRIES.map((c) => c.name)
  assert.deepEqual(names, [...names].sort((a, b) => a.localeCompare(b, "es")))
  assert.equal(COUNTRY_OPTIONS[0].iso, DEFAULT_COUNTRY)
  assert.equal(COUNTRY_OPTIONS.length, COUNTRIES.length)
  assert.ok(COUNTRIES.every((c) => /^[A-Z]{2}$/.test(c.iso) && /^[1-9][0-9]{0,3}$/.test(c.dial)))
})

test("joinWhatsapp arma +código número y pasa la regla de la base", () => {
  assert.equal(joinWhatsapp("GT", "4867 6931"), "+502 48676931")
  assert.equal(joinWhatsapp("MX", "(55) 1234-5678"), "+52 5512345678")
  assert.equal(joinWhatsapp("GT", "  "), "")
  assert.match(joinWhatsapp("GT", "48676931"), DB_RE)
  assert.match(joinWhatsapp("JM", "5551234"), DB_RE)
})

test("splitWhatsapp lee lo guardado, con o sin +", () => {
  assert.deepEqual(splitWhatsapp(""), { iso: "GT", local: "" })
  assert.deepEqual(splitWhatsapp("+502 48676931"), { iso: "GT", local: "48676931" })
  // Como lo guardaba la versión anterior: sin "+" y con el código pegado.
  assert.deepEqual(splitWhatsapp("50248676931"), { iso: "GT", local: "48676931" })
  assert.deepEqual(splitWhatsapp("+502 5555 5555"), { iso: "GT", local: "55555555" })
  // Ocho dígitos sin código: Guatemala.
  assert.deepEqual(splitWhatsapp("55555555"), { iso: "GT", local: "55555555" })
  assert.deepEqual(splitWhatsapp("+1 415 555 0100"), { iso: "US", local: "4155550100" })
  assert.deepEqual(splitWhatsapp("+1876 5551234"), { iso: "JM", local: "5551234" })
  assert.deepEqual(splitWhatsapp("+44 20 7946 0958"), { iso: "GB", local: "2079460958" })
  assert.deepEqual(splitWhatsapp("+34 612 345 678"), { iso: "ES", local: "612345678" })
})

test("join y split van y vuelven", () => {
  for (const [iso, local] of [["GT", "48676931"], ["SV", "71234567"], ["MX", "5512345678"], ["ES", "612345678"], ["JM", "5551234"]]) {
    assert.deepEqual(splitWhatsapp(joinWhatsapp(iso, local)), { iso, local })
  }
})

test("whatsappLengthError revisa los dígitos del país", () => {
  assert.equal(whatsappLengthError(""), "")
  assert.equal(whatsappLengthError("+502 48676931"), "")
  assert.equal(whatsappLengthError("+502 4867693"), WHATSAPP_ERROR.short)
  assert.equal(whatsappLengthError("+502 486769312"), WHATSAPP_ERROR.long)
  assert.equal(whatsappLengthError("+52 5512345678"), "")
  assert.equal(whatsappLengthError("+34 612345678"), "")
  assert.equal(whatsappLengthError("+34 612"), WHATSAPP_ERROR.short)
  assert.equal(whatsappLengthError("+34 6123456789012345"), WHATSAPP_ERROR.long)
})

test("countryByIso cae en Guatemala con un código desconocido", () => {
  assert.equal(countryByIso("ZZ").iso, "GT")
  assert.equal(countryByIso("GT").dial, "502")
})
