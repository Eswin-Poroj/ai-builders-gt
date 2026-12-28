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
import {
  createSpeakerProfile,
  getSeason,
  scheduleTalk,
  type ScheduleTalkInput,
  type SpeakerProfileInput,
} from "@/lib/admin/application/temporada"
import { resendNotifier } from "@/lib/admin/infrastructure/notifier"
import { storageSpeakerPhotos } from "@/lib/admin/infrastructure/speaker-photos"
import { supabaseAdminPorts } from "@/lib/admin/infrastructure/supabase-admin"
import type { SeasonConfig } from "@/lib/charlas/feed"
import { getTalks } from "@/lib/charlas/luma-feed"

export function adminApp(supabase: SupabaseServer) {
  const { overview, reviews, talks, season, reports, moderation, history: log } = supabaseAdminPorts(supabase)
  const notifier = resendNotifier
  const luma = { talks: getTalks }
  return {
    getOverview: () => getOverview({ overview }),
    listProjectQueue: () => listProjectQueue({ reviews }),
    reviewProject: (input: ReviewProjectInput) => reviewProject({ reviews, notifier }, input),
    listTalks: (status: string) => listTalks({ talks }, status),
    decideTalk: (input: DecideTalkInput) => decideTalk({ talks }, input),
    getSeason: (input: { today: string; season: SeasonConfig }) => getSeason({ talks, luma }, input),
    scheduleTalk: (input: ScheduleTalkInput) => scheduleTalk({ season }, input),
    createSpeakerProfile: (input: SpeakerProfileInput) => createSpeakerProfile({ season, photos: storageSpeakerPhotos }, input),
    listReports: (open: boolean) => listReports({ reports }, open),
    resolveReport: (input: ResolveReportInput) => resolveReport({ reports }, input),
    search: (query: string) => search({ moderation }, query),
    moderate: (input: ModerateInput) => moderate({ moderation }, input),
    history: (limit?: number) => history({ history: log }, limit),
  }
}
