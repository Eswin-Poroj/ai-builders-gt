import "server-only"
// Raíz de composición del panel: el único lugar que conoce los adaptadores
// concretos. La presentación pide los casos de uso ya armados.
import type { SupabaseServer } from "@/lib/actions/rpc"
import { getOverview } from "@/lib/admin/application/get-overview"
import { listProjectQueue } from "@/lib/admin/application/list-project-queue"
import { reviewProject, type ReviewProjectInput } from "@/lib/admin/application/review-project"
import { resendNotifier } from "@/lib/admin/infrastructure/notifier"
import { supabaseAdminPorts } from "@/lib/admin/infrastructure/supabase-admin"

export function adminApp(supabase: SupabaseServer) {
  const { overview, reviews } = supabaseAdminPorts(supabase)
  const notifier = resendNotifier
  return {
    getOverview: () => getOverview({ overview }),
    listProjectQueue: () => listProjectQueue({ reviews }),
    reviewProject: (input: ReviewProjectInput) => reviewProject({ reviews, notifier }, input),
  }
}
