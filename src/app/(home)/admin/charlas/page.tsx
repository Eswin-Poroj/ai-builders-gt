import { decideTalkAction } from "@/app/actions/admin"
import { DecisionList, type DecisionItem } from "@/components/admin/decision-list"
import { Filters } from "@/components/admin/filters"
import { adminCopy as copy } from "@/content/admin"
import { TalkTools } from "@/components/admin/talk-tools"
import { CHARLAS_SEASON } from "@/content/home"
import { FORMATS, LEVELS } from "@/lib/charlas/proposal"
import { dayLabel, gtDateKey } from "@/lib/charlas/feed"
import { adminApp } from "@/lib/admin/container"
import { TALK_DECISION, TALK_STATUS, isTalkStatus, type TalkStatus } from "@/lib/admin/domain/constants"
import { scheduleOptions, type SeasonSlot } from "@/lib/admin/domain/season"
import { contactEmail, handleFromName } from "@/lib/admin/domain/speaker"
import type { TalkProposal } from "@/lib/admin/domain/types"
import { andList, initials, orList, talkDate } from "@/lib/admin/format"
import { signedPhotoUrls } from "@/lib/admin/infrastructure/photos"
import { ADMIN_FILTER_PARAM, ADMIN_TALKS_PATH, SEASON_FILTER } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"

type PageProps = { searchParams: Promise<Record<string, string | string[] | undefined>> }

const label = (options: readonly { value: string; label: string }[], value: string) =>
  options.find((o) => o.value === value)?.label ?? value

function External({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} className="ad-btn ad-btn-sm" target="_blank" rel="noopener noreferrer">
      {children}
      <span className="ad-sr"> {copy.newTab}</span>
    </a>
  )
}

function TalkCard({ talk, photo }: { talk: TalkProposal; photo: string | null }) {
  return (
    <>
      <div className="ad-person">
        {photo ? (
          // Una URL firmada de 10 minutos: next/image no sirve para esto.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="ad-avatar" width={56} height={56} />
        ) : (
          <span className="ad-avatar" aria-hidden="true">
            {initials(talk.speakerName)}
          </span>
        )}
        <div>
          <p className="ad-h2">{talk.speakerName}</p>
          {talk.speakerRole ? <p className="ad-muted">{talk.speakerRole}</p> : null}
        </div>
      </div>
      <h2 className="ad-card-title">{talk.title}</h2>
      {talk.takeaways.length > 0 ? (
        <div>
          <h3 className="ad-h3">{copy.talks.takeaways}</h3>
          <ul className="ad-team">
            {talk.takeaways.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div>
        <h3 className="ad-h3">{copy.talks.bio}</h3>
        <p className="ad-prose">{talk.bio}</p>
      </div>
      <dl className="ad-facts">
        <div>
          <dt>{copy.talks.dates}</dt>
          <dd>{orList(talk.preferredDates.map(talkDate))}</dd>
        </div>
        <div>
          <dt>{copy.talks.format}</dt>
          <dd>
            {label(FORMATS, talk.format)}. {label(LEVELS, talk.level)}.
          </dd>
        </div>
        <div>
          <dt>{copy.talks.contact}</dt>
          <dd>{talk.contact}</dd>
        </div>
      </dl>
      {talk.profileUrl || talk.previousTalkUrl ? (
        <div className="ad-links">
          {talk.profileUrl ? <External href={talk.profileUrl}>{copy.talks.links.profile}</External> : null}
          {talk.previousTalkUrl ? <External href={talk.previousTalkUrl}>{copy.talks.links.previous}</External> : null}
        </div>
      ) : null}
      {talk.notes ? (
        <p className="ad-note">
          <strong>{copy.talks.notes}</strong> {talk.notes}
        </p>
      ) : null}
    </>
  )
}

const filterHref = (value: string) => `${ADMIN_TALKS_PATH}?${ADMIN_FILTER_PARAM}=${value}`

function SlotBody({ slot, unscheduled }: { slot: SeasonSlot; unscheduled: number }) {
  const season = copy.talks.season
  switch (slot.kind) {
    case "luma":
      return (
        <>
          <p className="ad-slot-kind">{season.luma}</p>
          <p className="ad-slot-title">{season.withSpeakers(slot.topic, andList(slot.speakers))}</p>
          {slot.url ? (
            <a href={slot.url} className="ad-link" target="_blank" rel="noopener noreferrer">
              {season.lumaLink}
              <span className="ad-sr"> {copy.newTab}</span>
            </a>
          ) : null}
        </>
      )
    case "scheduled":
      return (
        <>
          <p className="ad-slot-kind">{season.scheduled}</p>
          <p className="ad-slot-title">{season.withSpeakers(slot.title, slot.speakerName)}</p>
          <p className="ad-muted">{season.missingLuma}</p>
        </>
      )
    case "open":
      return (
        <>
          <p className="ad-slot-kind">{season.open}</p>
          {unscheduled > 0 ? (
            <a href={filterHref(TALK_STATUS.aceptada)} className="ad-link">
              {season.unscheduled(unscheduled)}
            </a>
          ) : null}
        </>
      )
    case "break":
      return (
        <>
          <p className="ad-slot-kind">{season.pause}</p>
          <p className="ad-muted">{slot.label}</p>
        </>
      )
    case "reserved":
      return (
        <>
          <p className="ad-slot-kind">{season.reserved}</p>
          <p className="ad-muted">{slot.label}</p>
        </>
      )
  }
}

function SeasonList({ calendar, unscheduled }: { calendar: SeasonSlot[]; unscheduled: number }) {
  return (
    <ol className="ad-season">
      {calendar.map((slot) => {
        const { day, month } = dayLabel(slot.dateKey)
        return (
          <li key={slot.dateKey} className="ad-slot" data-kind={slot.kind}>
            <p className="ad-slot-date" aria-label={talkDate(slot.dateKey)}>
              <span className="ad-slot-day" aria-hidden="true">
                {day}
              </span>
              <span className="ad-slot-month" aria-hidden="true">
                {month}
              </span>
            </p>
            <div className="ad-slot-body">
              <SlotBody slot={slot} unscheduled={unscheduled} />
            </div>
          </li>
        )
      })}
    </ol>
  )
}

type Filter = TalkStatus | typeof SEASON_FILTER

/** Propuestas de charla por estado, y la temporada: qué tiene cada uno de los próximos martes. */
export default async function AdminTalksPage({ searchParams }: PageProps) {
  const { supabase } = await requireAdmin(ADMIN_TALKS_PATH)
  const raw = (await searchParams)[ADMIN_FILTER_PARAM]
  const filter: Filter = raw === SEASON_FILTER ? SEASON_FILTER : isTalkStatus(raw) ? raw : TALK_STATUS.nueva
  const app = adminApp(supabase)
  const today = gtDateKey(new Date())

  const filters = (
    <Filters
      label={copy.talks.filtersLabel}
      options={[
        ...Object.values(TALK_STATUS).map((s) => ({ href: filterHref(s), label: copy.talks.filters[s], current: s === filter })),
        { href: filterHref(SEASON_FILTER), label: copy.talks.season.filter, current: filter === SEASON_FILTER },
      ]}
    />
  )

  if (filter === SEASON_FILTER) {
    const season = await app.getSeason({ today, season: CHARLAS_SEASON })
    return (
      <div className="ad-stack">
        <h1 className="ad-title">{copy.talks.title}</h1>
        {filters}
        <h2 className="ad-h2">{copy.talks.season.title}</h2>
        <p className="ad-muted">{copy.talks.season.lede}</p>
        {season.ok ? (
          <SeasonList calendar={season.value.calendar} unscheduled={season.value.unscheduled.length} />
        ) : (
          <p className="ad-alert" role="alert">
            {copy.talks.season.error}
          </p>
        )}
      </div>
    )
  }

  const status = filter
  // Las aceptadas también necesitan el calendario, para ofrecer los martes libres.
  const season = status === TALK_STATUS.aceptada ? await app.getSeason({ today, season: CHARLAS_SEASON }) : null
  const result = season ? (season.ok ? { ok: true as const, value: season.value.accepted } : season) : await app.listTalks(status)
  const calendar = season?.ok ? season.value.calendar : []
  const photos = result.ok ? await signedPhotoUrls(result.value.flatMap((t) => (t.photoPath ? [t.photoPath] : []))) : {}

  const items: DecisionItem[] = result.ok
    ? result.value.map((talk) => ({
        key: talk.id,
        content: (
          <>
            <TalkCard talk={talk} photo={talk.photoPath ? (photos[talk.photoPath] ?? null) : null} />
            {status === TALK_STATUS.aceptada ? (
              <TalkTools
                id={talk.id}
                scheduledOn={talk.scheduledOn}
                options={scheduleOptions(calendar, talk.scheduledOn)}
                builderHandle={talk.builderHandle}
                suggestedHandle={handleFromName(talk.speakerName)}
                claimEmail={contactEmail(talk.contact)}
              />
            ) : null}
          </>
        ),
        fields: { id: talk.id, title: talk.title },
        decisions:
          status === TALK_STATUS.nueva
            ? [
                { value: TALK_DECISION.discard, label: copy.talks.discard },
                { value: TALK_DECISION.accept, label: copy.talks.accept, tone: "lilac" as const },
              ]
            : [{ value: TALK_DECISION.undo, label: copy.talks.reopen }],
        effect: status === TALK_STATUS.nueva ? copy.talks.effect : undefined,
      }))
    : []

  return (
    <div className="ad-stack">
      <h1 className="ad-title">{copy.talks.title}</h1>
      {filters}
      {result.ok ? (
        <DecisionList action={decideTalkAction} items={items} empty={copy.talks.empty[status]} withNote={status === TALK_STATUS.nueva} />
      ) : (
        <p className="ad-alert" role="alert">
          {copy.talks.error}
        </p>
      )}
    </div>
  )
}
