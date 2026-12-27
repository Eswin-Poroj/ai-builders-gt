import Link from "next/link"
import { moderateAction } from "@/app/actions/admin"
import { DecisionList, type DecisionItem } from "@/components/admin/decision-list"
import { adminCopy as copy } from "@/content/admin"
import { adminApp } from "@/lib/admin/container"
import { MODERATION_TARGET, SEARCH_LIMITS, type ModerationTarget } from "@/lib/admin/domain/constants"
import { ADMIN_MODERATE_PATH, ADMIN_QUERY_PARAM } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"
import { builderPath, projectPath } from "@/lib/projects/constants"

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** Estados en los que el panel puede ocultar (visible) o volver a mostrar (oculto). */
const SHOWN = new Set(["published", "visible"])
const HIDDEN = "hidden"

const statusLabel = (status: string) => copy.moderate.status[status as keyof typeof copy.moderate.status] ?? status

function item(type: ModerationTarget, id: string, title: string, href: string, status: string, slug?: string): DecisionItem {
  const decisions = SHOWN.has(status)
    ? [{ value: "hide", label: copy.moderate.hide, tone: "coral" as const }]
    : status === HIDDEN
      ? [{ value: "show", label: copy.moderate.show, tone: "mint" as const }]
      : []
  return {
    key: `${type}-${id}`,
    content: (
      <>
        <p className="ad-h2">
          <Link href={href} target="_blank" rel="noopener">
            {title}
            <span className="ad-sr"> {copy.newTab}</span>
          </Link>
        </p>
        <p className="ad-muted">{statusLabel(status)}</p>
      </>
    ),
    fields: { type, id, title, ...(slug ? { slug } : {}) },
    decisions,
  }
}

/** Buscar un perfil, proyecto o comentario y ocultarlo o volver a mostrarlo. */
export default async function AdminModeratePage({ searchParams }: PageProps) {
  const { supabase } = await requireAdmin(ADMIN_MODERATE_PATH)
  const raw = (await searchParams)[ADMIN_QUERY_PARAM]
  const query = typeof raw === "string" ? raw.trim() : ""
  const tooShort = query.length > 0 && query.length < SEARCH_LIMITS.min
  const result = query && !tooShort ? await adminApp(supabase).search(query) : null

  const groups = result?.ok
    ? [
        {
          title: copy.moderate.groups.builders,
          items: result.value.builders.map((b) => item(MODERATION_TARGET.builder, b.id, b.name, builderPath(b.handle), b.status)),
        },
        {
          title: copy.moderate.groups.projects,
          items: result.value.projects.map((p) => item(MODERATION_TARGET.project, p.id, p.title, projectPath(p.slug), p.status, p.slug)),
        },
        {
          title: copy.moderate.groups.comments,
          items: result.value.comments.map((c) =>
            item(MODERATION_TARGET.comment, c.id, c.body.length > 120 ? `${c.body.slice(0, 119)}…` : c.body, projectPath(c.projectSlug), c.status, c.projectSlug),
          ),
        },
      ].filter((g) => g.items.length > 0)
    : []

  return (
    <div className="ad-stack">
      <div>
        <h1 className="ad-title">{copy.moderate.title}</h1>
        <p className="ad-muted">{copy.moderate.lede}</p>
      </div>
      <form role="search" action={ADMIN_MODERATE_PATH} className="ad-search">
        <label htmlFor="ad-q" className="ad-h3">
          {copy.moderate.label}
        </label>
        <div className="ad-search-row">
          <input
            id="ad-q"
            name={ADMIN_QUERY_PARAM}
            type="search"
            className="ad-input"
            defaultValue={query}
            placeholder={copy.moderate.placeholder}
            minLength={SEARCH_LIMITS.min}
            maxLength={SEARCH_LIMITS.max}
            aria-describedby={tooShort ? "ad-q-error" : undefined}
            aria-invalid={tooShort || undefined}
          />
          <button type="submit" className="ad-btn ad-btn-mint">
            {copy.moderate.submit}
          </button>
        </div>
        {tooShort ? (
          <p id="ad-q-error" className="ad-alert" role="alert">
            {copy.moderate.tooShort}
          </p>
        ) : null}
      </form>

      {result && !result.ok ? (
        <p className="ad-alert" role="alert">
          {copy.moderate.error}
        </p>
      ) : null}
      {result?.ok && groups.length === 0 ? <p className="ad-muted">{copy.moderate.none}</p> : null}
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title} className="ad-stack">
          <h2 className="ad-h2">{g.title}</h2>
          <DecisionList action={moderateAction} items={g.items} empty={copy.moderate.none} />
        </section>
      ))}
    </div>
  )
}
