import { ProjectsGallery } from "@/components/projects/projects-gallery"
import { FooterSection } from "@/components/sections/footer"
import { projectsCopy } from "@/content/projects"
import { PROJECTS_PATH, PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"
import { listPublishedProjects } from "@/lib/projects/data"
import { projectsMetadata } from "@/lib/projects/seo"
import "@/components/projects/projects.css"

export const revalidate = 3600

export const metadata = projectsMetadata({
  title: projectsCopy.seo.title,
  description: projectsCopy.seo.description,
  path: PROJECTS_PATH,
})

export default async function ProjectsPage() {
  const projects = await listPublishedProjects()
  const copy = projectsCopy

  return (
    <main id="inicio">
      <section className="wall projects-wall" aria-labelledby="proyectos-title">
        <div className="projects-head">
          <div>
            <p className="section-eyebrow">{copy.eyebrow}</p>
            <h1 id="proyectos-title" className="wall-title shout">
              {copy.heading}
            </h1>
            <p className="lede">
              {copy.lede} <strong>{copy.ledeStrong}</strong>
            </p>
          </div>
          <a className="band" href={PROJECTS_SUBMIT_PATH} data-cta="proyectos-head">
            {copy.submitLabel}
          </a>
        </div>
        <ProjectsGallery projects={projects} />
      </section>

      <section className="wall wall-deep" aria-labelledby="proyectos-mid">
        <div className="projects-mid">
          <div>
            <h2 id="proyectos-mid" className="projects-mid-title">
              {copy.midHeading}
            </h2>
            <p className="lede">{copy.midLede}</p>
          </div>
          <a className="band" href={PROJECTS_SUBMIT_PATH} data-cta="proyectos-mid">
            {copy.submitLabel}
          </a>
        </div>
      </section>
      <FooterSection />
    </main>
  )
}
