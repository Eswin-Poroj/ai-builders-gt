import Link from "next/link"
import { notFound } from "next/navigation"
import { BuilderMark } from "@/components/projects/builder-mark"
import { ProjectCover } from "@/components/projects/project-cover"
import { FooterSection } from "@/components/sections/footer"
import { YoutubeFacade } from "@/components/ui/youtube-facade"
import { projectsCopy } from "@/content/projects"
import { editionPath } from "@/content/edition-index"
import { getEdition } from "@/content/editions"
import {
  CATEGORY_LABEL,
  PROJECTS_PATH,
  STAGE_LABEL,
  builderPath,
  projectPath,
} from "@/lib/projects/constants"
import { getPublishedProject, listPublishedProjects } from "@/lib/projects/data"
import { projectsMetadata } from "@/lib/projects/seo"
import { youtubeVideoId } from "@/lib/youtube"
import "@/components/projects/projects.css"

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

  return (
    <main id="inicio">
      <ProjectCover
        title={project.title}
        slug={project.slug}
        coverUrl={project.coverUrl}
        className="project-hero"
      >
        <div className="project-hero-head">
          <Link className="projects-crumb" href={PROJECTS_PATH}>
            ← {copy.back}
          </Link>
          <p>
            <span className="project-tag project-tag--stage">{STAGE_LABEL[project.stage]}</span>
          </p>
          <h1 className="wall-title shout project-hero-title">{project.title}</h1>
          <p className="lede project-hero-line">{project.oneLiner}</p>
          {primary ? (
            <a className="band" href={primary[1]} data-cta="proyecto" {...EXTERNAL}>
              {primary[0]} ↗
            </a>
          ) : null}
        </div>
      </ProjectCover>

      <section className="wall" aria-label={project.title}>
        <div className="project-detail">
          <div className="project-block">
            <h2>{copy.problem}</h2>
            {project.problem.split(/\n{2,}/).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
            {videoId ? (
              <>
                <h2 className="project-block-gap">{copy.inAction}</h2>
                <YoutubeFacade videoId={videoId} title={project.title} />
              </>
            ) : null}
          </div>

          <aside className="project-block" aria-label={copy.madeWith}>
            <h2>{copy.madeWith}</h2>
            <dl className="project-facts">
              <div>
                <dt>{copy.stage}</dt>
                <dd>{STAGE_LABEL[project.stage]}</dd>
              </div>
              <div>
                <dt>{copy.category}</dt>
                <dd>{project.categories.map((category) => CATEGORY_LABEL[category]).join(", ")}</dd>
              </div>
              {project.models.length > 0 ? (
                <div>
                  <dt>{copy.model}</dt>
                  <dd>
                    <ul className="project-models">
                      {project.models.map((model) => (
                        <li key={model}>{model}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ) : null}
              {project.stack.length > 0 ? (
                <div>
                  <dt>{copy.stack}</dt>
                  <dd>
                    <ul className="project-models">
                      {project.stack.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </dd>
                </div>
              ) : null}
              {links.length > 0 ? (
                <div>
                  <dt>{copy.links}</dt>
                  <dd className="project-links">
                    {links.map(([label, href]) => (
                      <a key={href} className="chip" href={href} {...EXTERNAL}>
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
                <h2 className="project-block-gap">{copy.who}</h2>
                <ul className="project-people">
                  {project.builders.map((builder) => (
                    <li key={builder.handle}>
                      <Link className="project-person" href={builderPath(builder.handle)}>
                        <BuilderMark name={builder.name} />
                        <span>
                          <span className="project-person-name">{builder.name}</span>
                          <span className="project-person-role">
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
      <FooterSection />
    </main>
  )
}
