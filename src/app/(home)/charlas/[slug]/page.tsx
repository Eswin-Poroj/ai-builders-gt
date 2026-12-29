import type { Metadata } from "next"
import Link from "next/link"
import { notFound, permanentRedirect } from "next/navigation"
import { SpeakerFace } from "@/components/charlas/speaker-face"
import { JsonLdScript } from "@/components/json-ld-script"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { charlasCopy } from "@/content/charlas"
import { community } from "@/content/community"
import { HOME_LINKS, TALK_SERIES_NAME } from "@/content/home"
import { dayLabel, gtDateKey, gtTimeLabel, longDateLabel } from "@/lib/charlas/feed"
import {
  CHARLAS_PATH,
  findTalkBySlug,
  joinNames,
  neighbors,
  talkPath,
  talkSlug,
  weekdayName,
  youTubeId,
} from "@/lib/charlas/pages"
import { getTalkViews, type TalkView } from "@/lib/charlas/talk-data"
import { talkPageJsonLd } from "@/lib/seo/structured-data"
import { SITE_URL } from "@/lib/site"
import "@/components/projects/proyectos.css"
import "@/components/charlas/charlas.css"

const copy = charlasCopy.talk

// Sale del calendario de Luma (una hora de caché) y de las grabaciones del panel.
export const revalidate = 3600

type PageProps = {
  params: Promise<{ slug: string }>
}

export async function generateStaticParams() {
  const talks = await getTalkViews()
  return talks.map((talk) => ({ slug: talkSlug(talk) }))
}

async function load(slug: string): Promise<{ talk: TalkView; talks: TalkView[]; canonical: boolean } | null> {
  const talks = await getTalkViews()
  const found = findTalkBySlug(talks, slug)
  return found ? { ...found, talks } : null
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params
  const found = await load(slug)
  if (!found) return {}
  const { talk } = found
  const url = `${SITE_URL}${talkPath(talk)}`
  const title = `${talk.topic} | ${TALK_SERIES_NAME}`
  const videoId = youTubeId(talk.recordingUrl)
  const when = `${weekdayName(talk.dateKey)} ${longDateLabel(talk.dateKey)}`
  const description = videoId
    ? `${talk.topic}: la charla de ${joinNames(talk.speakers)} en ${TALK_SERIES_NAME}, el ${when}. Mirá la grabación completa.`
    : `${talk.topic}: charla de ${joinNames(talk.speakers)} en ${TALK_SERIES_NAME}, el ${when} a las ${gtTimeLabel(talk.start)}, en línea y gratis.`
  // Con grabación, la miniatura del video dice más que la tarjeta general del sitio.
  // Sin ella, la tarjeta del sitio: con openGraph propio, Next no la hereda sola.
  const ogImage = videoId
    ? { url: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`, width: 480, height: 360, alt: talk.topic }
    : { url: `${SITE_URL}/opengraph-image`, width: 1200, height: 630 }
  const twitterImage = videoId ? ogImage.url : `${SITE_URL}/twitter-image`
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: "AI Builders GT", locale: "es_GT", type: "website", images: [ogImage] },
    twitter: { card: "summary_large_image", title, description, images: [twitterImage] },
  }
}

export default async function TalkPage({ params }: PageProps) {
  const { slug } = await params
  const found = await load(slug)
  if (!found) notFound()
  const { talk, talks, canonical } = found
  if (!canonical) permanentRedirect(talkPath(talk))

  const upcoming = talk.dateKey >= gtDateKey(new Date())
  const videoId = upcoming ? "" : youTubeId(talk.recordingUrl)
  const { day, month } = dayLabel(talk.dateKey)
  const time = gtTimeLabel(talk.start)
  const { prev, next } = neighbors(talks, talk)

  const structured = talkPageJsonLd({
    siteUrl: SITE_URL,
    orgName: community.name,
    seriesName: TALK_SERIES_NAME,
    path: talkPath(talk),
    topic: talk.topic,
    speakers: talk.people.map((p) => ({ name: p.name, profilePath: p.profilePath ?? undefined })),
    start: talk.start,
    lumaUrl: talk.url,
    videoId,
  })

  return (
    <div className="pr">
      {structured.map((data, index) => (
        <JsonLdScript key={index} data={data} />
      ))}
      <HomeNav base="/" />
      <main id="inicio">
        <article className="hm-wrap ch-talk" aria-labelledby="talk-title">
          <Link className="pr-back" href={CHARLAS_PATH}>
            ← {copy.back}
          </Link>

          <header className="ch-talk-head">
            <time className="ch-talk-date" dateTime={talk.start.toISOString()}>
              <span className="hm-serif ch-talk-day">{day}</span>
              <span className="ch-talk-when">
                <span>
                  {weekdayName(talk.dateKey)} · {month} {talk.dateKey.slice(0, 4)}
                </span>
                <span>{time}</span>
              </span>
            </time>
            <div className="ch-talk-title-wrap">
              {upcoming ? <span className="hm-pill ch-pill">{copy.upcomingPill}</span> : null}
              <h1 id="talk-title" className="hm-serif pr-title pr-title-detail ch-talk-title">
                {talk.topic}
              </h1>
              <p className="ch-talk-who">
                {copy.with} <strong>{joinNames(talk.speakers)}</strong>
              </p>
            </div>
          </header>

          {videoId ? (
            <div className="ch-video">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${videoId}`}
                title={`${talk.topic}, ${TALK_SERIES_NAME}`}
                loading="lazy"
                allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          ) : null}

          {videoId ? (
            <p className="ch-talk-links">
              <a href={talk.recordingUrl} target="_blank" rel="noreferrer" className="hm-btn hm-btn-ghost">
                {copy.watchOn} ↗
              </a>
            </p>
          ) : upcoming ? (
            <div className="ch-panel">
              <p>{copy.where}</p>
              {talk.url ? (
                <a href={talk.url} target="_blank" rel="noreferrer" className="hm-btn hm-btn-mint hm-btn-lg">
                  {copy.register}
                </a>
              ) : null}
            </div>
          ) : (
            <div className="ch-panel">
              <p>{copy.noRecording}</p>
              <a href={HOME_LINKS.recordings} target="_blank" rel="noreferrer" className="hm-btn hm-btn-ghost">
                {copy.channel} ↗
              </a>
            </div>
          )}
        </article>

        <section className="hm-wrap ch-people" aria-labelledby="talk-people">
          <h2 id="talk-people" className="hm-serif hm-h2 hm-h2-sm">
            {upcoming ? copy.speakersHeading(talk.people.length) : copy.pastSpeakersHeading(talk.people.length)}
          </h2>
          <ul className="ch-people-list">
            {talk.people.map((person) => (
              <li key={person.name} className="ch-person">
                <SpeakerFace name={person.name} photo={person.photo} size={72} />
                <span className="ch-person-text">
                  <span className="hm-serif ch-person-name">{person.name}</span>
                  {person.headline ? <span className="ch-person-role">{person.headline}</span> : null}
                  {person.profilePath ? (
                    <Link href={person.profilePath} className="ch-person-link">
                      {copy.seeProfile}
                    </Link>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {prev || next ? (
          <nav className="hm-wrap ch-pager" aria-label={copy.all}>
            {prev ? <PagerLink talk={prev} label={copy.prev} /> : <span />}
            {next ? <PagerLink talk={next} label={copy.next} align="end" /> : null}
          </nav>
        ) : null}

        <section className="hm-join-wrap pr-join-wrap" aria-labelledby="talk-join">
          <div className="hm-join">
            <div>
              <h2 id="talk-join" className="hm-serif hm-join-title">
                {copy.joinHeading}
              </h2>
              <p>{copy.joinLede}</p>
            </div>
            <Link className="hm-btn hm-btn-mint hm-btn-lg" href={HOME_LINKS.proposeTalk} data-cta="talk-join">
              {charlasCopy.index.propose}
            </Link>
          </div>
        </section>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}

function PagerLink({ talk, label, align }: { talk: TalkView; label: string; align?: "end" }) {
  return (
    <Link href={talkPath(talk)} className="ch-pager-link" data-align={align}>
      <span className="ch-pager-label">
        {align === "end" ? `${label} →` : `← ${label}`}
      </span>
      <span className="hm-serif ch-pager-topic">{talk.topic}</span>
    </Link>
  )
}
