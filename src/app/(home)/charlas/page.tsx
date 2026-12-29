import type { Metadata } from "next"
import Link from "next/link"
import { CalendarMenu } from "@/components/home/calendar-menu"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { charlasCopy } from "@/content/charlas"
import { HOME_LINKS } from "@/content/home"
import { dayLabel, gtDateKey, gtTimeLabel } from "@/lib/charlas/feed"
import { LUMA_ICS_URL } from "@/lib/charlas/luma-feed"
import { CHARLAS_PATH, joinNames, talkPath } from "@/lib/charlas/pages"
import { getTalkViews, type TalkView } from "@/lib/charlas/talk-data"
import { SITE_URL } from "@/lib/site"
import "@/components/projects/proyectos.css"
import "@/components/charlas/charlas.css"

const copy = charlasCopy.index

export const metadata: Metadata = {
  title: copy.seoTitle,
  description: copy.seoDescription,
  alternates: { canonical: `${SITE_URL}${CHARLAS_PATH}` },
  openGraph: {
    title: copy.seoTitle,
    description: copy.seoDescription,
    url: `${SITE_URL}${CHARLAS_PATH}`,
    siteName: "AI Builders GT",
    locale: "es_GT",
    type: "website",
    // Con openGraph propio, Next no hereda la imagen del sitio: se pone a mano.
    images: [{ url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }],
  },
  twitter: {
    card: "summary_large_image",
    title: copy.seoTitle,
    description: copy.seoDescription,
    images: [`${SITE_URL}/twitter-image`],
  },
}

// Sale del calendario de Luma, que se cachea una hora.
export const revalidate = 3600

export default async function CharlasPage() {
  const talks = await getTalkViews()
  const today = gtDateKey(new Date())
  const upcoming = talks.filter((t) => t.dateKey >= today)
  const past = talks.filter((t) => t.dateKey < today).reverse()

  return (
    <div className="pr">
      <HomeNav base="/" />
      <main id="inicio">
        <section className="hm-wrap ch-hero" aria-labelledby="charlas-title">
          <h1 id="charlas-title" className="hm-serif pr-title">
            {copy.title}
          </h1>
          <p className="pr-lede">{copy.lede}</p>
          <div className="ch-actions">
            <Link href={HOME_LINKS.proposeTalk} className="hm-btn hm-btn-mint">
              {copy.propose}
            </Link>
            <CalendarMenu icsUrl={LUMA_ICS_URL} />
            <a href={HOME_LINKS.recordings} target="_blank" rel="noreferrer" className="hm-btn hm-btn-ghost">
              {copy.channel} ↗
            </a>
          </div>
        </section>

        {talks.length === 0 ? (
          <section className="hm-wrap ch-list">
            <p className="hm-muted">{copy.empty}</p>
          </section>
        ) : null}

        {upcoming.length > 0 ? <TalkList id="charlas-proximas" title={copy.upcoming} talks={upcoming} upcoming /> : null}
        {past.length > 0 ? <TalkList id="charlas-pasadas" title={copy.past} talks={past} /> : null}
      </main>
      <HomeFooter base="/" />
    </div>
  )
}

function TalkList({ id, title, talks, upcoming }: { id: string; title: string; talks: TalkView[]; upcoming?: boolean }) {
  return (
    <section className="hm-wrap ch-list" aria-labelledby={id}>
      <h2 id={id} className="hm-serif hm-h2 hm-h2-sm">
        {title}
      </h2>
      <ol className="ch-rows">
        {talks.map((talk) => {
          const { day, month } = dayLabel(talk.dateKey)
          return (
            <li key={talk.uid + talk.dateKey}>
              <Link href={talkPath(talk)} className="ch-row" data-upcoming={upcoming || undefined}>
                <time className="ch-row-date" dateTime={talk.dateKey}>
                  <span className="hm-serif ch-row-day">{day}</span>
                  <span className="ch-row-month">
                    {month} {talk.dateKey.slice(0, 4)}
                    <span className="ch-row-time"> · {gtTimeLabel(talk.start)}</span>
                  </span>
                </time>
                <span className="ch-row-main">
                  <span className="hm-serif ch-row-topic">{talk.topic}</span>
                  <span className="ch-row-who">{joinNames(talk.speakers)}</span>
                </span>
                {!upcoming && talk.recordingUrl ? (
                  <span className="ch-row-rec">
                    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                      <path fill="currentColor" d="M8 5v14l11-7z" />
                    </svg>
                    {charlasCopy.index.recorded}
                  </span>
                ) : null}
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
