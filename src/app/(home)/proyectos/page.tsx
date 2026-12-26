import Link from "next/link"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { ProjectsGallery } from "@/components/projects/projects-gallery"
import { projectsCopy } from "@/content/projects"
import { PROJECTS_PATH, PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"
import { listProjectStats, listPublishedProjects } from "@/lib/projects/data"
import { projectsMetadata } from "@/lib/projects/seo"
import "@/components/projects/proyectos.css"

export const revalidate = 3600

export const metadata = projectsMetadata({
  title: projectsCopy.seo.title,
  description: projectsCopy.seo.description,
  path: PROJECTS_PATH,
})

export default async function ProjectsPage() {
  const [projects, stats] = await Promise.all([listPublishedProjects(), listProjectStats()])
  const copy = projectsCopy

  return (
    <div className="pr">
      <HomeNav base="/" />
      <main id="inicio">
        <section className="hm-wrap pr-hero" aria-labelledby="proyectos-title">
          <div>
            <p className="hm-kicker">{copy.eyebrow}</p>
            <h1 id="proyectos-title" className="hm-serif pr-title">
              {copy.heading}
            </h1>
            <p className="pr-lede">{copy.lede}</p>
          </div>
          <Link className="hm-btn hm-btn-mint hm-btn-lg" href={PROJECTS_SUBMIT_PATH} data-cta="proyectos-head">
            {copy.submitLabel}
          </Link>
        </section>

        <section className="hm-wrap pr-list" aria-label="Lista de proyectos">
          <ProjectsGallery projects={projects} stats={stats} />
        </section>

        {/* Con la lista vacía, la tarjeta de arriba ya invita a mandar el primero. */}
        {projects.length > 0 ? (
          <section className="hm-join-wrap pr-join-wrap" aria-labelledby="proyectos-mid">
            <div className="hm-join">
              <div>
                <h2 id="proyectos-mid" className="hm-serif hm-join-title">
                  {copy.midHeading}
                </h2>
                <p>{copy.midLede}</p>
              </div>
              <Link className="hm-btn hm-btn-mint hm-btn-lg" href={PROJECTS_SUBMIT_PATH} data-cta="proyectos-mid">
                {copy.submitLabel}
              </Link>
            </div>
          </section>
        ) : null}
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
