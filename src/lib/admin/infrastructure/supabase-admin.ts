import "server-only"
// Adaptadores de los puertos del panel sobre las RPCs admin_* de Supabase.
// Usan la sesión de la persona: la base vuelve a revisar que sea admin.
import type { SupabaseServer } from "@/lib/actions/rpc"
import type {
  HistoryPort,
  ModerationPort,
  OverviewPort,
  ProjectReviewPort,
  ReportPort,
  TalkProposalPort,
  TalkSeasonPort,
} from "@/lib/admin/application/ports"
import { ADMIN_ERROR, isReportOutcome, isTalkStatus } from "@/lib/admin/domain/constants"
import { fail, ok, type AdminResult } from "@/lib/admin/domain/result"
import type { HistoryEntry, QueueProject, Report, TalkProposal } from "@/lib/admin/domain/types"
import {
  mapHistoryEntry,
  mapOverview,
  mapQueueProject,
  mapReport,
  mapSearchResults,
  mapSpeakerProfile,
  mapTalkProposal,
  toAdminError,
} from "@/lib/admin/infrastructure/mappers"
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

/** Una lista de la RPC, sin las filas que no tienen la forma esperada. */
function rows<T>(value: unknown, map: (raw: unknown) => T | null): T[] {
  return (Array.isArray(value) ? value : []).map(map).filter((item): item is T => item !== null)
}

const actionId = (value: unknown): string | null => {
  const id = (value as { action_id?: unknown } | null)?.action_id
  return typeof id === "string" ? id : null
}

export type AdminPorts = {
  overview: OverviewPort
  reviews: ProjectReviewPort
  talks: TalkProposalPort
  season: TalkSeasonPort
  reports: ReportPort
  moderation: ModerationPort
  history: HistoryPort
}

export function supabaseAdminPorts(supabase: SupabaseServer): AdminPorts {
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
    talks: {
      async list(status) {
        const result = await call(supabase, "admin_talk_proposals", { p_status: status })
        return result.ok ? ok(rows<TalkProposal>(result.value, mapTalkProposal)) : result
      },
      async decide(id, decision, note) {
        const result = await call(supabase, "admin_decide_talk", { p_id: id, p_decision: decision, p_note: note })
        if (!result.ok) return result
        const status = (result.value as { status?: unknown } | null)?.status
        const action = actionId(result.value)
        return action && isTalkStatus(status) ? ok({ actionId: action, status }) : fail(ADMIN_ERROR.unavailable)
      },
    },
    season: {
      async schedule(id, date) {
        const result = await call(supabase, "admin_schedule_talk", { p_id: id, p_date: date })
        if (!result.ok) return result
        const action = actionId(result.value)
        const raw = (result.value as { scheduled_on?: unknown } | null)?.scheduled_on
        const scheduledOn = typeof raw === "string" ? raw : null
        return action ? ok({ actionId: action, scheduledOn }) : fail(ADMIN_ERROR.unavailable)
      },
      async speakerProfile({ id, handle, mode, avatarPath, speakerKey }) {
        const result = await call(supabase, "admin_speaker_profile", {
          p_id: id,
          p_handle: handle,
          p_mode: mode,
          p_avatar_path: avatarPath,
          p_speaker_key: speakerKey,
        })
        if (!result.ok) return result
        const outcome = mapSpeakerProfile(result.value)
        return outcome ? ok(outcome) : fail(ADMIN_ERROR.unavailable)
      },
    },
    reports: {
      async list(open) {
        const result = await call(supabase, "admin_reports", { p_open: open })
        return result.ok ? ok(rows<Report>(result.value, mapReport)) : result
      },
      async resolve(id, resolution) {
        const result = await call(supabase, "admin_resolve_report", { p_id: id, p_resolution: resolution })
        if (!result.ok) return result
        const raw = (result.value as { resolution?: unknown } | null)?.resolution
        const action = actionId(result.value)
        if (!action || (raw !== null && !isReportOutcome(raw))) return fail(ADMIN_ERROR.unavailable)
        return ok({ actionId: action, resolution: raw ?? null })
      },
    },
    moderation: {
      async search(query) {
        const result = await call(supabase, "admin_search", { p_query: query })
        if (!result.ok) return result
        const found = mapSearchResults(result.value)
        return found ? ok(found) : fail(ADMIN_ERROR.unavailable)
      },
      async moderate(type, id, visible) {
        const result = await call(supabase, "admin_moderate", { p_type: type, p_id: id, p_visible: visible })
        if (!result.ok) return result
        const status = (result.value as { status?: unknown } | null)?.status
        const action = actionId(result.value)
        return action && typeof status === "string" ? ok({ actionId: action, status }) : fail(ADMIN_ERROR.unavailable)
      },
    },
    history: {
      async history(limit) {
        const result = await call(supabase, "admin_history", { p_limit: limit })
        return result.ok ? ok(rows<HistoryEntry>(result.value, mapHistoryEntry)) : result
      },
    },
  }
}
