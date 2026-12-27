import Link from "next/link"
import { resolveReportAction } from "@/app/actions/admin"
import { DecisionList, type DecisionItem } from "@/components/admin/decision-list"
import { Filters } from "@/components/admin/filters"
import { adminCopy as copy } from "@/content/admin"
import { adminApp } from "@/lib/admin/container"
import { REPORT_RESOLUTION } from "@/lib/admin/domain/constants"
import type { Report } from "@/lib/admin/domain/types"
import { ADMIN_FILTER_PARAM, ADMIN_REPORTS_PATH, REPORT_FILTER } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"
import { timeAgo } from "@/lib/interaction/rules"
import { projectPath } from "@/lib/projects/constants"

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

function ReportCard({ report }: { report: Report }) {
  return (
    <>
      <p className="ad-muted">
        {report.comment ? copy.reports.commentIn : copy.reports.projectReport}{" "}
        <Link href={projectPath(report.project.slug)} target="_blank" rel="noopener">
          <strong>{report.project.title}</strong>
          <span className="ad-sr"> {copy.newTab}</span>
        </Link>
        , {timeAgo(report.createdAt)}
      </p>
      <h2 className="ad-h2">{copy.reports.reason(report.reason)}</h2>
      {report.comment ? (
        <figure className="ad-quote">
          <blockquote>{report.comment.body}</blockquote>
          <figcaption>{copy.reports.author(report.comment.authorName, report.comment.authorFirstComment)}</figcaption>
        </figure>
      ) : null}
      <p className="ad-muted">{copy.reports.reporter(report.reporterName, report.sameTargetCount)}</p>
      {report.resolution ? <p className="ad-note">{copy.reports.resolution[report.resolution]}</p> : null}
    </>
  )
}

/** Reportes abiertos (del más viejo al más nuevo) o los últimos resueltos. */
export default async function AdminReportsPage({ searchParams }: PageProps) {
  const { supabase } = await requireAdmin(ADMIN_REPORTS_PATH)
  const open = (await searchParams)[ADMIN_FILTER_PARAM] !== REPORT_FILTER.resolved
  const result = await adminApp(supabase).listReports(open)

  const items: DecisionItem[] = result.ok
    ? result.value.map((report) => ({
        key: report.id,
        content: <ReportCard report={report} />,
        fields: { id: report.id, title: report.project.title, slug: report.project.slug },
        decisions: open
          ? [
              { value: REPORT_RESOLUTION.dismiss, label: copy.reports.keep },
              {
                value: REPORT_RESOLUTION.hide,
                label: report.comment ? copy.reports.hideComment : copy.reports.hideProject,
                tone: "coral" as const,
              },
            ]
          : [{ value: REPORT_RESOLUTION.undo, label: copy.reports.reopen }],
        effect: open ? (report.comment ? copy.reports.effectComment : copy.reports.effectProject) : undefined,
      }))
    : []

  return (
    <div className="ad-stack">
      <h1 className="ad-title">{copy.reports.title}</h1>
      <Filters
        label={copy.reports.filtersLabel}
        options={[
          { href: `${ADMIN_REPORTS_PATH}?${ADMIN_FILTER_PARAM}=${REPORT_FILTER.open}`, label: copy.reports.filters.open, current: open },
          { href: `${ADMIN_REPORTS_PATH}?${ADMIN_FILTER_PARAM}=${REPORT_FILTER.resolved}`, label: copy.reports.filters.resolved, current: !open },
        ]}
      />
      {result.ok ? (
        <DecisionList action={resolveReportAction} items={items} empty={open ? copy.reports.empty.open : copy.reports.empty.resolved} />
      ) : (
        <p className="ad-alert" role="alert">
          {copy.reports.error}
        </p>
      )}
    </div>
  )
}
