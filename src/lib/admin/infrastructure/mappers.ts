// De lo que devuelven las RPCs admin_* a los tipos del dominio. Puro (solo
// imports relativos): lo corre `npm test`. Lo que no cumple la forma se descarta.
import { rpcErrorKind } from "../../actions/rpc-error.ts"
import { ADMIN_ERROR, EMAIL_DAILY_CAP, type AdminError } from "../domain/constants.ts"
import type { Overview, QueueProject, TeamMember } from "../domain/types.ts"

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
