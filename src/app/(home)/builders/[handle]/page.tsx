import Link from "next/link"
import { notFound } from "next/navigation"
import { BuilderMark } from "@/components/projects/builder-mark"
import { ProjectCard } from "@/components/projects/project-card"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { projectsCopy } from "@/content/projects"
import {
  LINK_LABEL,
  PROJECTS_PATH,
  PROJECTS_SUBMIT_PATH,
  builderPath,
} from "@/lib/projects/constants"
import { getPublishedBuilder, listPublishedBuilderHandles } from "@/lib/projects/data"
import { projectsMetadata } from "@/lib/projects/seo"
import "@/components/projects/proyectos.css"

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
    <div className="pr">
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
              {links.length > 0 ? (
                <p className="hm-tags">
                  {links.map(([kind, href]) => (
                    <a
                      key={kind}
                      className="hm-tag hm-tag-link"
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
