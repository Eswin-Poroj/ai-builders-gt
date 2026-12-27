"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { ReactNode } from "react"
import { adminCopy as copy } from "@/content/admin"
import {
  ADMIN_HISTORY_PATH,
  ADMIN_MODERATE_PATH,
  ADMIN_PATH,
  ADMIN_PROJECTS_PATH,
  ADMIN_REPORTS_PATH,
  ADMIN_TALKS_PATH,
} from "@/lib/admin/paths"
import { SITE_URL } from "@/lib/site"

export type AdminCounts = { projects: number; talks: number; reports: number } | null

type Tone = "mint" | "lilac" | "coral"

type Section = {
  href: string
  label: string
  icon: ReactNode
  count?: number
  countLabel?: string
  tone?: Tone
  /** Solo en el índice de escritorio: en celular van desde Inicio. */
  desktopOnly?: boolean
}

const svg = (path: ReactNode) => (
  <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    {path}
  </svg>
)

const ICON = {
  home: svg(<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />),
  projects: svg(<path d="M4 5h16v14H4zM4 9h16" />),
  talks: svg(<path d="M12 4a3 3 0 013 3v4a3 3 0 01-6 0V7a3 3 0 013-3zM6 11a6 6 0 0012 0M12 17v3" />),
  reports: svg(<path d="M5 21V4h11l-2 4 2 4H5" />),
} as const

function sections(counts: AdminCounts): Section[] {
  return [
    { href: ADMIN_PATH, label: copy.nav.home, icon: ICON.home },
    {
      href: ADMIN_PROJECTS_PATH,
      label: copy.nav.projects,
      icon: ICON.projects,
      count: counts?.projects,
      countLabel: counts ? copy.nav.projectsCount(counts.projects) : undefined,
      tone: "mint",
    },
    {
      href: ADMIN_TALKS_PATH,
      label: copy.nav.talks,
      icon: ICON.talks,
      count: counts?.talks,
      countLabel: counts ? copy.nav.talksCount(counts.talks) : undefined,
      tone: "lilac",
    },
    {
      href: ADMIN_REPORTS_PATH,
      label: copy.nav.reports,
      icon: ICON.reports,
      count: counts?.reports,
      countLabel: counts ? copy.nav.reportsCount(counts.reports) : undefined,
      tone: "coral",
    },
    { href: ADMIN_MODERATE_PATH, label: copy.nav.moderate, icon: null, desktopOnly: true },
    { href: ADMIN_HISTORY_PATH, label: copy.nav.history, icon: null, desktopOnly: true },
  ]
}

const isCurrent = (pathname: string, href: string) =>
  href === ADMIN_PATH ? pathname === ADMIN_PATH : pathname === href || pathname.startsWith(`${href}/`)

function Badge({ section }: { section: Section }) {
  if (!section.count) return null
  return (
    <span className="ad-badge" data-tone={section.tone} aria-hidden="true">
      {section.count}
    </span>
  )
}

/**
 * El marco del panel. En celular, barra fija abajo con 4 pestañas y sus
 * conteos (se leen en voz: "Proyectos, 2 por revisar"); desde 960px, índice a
 * la izquierda.
 */
export function AdminShell({ counts, children }: { counts: AdminCounts; children: ReactNode }) {
  const pathname = usePathname()
  const list = sections(counts)
  return (
    <div className="ad">
      <a href="#ad-main" className="ad-skip">
        {copy.skipToReview}
      </a>
      <div className="ad-frame">
        <header className="ad-top">
          <span className="ad-brand">{copy.brand}</span>
          <a href={SITE_URL} className="ad-btn ad-btn-sm" target="_blank" rel="noopener">
            {copy.viewSite}
            <span className="ad-sr"> {copy.newTab}</span>
          </a>
        </header>

        <nav className="ad-side" aria-label={copy.nav.label}>
          <span className="ad-brand">{copy.brand}</span>
          {list.map((s) => (
            <Link
              key={s.href}
              href={s.href}
              className="ad-side-link"
              aria-current={isCurrent(pathname, s.href) ? "page" : undefined}
              aria-label={s.count ? s.countLabel : undefined}
            >
              {s.label}
              <Badge section={s} />
            </Link>
          ))}
          <a href={SITE_URL} className="ad-side-link ad-side-site" target="_blank" rel="noopener">
            {copy.viewSite}
            <span className="ad-sr"> {copy.newTab}</span>
          </a>
        </nav>

        <main id="ad-main" className="ad-main" tabIndex={-1}>
          {children}
        </main>

        <nav className="ad-tabs" aria-label={copy.nav.label}>
          {list
            .filter((s) => !s.desktopOnly)
            .map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className="ad-tab"
                aria-current={isCurrent(pathname, s.href) ? "page" : undefined}
                aria-label={s.count ? s.countLabel : undefined}
              >
                {s.icon}
                {s.label}
                <Badge section={s} />
              </Link>
            ))}
        </nav>
      </div>
    </div>
  )
}
