import Link from "next/link"
import { adminCopy as copy } from "@/content/admin"
import { adminApp } from "@/lib/admin/container"
import { getAdminOverview } from "@/lib/admin/overview"
import { ADMIN_HISTORY_PATH, ADMIN_MODERATE_PATH, ADMIN_PATH, ADMIN_PROJECTS_PATH, ADMIN_REPORTS_PATH, ADMIN_TALKS_PATH } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"
import { timeAgo } from "@/lib/interaction/rules"

const CHEVRON = (
  <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
    <path d="M9 6l6 6-6 6" />
  </svg>
)

/** Inicio del panel: qué espera una decisión y cuántos correos quedan hoy. */
export default async function AdminHomePage() {
  const { supabase, user } = await requireAdmin(ADMIN_PATH)
  const app = adminApp(supabase)
  const [overview, queue, me] = await Promise.all([
    getAdminOverview(),
    app.listProjectQueue(),
    supabase.from("builders").select("display_name").eq("auth_user_id", user.id).maybeSingle(),
  ])

  if (!overview.ok) {
    return (
      <p className="ad-alert" role="alert">
        {copy.home.loadError}
      </p>
    )
  }
  const o = overview.value
  const name = ((me.data as { display_name?: string } | null)?.display_name ?? "").split(" ")[0]
  const oldest = queue.ok && queue.value[0] ? timeAgo(queue.value[0].submittedAt) : null
  const total = o.projectsPending + o.talksNew + o.reportsOpen
  const usedPct = Math.min(100, Math.round((o.emailsToday / o.emailCap) * 100))

  return (
    <div className="ad-stack">
      <div>
        <h1 className="ad-title ad-title-lg">{copy.home.greeting(name)}</h1>
        <p className="ad-muted">{copy.home.pending(total)}</p>
      </div>

      <section aria-labelledby="ad-pending" className="ad-pending">
        <h2 id="ad-pending" className="ad-sr">
          {copy.home.pendingTitle}
        </h2>
        <Link href={ADMIN_PROJECTS_PATH} className="ad-pending-row" data-active={o.projectsPending > 0 || undefined}>
          <span className="ad-count" data-tone="mint" aria-hidden="true">
            {o.projectsPending}
          </span>
          <span className="ad-pending-text">
            <strong>
              <span className="ad-sr">{o.projectsPending} </span>
              {copy.home.projects(o.projectsPending)}
            </strong>
            <span>{copy.home.projectsHint(oldest)}</span>
          </span>
          {CHEVRON}
        </Link>
        <Link href={ADMIN_TALKS_PATH} className="ad-pending-row">
          <span className="ad-count" data-tone="lilac" aria-hidden="true">
            {o.talksNew}
          </span>
          <span className="ad-pending-text">
            <strong>
              <span className="ad-sr">{o.talksNew} </span>
              {copy.home.talks(o.talksNew)}
            </strong>
            <span>{copy.home.talksHint}</span>
          </span>
          {CHEVRON}
        </Link>
        <Link href={ADMIN_REPORTS_PATH} className="ad-pending-row">
          <span className="ad-count" data-tone="coral" aria-hidden="true">
            {o.reportsOpen}
          </span>
          <span className="ad-pending-text">
            <strong>
              <span className="ad-sr">{o.reportsOpen} </span>
              {copy.home.reports(o.reportsOpen)}
            </strong>
            <span>{copy.home.reportsHint}</span>
          </span>
          {CHEVRON}
        </Link>
      </section>

      <section aria-labelledby="ad-emails" className="ad-panel">
        <div className="ad-panel-head">
          <h2 id="ad-emails" className="ad-h2">
            {copy.home.emailsTitle}
          </h2>
          <span>{copy.home.emailsOf(o.emailsToday, o.emailCap)}</span>
        </div>
        <div className="ad-meter" role="img" aria-label={copy.home.emailsLabel(o.emailsToday, o.emailCap)}>
          <span style={{ width: `${usedPct}%` }} />
        </div>
        <p className="ad-muted">{copy.home.emailsHint}</p>
      </section>

      <section className="ad-stack" aria-label={copy.nav.history}>
        <p className="ad-muted">{copy.home.lastDecision(o.lastDecisionAt ? timeAgo(o.lastDecisionAt) : null)}</p>
        <div className="ad-row">
          <Link href={ADMIN_MODERATE_PATH} className="ad-btn">
            {copy.home.moderate}
          </Link>
          <Link href={ADMIN_HISTORY_PATH} className="ad-btn">
            {copy.home.history}
          </Link>
        </div>
      </section>
    </div>
  )
}
