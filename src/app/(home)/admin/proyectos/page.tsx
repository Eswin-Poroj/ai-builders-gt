import Link from "next/link"
import { ReviewQueue, type QueueItem } from "@/components/admin/review-queue"
import { adminCopy as copy } from "@/content/admin"
import { adminApp } from "@/lib/admin/container"
import { getAdminOverview } from "@/lib/admin/overview"
import { ADMIN_PROJECTS_PATH, ADMIN_SELECTED_PARAM } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"
import { timeAgo } from "@/lib/interaction/rules"

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** La cola de proyectos en revisión, del más viejo al más nuevo. */
export default async function AdminProjectsPage({ searchParams }: PageProps) {
  const { supabase } = await requireAdmin(ADMIN_PROJECTS_PATH)
  const app = adminApp(supabase)
  const [queue, overview, sp] = await Promise.all([app.listProjectQueue(), getAdminOverview(), searchParams])

  if (!queue.ok) {
    return (
      <div className="ad-stack">
        <h1 className="ad-title">{copy.projects.title}</h1>
        <p className="ad-alert" role="alert">
          {copy.projects.error}
        </p>
        <Link href={ADMIN_PROJECTS_PATH} className="ad-btn">
          {copy.projects.retry}
        </Link>
      </div>
    )
  }

  const now = new Date()
  const items: QueueItem[] = queue.value.map((p) => ({ ...p, waiting: timeAgo(p.submittedAt, now) }))
  const selected = typeof sp[ADMIN_SELECTED_PARAM] === "string" ? sp[ADMIN_SELECTED_PARAM] : null
  const last = overview.ok && overview.value.lastDecisionAt ? timeAgo(overview.value.lastDecisionAt, now) : null

  return <ReviewQueue items={items} selected={selected} emptyLast={last} />
}
