import Link from "next/link"
import { notFound } from "next/navigation"
import { BuilderMark } from "@/components/projects/builder-mark"
import { ProjectCard } from "@/components/projects/project-card"
import { FooterSection } from "@/components/sections/footer"
import { projectsCopy } from "@/content/projects"
import {
  LINK_LABEL,
  PROJECTS_PATH,
  PROJECTS_SUBMIT_PATH,
  builderPath,
} from "@/lib/projects/constants"
import { getPublishedBuilder, listPublishedBuilderHandles } from "@/lib/projects/data"
import { projectsMetadata } from "@/lib/projects/seo"
import "@/components/projects/projects.css"

export const revalidate = 3600

type PageProps = {
  params: Promise<{ handle: string }>
}

const LINK_ORDER = ["linkedin", "github", "website", "x", "instagram"] as const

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
    description: builder.headline ?? `Proyectos de ${builder.name} en AI Builders GT.`,
    path: builderPath(handle),
  })
}

export default async function BuilderPage({ params }: PageProps) {
  const { handle } = await params
  const builder = await getPublishedBuilder(handle)
  if (!builder) notFound()

  const copy = projectsCopy.builder
  const links = LINK_ORDER.flatMap((kind) => {
    const href = builder.links[kind]
    return href && href.startsWith("https://") ? [[kind, href] as const] : []
  })
  const firstName = builder.name.split(/\s+/)[0]

  return (
    <main id="inicio">
      <section className="wall projects-wall" aria-labelledby="builder-title">
        <Link className="projects-crumb" href={PROJECTS_PATH}>
          ← {projectsCopy.detail.back}
        </Link>
        <div className="builder-head">
          <BuilderMark name={builder.name} avatarUrl={builder.avatarUrl} size="lg" />
          <div>
            <p className="section-eyebrow">{copy.eyebrow}</p>
            <h1 id="builder-title" className="wall-title shout">
              {builder.name}
            </h1>
            {builder.headline || builder.location ? (
              <p className="lede">
                {builder.headline ? <strong>{builder.headline}</strong> : null}
                {builder.headline && builder.location ? " · " : null}
                {builder.location}
              </p>
            ) : null}
            {builder.bio ? <p className="lede">{builder.bio}</p> : null}
            {links.length > 0 ? (
              <p className="project-links">
                {links.map(([kind, href]) => (
                  <a
                    key={kind}
                    className="chip"
                    href={href}
                    target="_blank"
                    rel="nofollow ugc noopener noreferrer"
                  >
                    {LINK_LABEL[kind]} ↗
                  </a>
                ))}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {builder.projects.length > 0 ? (
        <section className="wall" aria-labelledby="builder-projects">
          <h2 id="builder-projects" className="projects-mid-title">
            {copy.projectsOf} {firstName}
          </h2>
          <div className="projects-grid">
            {builder.projects.map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="wall wall-deep" aria-labelledby="builder-mid">
        <div className="projects-mid">
          <div>
            <h2 id="builder-mid" className="projects-mid-title">
              {copy.midHeading}
            </h2>
            <p className="lede">{copy.midLede}</p>
          </div>
          <a className="band" href={PROJECTS_SUBMIT_PATH} data-cta="builder-mid">
            {projectsCopy.submitLabel}
          </a>
        </div>
      </section>
      <FooterSection />
    </main>
  )
}
