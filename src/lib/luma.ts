const EVENT_LUMA_URL = "https://luma.com/ozqw0lw8"

export const LUMA_CALENDAR_ID = "cal-Y5A1rEB10zxvFEh"

export function getLumaUrl(): string {
  const url = process.env.NEXT_PUBLIC_LUMA_URL
  if (url && !url.includes("PLACEHOLDER")) return url
  return EVENT_LUMA_URL
}
