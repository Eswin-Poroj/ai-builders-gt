// Corre con: npm test (node --test con tipos removidos; sin dependencias).
import assert from "node:assert/strict"
import { test } from "node:test"
import { avatarUrl } from "./avatar.ts"

test("avatarUrl", () => {
  assert.equal(avatarUrl("/home/builders/a.jpg", "https://x.supabase.co"), "/home/builders/a.jpg")
  assert.equal(
    avatarUrl("u1/f 1.jpg", "https://x.supabase.co"),
    "https://x.supabase.co/storage/v1/object/public/builder-avatars/u1/f%201.jpg",
  )
  assert.equal(avatarUrl(null, "https://x.supabase.co"), null)
})
