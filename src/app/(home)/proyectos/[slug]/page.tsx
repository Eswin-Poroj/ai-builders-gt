import Link from "next/link"
import { notFound } from "next/navigation"
import { Conversation } from "@/components/interaction/conversation"
import { InteractionProvider } from "@/components/interaction/interaction-context"
import { OfferNeedButton, OfferNotice, OfferSheet } from "@/components/interaction/offer-sheet"
import { ReactionBar } from "@/components/interaction/reaction-bar"
import { EditProjectLink } from "@/components/projects/edit-project-link"
import { BuilderMark } from "@/components/projects/builder-mark"
import { ProjectCover } from "@/components/projects/project-cover"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { YoutubeFacade } from "@/components/ui/youtube-facade"
import { projectsCopy } from "@/content/projects"
import { editionPath } from "@/content/edition-index"
import { getEdition } from "@/content/editions"
import {
  PROJECTS_PATH,
  STAGE_LABEL,
  builderPath,
  projectPath,
} from "@/lib/projects/constants"
import { getPublishedProject, listPublishedProjects } from "@/lib/projects/data"
import { projectsMetadata } from "@/lib/projects/seo"
import { TOPIC_LABEL } from "@/lib/topics"
import { youtubeVideoId } from "@/lib/youtube"
import "@/components/projects/proyectos.css"

export const revalidate = 3600

type PageProps = {
  params: Promise<{ slug: string }>
}

const EXTERNAL = { target: "_blank", rel: "nofollow ugc noopener noreferrer" } as const

export async function generateStaticParams() {
  const projects = await listPublishedProjects()
  return projects.map((project) => ({ slug: project.slug }))
}

export async function generateMetadata({ params }: PageProps) {
  const { slug } = await params
  const project = await getPublishedProject(slug)
  if (!project) return {}
  return projectsMetadata({
    title: `${project.title} · Proyectos AI Builders GT`,
    description: project.oneLiner,
    path: projectPath(slug),
  })
}

export default async function ProjectPage({ params }: PageProps) {
  const { slug } = await params
  const project = await getPublishedProject(slug)
  if (!project) notFound()

  const copy = projectsCopy.detail
  const videoId = project.videoUrl ? youtubeVideoId(project.videoUrl) : null
  const links = [
    [copy.repo, project.repoUrl],
    [copy.demo, project.demoUrl],
    [copy.video, videoId ? null : project.videoUrl],
    [copy.press, project.pressUrl],
  ].filter((entry): entry is [string, string] => Boolean(entry[1]))
  const primary = links[0]
  const edition = project.editionSlug ? getEdition(project.editionSlug) : null
  // "Echale la mano a …": el primer nombre de quien encabeza el equipo.
  const ownerName = project.builders[0]?.name.split(/\s+/)[0] ?? project.title

  return (
    <div className="pr">
      <HomeNav base="/" />
      <main id="inicio">
        <InteractionProvider slug={project.slug} ownerName={ownerName}>
        <section className="hm-wrap pr-detail-hero" aria-labelledby="proyecto-title">
          <div className="pr-detail-copy">
            <Link className="pr-back" href={PROJECTS_PATH}>
              ← {copy.back}
            </Link>
            <span className="pr-stage pr-stage-inline">{STAGE_LABEL[project.stage]}</span>
            <h1 id="proyecto-title" className="hm-serif pr-title pr-title-detail">
              {project.title}
            </h1>
            <p className="pr-lede">{project.oneLiner}</p>
            <ReactionBar />
            <OfferNotice />
            <EditProjectLink slug={project.slug} label={copy.edit} />
            {primary ? (
              <a className="hm-btn hm-btn-mint hm-btn-lg" href={primary[1]} data-cta="proyecto" {...EXTERNAL}>
                {primary[0]} ↗
              </a>
            ) : null}
          </div>
          <ProjectCover
            title={project.title}
            slug={project.slug}
            coverUrl={project.coverUrl}
            className="pr-cover-hero"
          />
        </section>

        <section className="pr-detail" aria-label={project.title}>
          <div className="hm-wrap pr-detail-grid">
            <div className="pr-detail-main">
              <h2 className="hm-serif pr-h2">{copy.problem}</h2>
              {project.problem.split(/\n{2,}/).map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
              {videoId ? (
                <>
                  <h2 className="hm-serif pr-h2 pr-gap">{copy.inAction}</h2>
                  <YoutubeFacade videoId={videoId} title={project.title} />
                </>
              ) : null}
              {project.needs.length > 0 ? (
                <>
                  <h2 className="hm-serif pr-h2 pr-gap">
                    {project.title} {copy.seeksHeading}
                  </h2>
                  <p>{copy.seeksLede}</p>
                  <ul className="pr-needs">
                    {project.needs.map((need, index) => (
                      // Los títulos se pueden repetir: la llave es la posición.
                      <li key={index}>
                        <span className="pr-need-title">{need.title}</span>
                        {need.detail ? <span className="pr-need-detail">{need.detail}</span> : null}
                        <OfferNeedButton title={need.title} />
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
              <Conversation />
            </div>

            <aside className="pr-facts-card" aria-label={copy.madeWith}>
              <h2 className="hm-serif pr-h3">{copy.madeWith}</h2>
              <dl className="pr-facts">
                <div>
                  <dt>{copy.stage}</dt>
                  <dd>{STAGE_LABEL[project.stage]}</dd>
                </div>
                <div>
                  <dt>{copy.category}</dt>
                  <dd>{project.topics.map((topic) => TOPIC_LABEL[topic]).join(", ")}</dd>
                </div>
                {project.models.length > 0 ? (
                  <div>
                    <dt>{copy.model}</dt>
                    <dd className="hm-tags">
                      {project.models.map((model) => (
                        <span key={model} className="hm-tag">
                          {model}
                        </span>
                      ))}
                    </dd>
                  </div>
                ) : null}
                {project.stack.length > 0 ? (
                  <div>
                    <dt>{copy.stack}</dt>
                    <dd className="hm-tags">
                      {project.stack.map((item) => (
                        <span key={item} className="hm-tag">
                          {item}
                        </span>
                      ))}
                    </dd>
                  </div>
                ) : null}
                {links.length > 0 ? (
                  <div>
                    <dt>{copy.links}</dt>
                    <dd className="hm-tags">
                      {links.map(([label, href]) => (
                        <a key={href} className="hm-tag hm-tag-link" href={href} {...EXTERNAL}>
                          {label} ↗
                        </a>
                      ))}
                    </dd>
                  </div>
                ) : null}
                {edition ? (
                  <div>
                    <dt>{copy.edition}</dt>
                    <dd>
                      <Link href={editionPath(edition.slug)}>{edition.editionName}</Link>
                    </dd>
                  </div>
                ) : null}
              </dl>

              {project.builders.length > 0 ? (
                <>
                  <h2 className="hm-serif pr-h3 pr-gap">{copy.who}</h2>
                  <ul className="pr-people">
                    {project.builders.map((builder) => (
                      <li key={builder.handle}>
                        <Link className="pr-person" href={builderPath(builder.handle)}>
                          <BuilderMark name={builder.name} />
                          <span>
                            <span className="pr-person-name">{builder.name}</span>
                            <span className="pr-person-role">
                              {[builder.role, builder.headline].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : null}
            </aside>
          </div>
        </section>
          <OfferSheet />
        </InteractionProvider>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
