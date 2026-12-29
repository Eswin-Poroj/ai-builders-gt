import Image from "next/image"
import Link from "next/link"
import { CalendarMenu } from "@/components/home/calendar-menu"
import { CHARLAS_SEASON, HOME_LINKS } from "@/content/home"
import { buildStrip, dayLabel, gtTimeLabel, speakerSlug, type Talk } from "@/lib/charlas/feed"
import { LUMA_ICS_URL } from "@/lib/charlas/luma-feed"
import { CHARLAS_PATH, joinNames, talkPath, talkRecording } from "@/lib/charlas/pages"

function DateMark({ dateKey, time }: { dateKey: string; time: string }) {
  const { day, month } = dayLabel(dateKey)
  return (
    <span className="hm-date">
      <span className="hm-serif hm-date-day">{day}</span>
      <span className="hm-date-rest">
        {month} · {time}
      </span>
    </span>
  )
}

function TalkCard({
  talk,
  upcoming,
  photos,
  recordings,
}: {
  talk: Talk
  upcoming: boolean
  photos: Record<string, string>
  recordings: Record<string, string>
}) {
  const lead = talk.speakers[0]
  const photo = photos[speakerSlug(lead)]
  const names = joinNames(talk.speakers)
  // Las próximas van directo a Luma para anotarse; las pasadas, a su página con el video.
  const recording = upcoming ? "" : talkRecording(talk, recordings)
  const cta = upcoming ? "Anotarme en Luma" : recording ? "Ver grabación" : "Ver la charla"
  const body = (
    <>
      <span className="hm-talk-top">
        <DateMark dateKey={talk.dateKey} time={gtTimeLabel(talk.start)} />
        {photo ? (
          <Image src={photo} alt="" width={128} height={128} sizes="64px" className="hm-talk-face" unoptimized={photo.startsWith("http")} />
        ) : (
          <span className="hm-serif hm-talk-face hm-talk-initial" aria-hidden="true">
            {lead[0]}
          </span>
        )}
      </span>
      {upcoming && <span className="hm-pill">Próxima</span>}
      <span className="hm-serif hm-talk-topic">{talk.topic}</span>
      <span className="hm-talk-who">
        con <strong>{names}</strong>
      </span>
      <span className="hm-talk-cta">
        {recording && (
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="currentColor" d="M8 5v14l11-7z" />
          </svg>
        )}
        {cta}
      </span>
    </>
  )
  if (upcoming && talk.url) {
    return (
      <a href={talk.url} target="_blank" rel="noreferrer" className="hm-talk" data-upcoming>
        {body}
      </a>
    )
  }
  return (
    <Link href={talkPath(talk)} className="hm-talk" data-upcoming={upcoming || undefined}>
      {body}
    </Link>
  )
}

/** Franja de Builders en Vivo, armada con el calendario de Luma. */
export function CharlasStrip({
  talks,
  now,
  photos,
  recordings,
}: {
  talks: Talk[]
  now: Date
  photos: Record<string, string>
  recordings: Record<string, string>
}) {
  const items = buildStrip(talks, now, CHARLAS_SEASON, 3)

  return (
    <section id="charlas" className="hm-charlas" aria-labelledby="hm-charlas-title">
      <div className="hm-wrap hm-charlas-head">
        <div>
          <h2 id="hm-charlas-title" className="hm-serif hm-h2">
            Cada martes, alguien cuenta cómo lo hizo
          </h2>
          <p className="hm-lede">Builders en Vivo, a las 6:00 pm por Google Meet. Todo queda grabado en YouTube.</p>
        </div>
        <div className="hm-charlas-actions">
          <CalendarMenu icsUrl={LUMA_ICS_URL} />
          <a href={HOME_LINKS.recordings} target="_blank" rel="noreferrer" className="hm-btn hm-btn-ghost">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="M8 5v14l11-7z" />
            </svg>
            Ver grabaciones
          </a>
          <Link href={CHARLAS_PATH} className="hm-btn hm-btn-ghost">
            Todas las charlas
          </Link>
        </div>
      </div>

      <div className="hm-strip" tabIndex={0} role="region" aria-label="Charlas de Builders en Vivo">
        <ul>
          {items.map((item, i) => {
            switch (item.kind) {
              case "talk":
                return (
                  <li key={item.talk.uid + item.talk.dateKey} className="hm-slot">
                    <TalkCard talk={item.talk} upcoming={item.upcoming} photos={photos} recordings={recordings} />
                  </li>
                )
              case "open":
                return (
                  <li key={item.dateKey} className="hm-slot">
                    <div className="hm-open">
                      <DateMark dateKey={item.dateKey} time="6:00 pm" />
                      <span className="hm-serif hm-open-title">Este martes está libre</span>
                      <span className="hm-muted">Todavía no hay speaker. Puede ser tu charla.</span>
                      <Link href={HOME_LINKS.proposeTalk} className="hm-btn hm-btn-mint">
                        Proponer una charla
                      </Link>
                    </div>
                  </li>
                )
              case "reserved":
                return (
                  <li key={item.dateKey} className="hm-slot">
                    <div className="hm-reserved">
                      <DateMark dateKey={item.dateKey} time="6:00 pm" />
                      <span className="hm-serif hm-open-title">{item.label}</span>
                      <span className="hm-muted">Los detalles salen primero en el grupo.</span>
                    </div>
                  </li>
                )
              case "break":
                return (
                  <li key={`break-${i}`} className="hm-slot hm-slot-narrow">
                    <div className="hm-break">
                      <span className="hm-serif">Pausa</span>
                      <span>{item.label}</span>
                    </div>
                  </li>
                )
              case "divider":
                return (
                  <li key="divider" className="hm-divider">
                    <span>Ya pasaron</span>
                  </li>
                )
            }
          })}
        </ul>
      </div>
      <p className="hm-wrap hm-hint">Deslizá para ver las charlas anteriores.</p>
    </section>
  )
}
