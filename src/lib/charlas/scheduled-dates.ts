// Los martes que ya tienen charla asignada en /admin, para no ofrecerlos en
// /charlas/proponer. La RPC devuelve solo fechas.
import { mapScheduledDates } from "@/lib/admin/infrastructure/mappers"
import { createPublicClient } from "@/lib/supabase/public"

/** YYYY-MM-DD. Si la base no responde, [] (se ofrecen como si estuvieran libres). */
export async function getScheduledDates(): Promise<string[]> {
  try {
    const { data, error } = await createPublicClient().rpc("scheduled_talk_dates")
    if (error) {
      console.error("[charlas] scheduled_talk_dates falló", error.code)
      return []
    }
    return mapScheduledDates(data)
  } catch {
    return []
  }
}
