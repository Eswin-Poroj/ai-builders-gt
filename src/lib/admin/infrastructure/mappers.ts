// De lo que devuelven las RPCs admin_* a los tipos del dominio. Puro (solo
// imports relativos): lo corre `npm test`. Lo que no cumple la forma se descarta.
import { rpcErrorKind } from "../../actions/rpc-error.ts"
import { ADMIN_ERROR, EMAIL_DAILY_CAP, isReportOutcome, isTalkStatus, type AdminError } from "../domain/constants.ts"
import type {
  HistoryEntry,
  Overview,
  QueueProject,
  Report,
  SearchResults,
  SpeakerProfileOutcome,
  TalkProposal,
  TeamMember,
} from "../domain/types.ts"

type Row = Record<string, unknown>

const asRow = (value: unknown): Row | null =>
  typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Row) : null

const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value : null)

const count = (value: unknown, fallback = 0): number => {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback
}

/** Solo links https: un javascript: o un http: no se muestran. */
const httpsUrl = (value: unknown): string | null => {
  const url = text(value)
  return url && /^https:\/\/\S+$/.test(url) ? url : null
}

const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

export function mapOverview(raw: unknown): Overview | null {
  const row = asRow(raw)
  if (!row) return null
  return {
    projectsPending: count(row.projects_pending),
    talksNew: count(row.talks_new),
    reportsOpen: count(row.reports_open),
    emailsToday: count(row.emails_today),
    emailCap: count(row.email_cap, EMAIL_DAILY_CAP) || EMAIL_DAILY_CAP,
    lastDecisionAt: text(row.last_decision_at),
  }
}

export function mapQueueProject(raw: unknown): QueueProject | null {
  const row = asRow(raw)
  const id = text(row?.id)
  const slug = text(row?.slug)
  const title = text(row?.title)
  if (!row || !id || !slug || !title) return null
  return {
    id,
    slug,
    title,
    oneLiner: text(row.one_liner) ?? "",
    problem: text(row.problem) ?? "",
    stage: text(row.stage) ?? "",
    links: {
      repo: httpsUrl(row.repo_url),
      demo: httpsUrl(row.demo_url),
      video: httpsUrl(row.video_url),
      press: httpsUrl(row.press_url),
    },
    submittedAt: text(row.submitted_at) ?? "",
    needs: list(row.needs).flatMap((n) => {
      const need = text(asRow(n)?.title)
      return need ? [need] : []
    }),
    team: list(row.team).flatMap((m): TeamMember[] => {
      const member = asRow(m)
      const name = text(member?.name)
      const handle = text(member?.handle)
      return name && handle ? [{ name, handle }] : []
    }),
    firstProject: row.first_project === true,
    creatorName: text(row.creator_name),
  }
}

/** Los códigos de private.fail a errores del panel. Lo demás: no disponible. */
export function toAdminError(error: { code?: string; message?: string }): AdminError {
  switch (rpcErrorKind(error)) {
    case "conflict":
      return ADMIN_ERROR.conflict
    case "forbidden":
      return ADMIN_ERROR.forbidden
    case "validation":
      return ADMIN_ERROR.validation
    default:
      return ADMIN_ERROR.unavailable
  }
}

// ---------------------------------------------------------------- PR 2

/** aaaa-mm-dd que existe en el calendario. */
const isoDate = (value: unknown): string | null => {
  const d = text(value)
  if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null
  const parsed = new Date(`${d}T12:00:00Z`)
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === d ? d : null
}

const texts = (value: unknown): string[] => list(value).flatMap((v) => (text(v) ? [text(v) as string] : []))

export function mapTalkProposal(raw: unknown): TalkProposal | null {
  const row = asRow(raw)
  const id = text(row?.id)
  const title = text(row?.title)
  const speakerName = text(row?.speaker_name)
  if (!row || !id || !title || !speakerName || !isTalkStatus(row.status)) return null
  return {
    id,
    title,
    takeaways: texts(row.takeaways),
    level: text(row.level) ?? "",
    format: text(row.format) ?? "",
    speakerName,
    speakerRole: text(row.speaker_role),
    bio: text(row.bio) ?? "",
    profileUrl: httpsUrl(row.profile_url),
    previousTalkUrl: httpsUrl(row.previous_talk_url),
    photoPath: text(row.photo_path),
    preferredDates: list(row.preferred_dates).flatMap((d) => (isoDate(d) ? [isoDate(d) as string] : [])),
    contact: text(row.contact) ?? "",
    notes: text(row.notes),
    createdAt: text(row.created_at) ?? "",
    status: row.status,
    scheduledOn: isoDate(row.scheduled_on),
    builderHandle: text(row.builder_handle),
  }
}

export function mapSpeakerProfile(raw: unknown): SpeakerProfileOutcome | null {
  const row = asRow(raw)
  const actionId = text(row?.action_id)
  const handle = text(row?.handle)
  if (!row || !actionId || !handle) return null
  return { actionId, handle, created: row.created === true, claimed: row.claimed === true }
}

/** `scheduled_talk_dates()`: los martes ya asignados. */
export function mapScheduledDates(raw: unknown): string[] {
  return list(raw).flatMap((d) => (isoDate(d) ? [isoDate(d) as string] : []))
}

export function mapReport(raw: unknown): Report | null {
  const row = asRow(raw)
  const id = text(row?.id)
  const project = asRow(row?.project)
  const slug = text(project?.slug)
  if (!row || !id || !project || !slug) return null
  const comment = asRow(row.comment)
  const commentId = text(comment?.id)
  return {
    id,
    reason: text(row.reason),
    createdAt: text(row.created_at) ?? "",
    resolvedAt: text(row.resolved_at),
    resolution: isReportOutcome(row.resolution) ? row.resolution : null,
    reporterName: text(row.reporter_name),
    comment:
      comment && commentId
        ? {
            id: commentId,
            body: text(comment.body) ?? "",
            status: text(comment.status) ?? "",
            authorName: text(comment.author_name) ?? "",
            authorFirstComment: comment.author_first_comment === true,
          }
        : null,
    project: { slug, title: text(project.title) ?? slug, status: text(project.status) ?? "" },
    sameTargetCount: count(row.same_target_count, 1),
  }
}

export function mapSearchResults(raw: unknown): SearchResults | null {
  const row = asRow(raw)
  if (!row) return null
  return {
    builders: list(row.builders).flatMap((b) => {
      const r = asRow(b)
      const id = text(r?.id)
      const handle = text(r?.handle)
      return r && id && handle ? [{ id, handle, name: text(r.name) ?? handle, status: text(r.status) ?? "" }] : []
    }),
    projects: list(row.projects).flatMap((p) => {
      const r = asRow(p)
      const id = text(r?.id)
      const slug = text(r?.slug)
      return r && id && slug ? [{ id, slug, title: text(r.title) ?? slug, status: text(r.status) ?? "" }] : []
    }),
    comments: list(row.comments).flatMap((c) => {
      const r = asRow(c)
      const id = text(r?.id)
      const projectSlug = text(r?.project_slug)
      return r && id && projectSlug ? [{ id, body: text(r.body) ?? "", projectSlug, status: text(r.status) ?? "" }] : []
    }),
  }
}

export function mapHistoryEntry(raw: unknown): HistoryEntry | null {
  const row = asRow(raw)
  const id = text(row?.id)
  const action = text(row?.action)
  const createdAt = text(row?.created_at)
  if (!row || !id || !action || !createdAt) return null
  return {
    id,
    action,
    targetType: text(row.target_type) ?? "",
    targetId: text(row.target_id) ?? "",
    note: text(row.note),
    createdAt,
    adminName: text(row.admin_name) ?? "",
    targetLabel: text(row.target_label) ?? "",
  }
}
