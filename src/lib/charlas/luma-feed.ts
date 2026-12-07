import { LUMA_CALENDAR_ID } from "@/lib/luma"
import { parseIcs, talksFromEvents, type Talk } from "@/lib/charlas/feed"

/** Suscripción iCal pública del calendario de Luma (gratis, sin API key). */
export const LUMA_ICS_URL = `https://api.lu.ma/ics/get?entity=calendar&id=${LUMA_CALENDAR_ID}`

/**
 * Charlas de Builders en Vivo publicadas en Luma. Se cachea una hora.
 * Si Luma no responde, devuelve [] y la franja muestra solo los martes libres.
 */
export async function getTalks(): Promise<Talk[]> {
  try {
    const res = await fetch(LUMA_ICS_URL, {
      cache: "force-cache",
      next: { revalidate: 3600, tags: ["luma"] },
    })
    if (!res.ok) return []
    return talksFromEvents(parseIcs(await res.text()))
  } catch {
    return []
  }
}
