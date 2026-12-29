import Link from "next/link"
import { notFound } from "next/navigation"
import { JsonLdScript } from "@/components/json-ld-script"
import { BookCover } from "@/components/perfil/book-cover"
import { BuilderMark } from "@/components/projects/builder-mark"
import { ProjectCard } from "@/components/projects/project-card"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { community } from "@/content/community"
import { buildersLaunch, projectsCopy } from "@/content/projects"
import { bookStore } from "@/lib/builders/books"
import { getTalkRecordings } from "@/lib/builders/data"
import { linkList } from "@/lib/builders/links"
import { buildTrail } from "@/lib/builders/trail"
import { getTalks } from "@/lib/charlas/luma-feed"
import { gtDateKey, longDateLabel, pastSpeakers, type Talk } from "@/lib/charlas/feed"
import {
  PROJECTS_PATH,
  PROJECTS_SUBMIT_PATH,
  builderPath,
  projectPath,
} from "@/lib/projects/constants"
import { getPublishedBuilder, listPublishedBuilderHandles } from "@/lib/projects/data"
import { projectsMetadata } from "@/lib/projects/seo"
import { profileJsonLd } from "@/lib/seo/structured-data"
import { SITE_URL } from "@/lib/site"
import { TOPIC_LABEL } from "@/lib/topics"
import "@/components/projects/proyectos.css"

export const revalidate = 3600

type PageProps = {
  params: Promise<{ handle: string }>
}

export async function generateStaticParams() {
  const handles = await listPublishedBuilderHandles()
  return handles.map((handle) => ({ handle }))
}

export async function generateMetadata({ params }: PageProps) {
  const { handle } = await params
  const builder = await getPublishedBuilder(handle)
  if (!builder) return {}
  return projectsMetadata({
    title: `${builder.name} · Builders de AI Builders GT`,
    description: builder.headline
      ? `${builder.name}, ${builder.headline}. Su perfil en AI Builders GT, la comunidad de builders con IA en Guatemala.`
      : `${builder.name} en AI Builders GT, la comunidad de builders con IA en Guatemala.`,
    path: builderPath(handle),
    indexable: buildersLaunch.indexable,
  })
}

export default async function BuilderPage({ params }: PageProps) {
  const { handle } = await params
  const builder = await getPublishedBuilder(handle)
  if (!builder) notFound()

  const copy = projectsCopy.builder
  const links = linkList(builder.links).filter((l) => l.href.startsWith("https://"))
  const firstName = builder.name.split(/\s+/)[0]

  const [talks, recordings] = await Promise.all([
    builder.speakerKey ? getTalks() : Promise.resolve([] as Talk[]),
    builder.speakerKey ? getTalkRecordings() : Promise.resolve({} as Record<string, string>),
  ])
  const speaker = builder.speakerKey
    ? pastSpeakers(talks, new Date()).find((item) => item.slug === builder.speakerKey)
    : undefined
  const trail = buildTrail({
    milestones: builder.milestones,
    talks: speaker?.talks ?? [],
    recordings,
    projects: builder.projectDates.map((project) => ({
      title: project.title,
      href: projectPath(project.slug),
      date: gtDateKey(new Date(project.publishedAt)),
    })),
  })

  const structured = profileJsonLd({
    siteUrl: SITE_URL,
    path: builderPath(handle),
    name: builder.name,
    headline: builder.headline,
    bio: builder.bio,
    location: builder.location,
    imageUrl: builder.avatarUrl,
    sameAs: links.map((l) => l.href),
    orgName: community.name,
  })

  return (
    <div className="pr">
      <JsonLdScript data={structured} />
      <HomeNav base="/" />
      <main id="inicio">
        <section className="hm-wrap pr-builder" aria-labelledby="builder-title">
          <Link className="pr-back" href={PROJECTS_PATH}>
            ← {projectsCopy.detail.back}
          </Link>
          <div className="pr-builder-grid">
            <BuilderMark name={builder.name} avatarUrl={builder.avatarUrl} size="lg" />
            <div className="pr-builder-main">
              <h1 id="builder-title" className="hm-serif pr-title pr-title-detail">
                {builder.name}
              </h1>
              {builder.headline || builder.location ? (
                <p className="pr-builder-role">
                  {[builder.headline, builder.location].filter(Boolean).join(" · ")}
                </p>
              ) : null}
              {builder.bio ? <p className="pr-lede">{builder.bio}</p> : null}
              {builder.topics.length > 0 ? (
                <p className="hm-tags" aria-label={copy.topics}>
                  {builder.topics.map((topic) => (
                    <span key={topic} className="hm-tag">
                      {TOPIC_LABEL[topic]}
                    </span>
                  ))}
                </p>
              ) : null}
              {builder.books.length > 0 ? (
                <dl className="pr-builder-facts">
                  <div>
                    <dt>{copy.books}</dt>
                    <dd>
                      <ul className="pr-books">
                        {builder.books.map((book) => {
                          const store = book.url ? bookStore(book.url) : null
                          return (
                            <li key={book.title} className="pr-book">
                              <BookCover isbn={book.isbn} cover={book.cover} title={book.title} size="S" />
                              <span className="pr-book-text">
                                <span className="pr-book-title">{book.title}</span>
                                {book.author ? <span className="pr-book-author">{book.author}</span> : null}
                                {store && book.url ? (
                                  <a
                                    className="pr-book-buy"
                                    href={book.url}
                                    target="_blank"
                                    rel="nofollow ugc noopener noreferrer"
                                  >
                                    {copy.buyIn(store.label)} ↗
                                  </a>
                                ) : null}
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                    </dd>
                  </div>
                </dl>
              ) : null}
              {links.length > 0 ? (
                <p className="hm-tags">
                  {links.map(({ key, label, href }) => (
                    <a
                      key={key}
                      className="hm-tag hm-tag-link"
                      href={href}
                      target="_blank"
                      rel="nofollow ugc noopener noreferrer"
                    >
                      {label} ↗
                    </a>
                  ))}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {builder.projects.length > 0 ? (
          <section className="hm-wrap pr-list" aria-labelledby="builder-projects">
            <h2 id="builder-projects" className="hm-serif hm-h2 hm-h2-sm">
              {copy.projectsOf} {firstName}
            </h2>
            <div className="pr-grid pr-grid-gap">
              {builder.projects.map((project) => (
                <ProjectCard key={project.slug} project={project} />
              ))}
            </div>
          </section>
        ) : null}

        {trail.length > 0 ? (
          <section className="hm-wrap pr-list" aria-labelledby="builder-trail">
            <h2 id="builder-trail" className="hm-serif hm-h2 hm-h2-sm">
              {copy.trail}
            </h2>
            <ol className="pr-trail">
              {trail.map((entry, index) => (
                <li key={`${entry.date}-${index}`}>
                  <time dateTime={entry.date}>{longDateLabel(entry.date)}</time>
                  <span>
                    {entry.href ? (
                      entry.href.startsWith("/") ? (
                        <Link href={entry.href}>{entry.what}</Link>
                      ) : (
                        <a href={entry.href} target="_blank" rel="noopener noreferrer">
                          {entry.what}
                          {entry.kind === "charla" ? ` · ${copy.watchTalk}` : ""} ↗
                        </a>
                      )
                    ) : (
                      entry.what
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <section className="hm-join-wrap pr-join-wrap" aria-labelledby="builder-mid">
          <div className="hm-join">
            <div>
              <h2 id="builder-mid" className="hm-serif hm-join-title">
                {copy.midHeading}
              </h2>
              <p>{copy.midLede}</p>
            </div>
            <Link className="hm-btn hm-btn-mint hm-btn-lg" href={PROJECTS_SUBMIT_PATH} data-cta="builder-mid">
              {projectsCopy.submitLabel}
            </Link>
          </div>
        </section>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
