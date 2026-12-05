import Image from "next/image"
import Link from "next/link"
import { SubmitProjectForm } from "@/components/projects/submit-project-form"
import { projectsCopy } from "@/content/projects"
import { PROJECTS_PATH, PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"
import { projectsMetadata } from "@/lib/projects/seo"
import "@/components/charlas/proponer.css"
import "@/components/projects/enviar.css"

export const dynamic = "force-static"

export const metadata = projectsMetadata({
  title: projectsCopy.form.seoTitle,
  description: projectsCopy.seo.description,
  path: PROJECTS_SUBMIT_PATH,
})

export default function SubmitProjectPage() {
  return (
    <div className="pc">
      <header className="pc-top">
        <Link href="/" className="hm-brand">
          <Image src="/brand/logo-mark-knockout.png" alt="" width={64} height={64} />
          <span className="hm-serif">AI Builders GT</span>
        </Link>
        <Link href={PROJECTS_PATH} className="pc-back">
          Volver a proyectos
        </Link>
      </header>
      <main id="inicio" className="ep-main">
        <h1 className="hm-serif pc-title">Mandá tu proyecto</h1>
        <p className="ep-lede">Toma unos cinco minutos. Lo revisamos antes de publicarlo y te avisamos. No necesitás cuenta.</p>
        <SubmitProjectForm />
      </main>
    </div>
  )
}
