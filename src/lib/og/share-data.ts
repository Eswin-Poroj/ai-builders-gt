import "server-only"
// Lo que necesita la tarjeta para compartir: las caras de la red (de la base),
// cuántos son y las letras de la home. Nada de esto puede tumbar la tarjeta:
// si algo falla, sale sin caras o con la letra por defecto.
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { AVATAR_BUCKET } from "@/lib/builders/avatar"
import { OG_SLOTS, ogPhotoSource } from "@/lib/og/share-card"
import { createPublicClient, publicStorageUrl } from "@/lib/supabase/public"

const TIMEOUT_MS = 5000
const MIME: Record<string, string> = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" }

const mimeOf = (path: string) => MIME[path.split(".").pop()?.toLowerCase() ?? ""] ?? "image/jpeg"
const dataUrl = (bytes: ArrayBuffer | Buffer, mime: string) => `data:${mime};base64,${Buffer.from(bytes as ArrayBuffer).toString("base64")}`

async function photoDataUrl(avatarPath: string | null): Promise<string | null> {
  const source = ogPhotoSource(avatarPath)
  if (!source) return null
  try {
    if (source.kind === "file") return dataUrl(await readFile(join(process.cwd(), source.path)), mimeOf(source.path))
    const url = publicStorageUrl(AVATAR_BUCKET, source.path)
    if (!url) return null
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    return res.ok ? dataUrl(await res.arrayBuffer(), mimeOf(source.path)) : null
  } catch {
    return null
  }
}

/** Las caras para la constelación (en el orden de la home) y cuántos builders publicados hay. */
export async function getShareFaces(): Promise<{ photos: string[]; count: number | null }> {
  try {
    const supabase = createPublicClient()
    const [rows, total] = await Promise.all([
      supabase
        .from("builders")
        .select("avatar_path")
        .eq("status", "published")
        .not("avatar_path", "is", null)
        .order("pinned_rank", { ascending: true, nullsFirst: false })
        .order("created_at", { ascending: true })
        .limit(OG_SLOTS.length * 2),
      supabase.from("builders").select("id", { count: "exact", head: true }).eq("status", "published"),
    ])
    const paths = ((rows.data ?? []) as { avatar_path: string | null }[]).map((r) => r.avatar_path)
    const photos = (await Promise.all(paths.map(photoDataUrl))).filter((p): p is string => p !== null)
    return { photos: photos.slice(0, OG_SLOTS.length), count: total.error ? null : (total.count ?? null) }
  } catch {
    return { photos: [], count: null }
  }
}

/** El logo de la marca, para la esquina. */
export async function getLogoDataUrl(): Promise<string | null> {
  try {
    return dataUrl(await readFile(join(process.cwd(), "public/brand/logo-mark-knockout.png")), "image/png")
  } catch {
    return null
  }
}

/**
 * Una letra de Google Fonts en TTF, recortada a `text` (la tarjeta no admite
 * WOFF2). Las mismas de la home: Fraunces para el titular, Figtree para el resto.
 */
export async function googleFont(family: string, weight: number, text: string): Promise<ArrayBuffer | null> {
  try {
    const params = new URLSearchParams({ family: `${family}:wght@${weight}`, text })
    const css = await (await fetch(`https://fonts.googleapis.com/css2?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) })).text()
    const src = /src: url\(([^)]+)\) format\('(?:opentype|truetype)'\)/.exec(css)?.[1]
    if (!src) return null
    const res = await fetch(src, { signal: AbortSignal.timeout(TIMEOUT_MS) })
    return res.ok ? res.arrayBuffer() : null
  } catch {
    return null
  }
}
