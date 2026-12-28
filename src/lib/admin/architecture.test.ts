// La regla de dependencias del panel (ADR-0005): domain/ y application/ no
// conocen Next, Supabase ni el correo. Si esta prueba falla, la regla se rompió.
import assert from "node:assert/strict"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL(".", import.meta.url))
const FORBIDDEN = [/from "next/, /from "@supabase/, /from "@\/lib\/supabase/, /from "@\/lib\/email/, /import\("next/]

function sources(folder: string): { name: string; text: string }[] {
  const dir = join(root, folder)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"))
    .map((name) => ({ name: `${folder}/${name}`, text: readFileSync(join(dir, name), "utf8") }))
}

const imports = (text: string) => [...text.matchAll(/from "([^"]+)"/g)].map((m) => m[1])

test("domain/ tiene archivos", () => {
  assert.ok(sources("domain").length > 0)
})

test("domain/ y application/ no importan Next, Supabase ni el correo", () => {
  for (const file of [...sources("domain"), ...sources("application")]) {
    for (const pattern of FORBIDDEN) {
      assert.doesNotMatch(file.text, pattern, `${file.name} importa algo de afuera (${pattern})`)
    }
  }
})

// lib/charlas/feed.ts es puro (sin imports): el calendario de la temporada lo usa.
const PURE_LIBS = ["../../status.ts", "../../charlas/feed.ts"]

test("las librerías puras que usa domain/ no importan nada", () => {
  for (const lib of PURE_LIBS) {
    const text = readFileSync(join(root, "domain", lib), "utf8")
    assert.deepEqual(imports(text).filter((s) => !s.startsWith("./")), [], `${lib} importa algo`)
  }
})

test("domain/ solo importa domain/ y librerías puras", () => {
  for (const file of sources("domain")) {
    for (const spec of imports(file.text)) {
      assert.ok(spec.startsWith("./") || PURE_LIBS.includes(spec), `${file.name} importa ${spec}`)
    }
  }
})

test("application/ solo importa domain/, application/ y lib/status", () => {
  for (const file of sources("application")) {
    for (const spec of imports(file.text)) {
      assert.ok(
        spec.startsWith("./") || spec.startsWith("../domain/") || spec === "../../status.ts",
        `${file.name} importa ${spec}`,
      )
    }
  }
})

test("los imports relativos llevan .ts (los corre node --test)", () => {
  for (const file of [...sources("domain"), ...sources("application")]) {
    for (const spec of imports(file.text).filter((s) => s.startsWith("."))) {
      assert.ok(spec.endsWith(".ts"), `${file.name}: ${spec} sin .ts`)
    }
  }
})
