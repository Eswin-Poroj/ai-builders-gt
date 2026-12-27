import { decideTalkAction } from "@/app/actions/admin"
import { DecisionList, type DecisionItem } from "@/components/admin/decision-list"
import { Filters } from "@/components/admin/filters"
import { adminCopy as copy } from "@/content/admin"
import { FORMATS, LEVELS } from "@/lib/charlas/proposal"
import { adminApp } from "@/lib/admin/container"
import { TALK_DECISION, TALK_STATUS, isTalkStatus, type TalkStatus } from "@/lib/admin/domain/constants"
import type { TalkProposal } from "@/lib/admin/domain/types"
import { initials, orList, talkDate } from "@/lib/admin/format"
import { signedPhotoUrls } from "@/lib/admin/infrastructure/photos"
import { ADMIN_FILTER_PARAM, ADMIN_TALKS_PATH } from "@/lib/admin/paths"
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

/** Propuestas de charla por estado; las nuevas, de la más vieja a la más nueva. */
export default async function AdminTalksPage({ searchParams }: PageProps) {
  const { supabase } = await requireAdmin(ADMIN_TALKS_PATH)
  const raw = (await searchParams)[ADMIN_FILTER_PARAM]
  const status: TalkStatus = isTalkStatus(raw) ? raw : TALK_STATUS.nueva
  const result = await adminApp(supabase).listTalks(status)
  const photos = result.ok ? await signedPhotoUrls(result.value.flatMap((t) => (t.photoPath ? [t.photoPath] : []))) : {}

  const items: DecisionItem[] = result.ok
    ? result.value.map((talk) => ({
        key: talk.id,
        content: <TalkCard talk={talk} photo={talk.photoPath ? (photos[talk.photoPath] ?? null) : null} />,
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
      <Filters
        label={copy.talks.filtersLabel}
        options={Object.values(TALK_STATUS).map((s) => ({
          href: `${ADMIN_TALKS_PATH}?${ADMIN_FILTER_PARAM}=${s}`,
          label: copy.talks.filters[s],
          current: s === status,
        }))}
      />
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
