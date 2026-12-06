import "server-only"
import { createHmac, timingSafeEqual } from "crypto"
import { headers } from "next/headers"

function getSecret() {
  const secret = process.env.PROJECTS_SECRET
  if (!secret || secret.length < 32) {
    throw new Error("Falta PROJECTS_SECRET (mínimo 32 caracteres)")
  }
  return secret
}

/** HMAC de la IP: el rate-limit nunca guarda la IP en claro. */
export async function readRequestIpHash() {
  const requestHeaders = await headers()
  const forwarded = requestHeaders.get("x-forwarded-for")
  const ip =
    forwarded?.split(",")[0]?.trim() || requestHeaders.get("x-real-ip") || "unknown"
  return createHmac("sha256", getSecret()).update(`projects:${ip}`).digest("hex")
}

export function isValidProjectsSecret(candidate: string | null) {
  if (!candidate) return false
  let secret: string
  try {
    secret = getSecret()
  } catch {
    return false
  }
  const left = Buffer.from(candidate)
  const right = Buffer.from(secret)
  return left.length === right.length && timingSafeEqual(left, right)
}
