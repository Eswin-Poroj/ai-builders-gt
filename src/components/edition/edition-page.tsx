import Image from "next/image"
import type { ReactNode } from "react"
import { PhotoGallery } from "@/components/edition/photo-gallery"
import { HomeFooter, HomeNav, JoinCta } from "@/components/home/home-sections"
import { JsonLd } from "@/components/json-ld"
import { tierLabels } from "@/content/event"
import type { EventContent, EventDay, FaqItem, HackathonPlace, HackathonWinner, Speaker, Sponsor, SponsorTier } from "@/content/types"
import { RECAP_MOMENT, XELA_GROUP_PHOTO, XELA_PHOTOS } from "@/content/xela-2026-photos"
import { dayAgenda } from "@/lib/edition-agenda"
import "@/components/edition/edition.css"

const TIER_ORDER: SponsorTier[] = ["naming", "sponsor", "tool", "community", "ally", "venue", "media"]

const SOCIAL_LABEL: Record<keyof NonNullable<Speaker["socials"]>, string> = {
  linkedin: "LinkedIn",
  instagram: "Instagram",
  github: "GitHub",
  twitter: "X",
  website: "Web",
}

/** Archivo de una edición: el fin de semana contado con fotos. */
export function EditionPage({ edition, pageUrl }: { edition: EventContent; pageUrl: string }) {
  const [saturday, sunday] = edition.format.days
  const { story } = edition.recap
  return (
    <div className="ev">
      <JsonLd pageUrl={pageUrl} />
      <HomeNav base="/" />
      <main id="inicio">
        <Hero edition={edition} />

        <Chapter id="sabado" title={story.summit.heading} lede={story.summit.lede} date={saturday.dateLabel}>
          <PhotoGallery photos={XELA_PHOTOS[RECAP_MOMENT.summit]} label="Fotos del sábado" />
          <Agenda id="formato" label="Ver la agenda del sábado" day={saturday} speakers={edition.speakers.items} />
        </Chapter>

        <Speakers speakers={edition.speakers.items} heading={edition.speakers.heading} />

        <Chapter id="recap" title={story.hackathon.heading} lede={story.hackathon.lede} date={sunday.dateLabel}>
          <PhotoGallery photos={XELA_PHOTOS[RECAP_MOMENT.hackathon]} label="Fotos del domingo" />
          <h3 className="hm-h3">{edition.recap.teamsHeading}</h3>
          <ul className="ev-teams">
            {(edition.recap.teams ?? []).map((t) => (
              <li key={t.teamName} className="hm-serif">
                {t.teamName}
              </li>
            ))}
          </ul>
          <Agenda label="Ver la agenda del domingo" day={sunday} speakers={edition.speakers.items} />
        </Chapter>

        <Chapter id="premiacion" title={story.awards.heading} lede={story.awards.lede} tone="deep">
          <Winners winners={edition.recap.winners ?? []} />
          <PhotoGallery photos={XELA_PHOTOS[RECAP_MOMENT.awards]} label="Fotos de la premiación" />
        </Chapter>

        <Allies allies={edition.allies.items} heading={edition.allies.heading} />
        <Venue venue={edition.venue} />
        <Questions faq={edition.faq} />
        <JoinCta />
      </main>
      <HomeFooter base="/" />
    </div>
  )
}

function Hero({ edition }: { edition: EventContent }) {
  return (
    <section className="ev-hero" aria-labelledby="ev-title">
      <div className="hm-wrap">
        <p className="hm-kicker">
          {edition.dates.display}, {edition.venue.city}
        </p>
        <h1 id="ev-title" className="hm-serif ev-title">
          {edition.hero.title}
        </h1>
        <p className="ev-lede">{edition.hero.subhead}</p>
      </div>
      <div className="ev-group">
        <Image
          src={XELA_GROUP_PHOTO.src}
          alt={XELA_GROUP_PHOTO.alt}
          width={XELA_GROUP_PHOTO.width}
          height={XELA_GROUP_PHOTO.height}
          sizes="(min-width: 1280px) 1200px, 100vw"
          quality={90}
          preload
        />
      </div>
      <dl className="hm-wrap ev-stats">
        {edition.about.stats.map((s) => (
          <div key={s.id}>
            <dt>{s.label}</dt>
            <dd className="hm-serif">{s.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

const PLACE_LABEL: Record<HackathonPlace, string> = {
  1: "Primer lugar",
  2: "Segundo lugar",
  3: "Tercer lugar",
  mention: "Mención",
}

function Winners({ winners }: { winners: HackathonWinner[] }) {
  if (winners.length === 0) return null
  return (
    <ol className="ev-winners">
      {winners.map((w) => (
        <li key={w.teamName} data-place={w.place}>
          <span>{PLACE_LABEL[w.place]}</span>
          <strong className="hm-serif">{w.teamName}</strong>
          {w.project ? <span>{w.project}</span> : null}
        </li>
      ))}
    </ol>
  )
}

type ChapterProps = { id: string; title: string; lede: string; date?: string; tone?: "deep"; children: ReactNode }

function Chapter({ id, title, lede, date, tone, children }: ChapterProps) {
  return (
    <section id={id} className="ev-chapter" data-tone={tone} aria-labelledby={`${id}-titulo`}>
      <div className="hm-wrap">
        <header className="ev-chapter-head">
          <h2 id={`${id}-titulo`} className="hm-serif hm-h2">
            {title}
          </h2>
          <div>
            {date ? <p className="ev-date">{date}</p> : null}
            <p className="ev-chapter-lede">{lede}</p>
          </div>
        </header>
        {children}
      </div>
    </section>
  )
}

function Agenda({ id, label, day, speakers }: { id?: string; label: string; day: EventDay; speakers: Speaker[] }) {
  return (
    <details id={id} className="hm-faq-item ev-agenda">
      <Summary>{label}</Summary>
      <ol>
        {dayAgenda(day, speakers).map((item) => (
          <li key={item.key}>
            <span className="ev-agenda-time">{item.time}</span>
            <span>
              <strong>{item.title}</strong>
              {item.detail || item.online ? (
                <span className="hm-muted ev-agenda-detail">
                  {item.detail}
                  {item.online ? " (en línea)" : null}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ol>
    </details>
  )
}

function Summary({ children }: { children: ReactNode }) {
  return (
    <summary>
      <span>{children}</span>
      <span className="hm-faq-icon" aria-hidden="true">
        +
      </span>
    </summary>
  )
}

function speakerLinks(speaker: Speaker) {
  return Object.entries(SOCIAL_LABEL).flatMap(([key, label]) => {
    const href = speaker.socials?.[key as keyof typeof SOCIAL_LABEL]
    return href ? [{ href, label }] : []
  })
}

function Speakers({ speakers, heading }: { speakers: Speaker[]; heading: string }) {
  return (
    <section id="speakers" className="ev-speakers" aria-labelledby="ev-speakers-title">
      <div className="hm-wrap">
        <h2 id="ev-speakers-title" className="hm-serif hm-h2">
          {heading}
        </h2>
        <ul className="ev-speaker-list">
          {speakers.map((s) => (
            <li key={s.id}>
              <details className="ev-speaker">
                <summary>
                  {s.photoSrc ? (
                    <Image src={s.photoSrc} alt="" width={176} height={176} sizes="88px" className="ev-speaker-photo" />
                  ) : (
                    <span className="ev-speaker-photo hm-serif ev-speaker-initial" aria-hidden="true">
                      {s.name[0]}
                    </span>
                  )}
                  <span className="ev-speaker-text">
                    <span className="hm-serif ev-speaker-name">{s.name}</span>
                    {s.role ? <span className="hm-muted">{s.role}</span> : null}
                    <span className="ev-speaker-topic">{s.topic}</span>
                  </span>
                  <span className="hm-faq-icon" aria-hidden="true">
                    +
                  </span>
                </summary>
                <div className="ev-speaker-bio">
                  <p>{s.bio}</p>
                  <p className="ev-bio-links">
                    {speakerLinks(s).map((l) => (
                      <a key={l.href} href={l.href} target="_blank" rel="noreferrer">
                        {l.label}
                      </a>
                    ))}
                  </p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Allies({ allies, heading }: { allies: Sponsor[]; heading: string }) {
  const items = TIER_ORDER.flatMap((tier) => allies.filter((a) => a.tier === tier))
  return (
    <section id="aliados" className="ev-allies" aria-labelledby="ev-allies-title">
      <div className="hm-wrap">
        <h2 id="ev-allies-title" className="hm-serif hm-h2 hm-h2-sm">
          {heading}
        </h2>
        <ul>
          {items.map((a) => {
            const body = (
              <>
                {a.logoSrc ? (
                  <span className="ev-ally-logo">
                    <Image src={a.logoSrc} alt="" width={a.logoWidth ?? 160} height={a.logoHeight ?? 48} sizes="160px" unoptimized={a.logoSrc.endsWith(".svg")} />
                  </span>
                ) : null}
                <strong>{a.name}</strong>
                <span className="hm-muted">{tierLabels[a.tier]}</span>
              </>
            )
            return (
              <li key={a.id}>
                {a.href ? (
                  <a href={a.href} target="_blank" rel="noreferrer" className="ev-ally">
                    {body}
                  </a>
                ) : (
                  <span className="ev-ally">{body}</span>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

function Venue({ venue }: { venue: EventContent["venue"] }) {
  if (!venue.mapEmbedSrc) return null
  return (
    <section id="ubicacion" className="ev-venue" aria-labelledby="ev-venue-title">
      <div className="hm-wrap ev-venue-grid">
        <div>
          <h2 id="ev-venue-title" className="hm-serif hm-h2 hm-h2-sm">
            {venue.heading}
          </h2>
          <p className="hm-lede">{venue.display}</p>
        </div>
        <iframe src={venue.mapEmbedSrc} title={`Mapa de ${venue.name}`} loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      </div>
    </section>
  )
}

function Answer({ item }: { item: FaqItem }) {
  const external = item.href?.startsWith("http")
  return (
    <p>
      {item.answer}
      {item.href && item.linkLabel ? (
        <>
          {" "}
          <a href={item.href} {...(external ? { target: "_blank", rel: "noreferrer" } : {})}>
            {item.linkLabel}
          </a>
          .
        </>
      ) : null}
    </p>
  )
}

function Questions({ faq }: { faq: EventContent["faq"] }) {
  return (
    <section id="faq" className="hm-faq" aria-labelledby="ev-faq-title">
      <div className="hm-wrap hm-faq-grid">
        <h2 id="ev-faq-title" className="hm-serif hm-h2">
          {faq.heading}
        </h2>
        <div className="hm-faq-list">
          {faq.items.map((item) => (
            <details key={item.id} className="hm-faq-item">
              <Summary>{item.question}</Summary>
              <Answer item={item} />
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
