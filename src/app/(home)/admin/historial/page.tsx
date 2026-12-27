import { adminCopy as copy } from "@/content/admin"
import { adminApp } from "@/lib/admin/container"
import { stamp } from "@/lib/admin/format"
import { ADMIN_HISTORY_PATH } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"

const actionLabel = (action: string) => copy.history.action[action as keyof typeof copy.history.action] ?? copy.history.unknown

/** Las últimas decisiones del panel: quién, qué y cuándo. */
export default async function AdminHistoryPage() {
  const { supabase } = await requireAdmin(ADMIN_HISTORY_PATH)
  const result = await adminApp(supabase).history()

  return (
    <div className="ad-stack">
      <div>
        <h1 className="ad-title">{copy.history.title}</h1>
        <p className="ad-muted">{copy.history.lede}</p>
      </div>
      {!result.ok ? (
        <p className="ad-alert" role="alert">
          {copy.history.error}
        </p>
      ) : result.value.length === 0 ? (
        <p className="ad-muted">{copy.history.empty}</p>
      ) : (
        <ol className="ad-history">
          {result.value.map((entry) => (
            <li key={entry.id}>
              <p className="ad-history-line">
                {actionLabel(entry.action)} <strong>{entry.targetLabel}</strong>
              </p>
              {entry.note ? <span>{entry.note}</span> : null}
              <span>
                {copy.history.by(entry.adminName)}, <time dateTime={entry.createdAt}>{stamp(entry.createdAt)}</time>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
