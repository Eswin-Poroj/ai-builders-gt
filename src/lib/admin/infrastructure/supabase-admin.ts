import "server-only"
// Adaptadores de los puertos del panel sobre las RPCs admin_* de Supabase.
// Usan la sesión de la persona: la base vuelve a revisar que sea admin.
import type { SupabaseServer } from "@/lib/actions/rpc"
import type { OverviewPort, ProjectReviewPort } from "@/lib/admin/application/ports"
import { ADMIN_ERROR } from "@/lib/admin/domain/constants"
import { fail, ok, type AdminResult } from "@/lib/admin/domain/result"
import type { QueueProject } from "@/lib/admin/domain/types"
import { mapOverview, mapQueueProject, toAdminError } from "@/lib/admin/infrastructure/mappers"
import { isProjectStatus } from "@/lib/status"

/** Llama una RPC y devuelve sus datos, o el error del panel. Nunca lanza. */
async function call(supabase: SupabaseServer, fn: string, args?: Record<string, unknown>): Promise<AdminResult<unknown>> {
  try {
    const { data, error } = await supabase.rpc(fn, args)
    if (error) {
      console.error(`[admin] ${fn} falló`, error.code)
      return fail(toAdminError(error))
    }
    return ok(data)
  } catch (error) {
    console.error(`[admin] ${fn} no respondió`, error instanceof Error ? error.name : "desconocido")
    return fail(ADMIN_ERROR.unavailable)
  }
}

export function supabaseAdminPorts(supabase: SupabaseServer): { overview: OverviewPort; reviews: ProjectReviewPort } {
  return {
    overview: {
      async overview() {
        const result = await call(supabase, "admin_overview")
        if (!result.ok) return result
        const overview = mapOverview(result.value)
        return overview ? ok(overview) : fail(ADMIN_ERROR.unavailable)
      },
    },
    reviews: {
      async queue() {
        const result = await call(supabase, "admin_projects_queue")
        if (!result.ok) return result
        const rows = Array.isArray(result.value) ? result.value : []
        return ok(rows.map(mapQueueProject).filter((p): p is QueueProject => p !== null))
      },
      async review(slug, decision, note) {
        const result = await call(supabase, "admin_review_project", { p_slug: slug, p_decision: decision, p_note: note })
        if (!result.ok) return result
        const out = result.value as { action_id?: unknown; status?: unknown } | null
        if (typeof out?.action_id !== "string" || !isProjectStatus(out.status)) return fail(ADMIN_ERROR.unavailable)
        return ok({ actionId: out.action_id, status: out.status })
      },
    },
  }
}
