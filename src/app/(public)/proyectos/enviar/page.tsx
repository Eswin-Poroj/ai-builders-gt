import Link from "next/link"
import { SubmitProjectForm } from "@/components/projects/submit-project-form"
import { FooterSection } from "@/components/sections/footer"
import { projectsCopy } from "@/content/projects"
import { PROJECTS_PATH, PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"
import { projectsMetadata } from "@/lib/projects/seo"
import "@/components/projects/projects.css"

export const dynamic = "force-static"

export const metadata = projectsMetadata({
  title: projectsCopy.form.seoTitle,
  description: projectsCopy.seo.description,
  path: PROJECTS_SUBMIT_PATH,
})

export default function SubmitProjectPage() {
  const copy = projectsCopy.form
  return (
    <main id="inicio">
      <section className="wall projects-wall" aria-labelledby="enviar-title">
        <Link className="projects-crumb" href={PROJECTS_PATH}>
          ← {projectsCopy.detail.back}
        </Link>
        <p className="section-eyebrow">{copy.eyebrow}</p>
        <h1 id="enviar-title" className="wall-title shout">
          {copy.heading}
        </h1>
        <p className="lede">
          {copy.lede} <strong>{copy.ledeStrong}</strong> {copy.ledeEnd}
        </p>
        <SubmitProjectForm />
      </section>
      <FooterSection />
    </main>
  )
}
