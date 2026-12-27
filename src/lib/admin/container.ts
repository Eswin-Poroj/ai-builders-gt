import "server-only"
// Raíz de composición del panel: el único lugar que conoce los adaptadores
// concretos. La presentación pide los casos de uso ya armados.
import type { SupabaseServer } from "@/lib/actions/rpc"
import { decideTalk, type DecideTalkInput } from "@/lib/admin/application/decide-talk"
import { getOverview } from "@/lib/admin/application/get-overview"
import { listProjectQueue } from "@/lib/admin/application/list-project-queue"
import { moderate, type ModerateInput } from "@/lib/admin/application/moderate"
import { history, listReports, listTalks, search } from "@/lib/admin/application/queries"
import { resolveReport, type ResolveReportInput } from "@/lib/admin/application/resolve-report"
import { reviewProject, type ReviewProjectInput } from "@/lib/admin/application/review-project"
import { resendNotifier } from "@/lib/admin/infrastructure/notifier"
import { supabaseAdminPorts } from "@/lib/admin/infrastructure/supabase-admin"

export function adminApp(supabase: SupabaseServer) {
  const { overview, reviews, talks, reports, moderation, history: log } = supabaseAdminPorts(supabase)
  const notifier = resendNotifier
  return {
    getOverview: () => getOverview({ overview }),
    listProjectQueue: () => listProjectQueue({ reviews }),
    reviewProject: (input: ReviewProjectInput) => reviewProject({ reviews, notifier }, input),
    listTalks: (status: string) => listTalks({ talks }, status),
    decideTalk: (input: DecideTalkInput) => decideTalk({ talks }, input),
    listReports: (open: boolean) => listReports({ reports }, open),
    resolveReport: (input: ResolveReportInput) => resolveReport({ reports }, input),
    search: (query: string) => search({ moderation }, query),
    moderate: (input: ModerateInput) => moderate({ moderation }, input),
    history: (limit?: number) => history({ history: log }, limit),
  }
}
