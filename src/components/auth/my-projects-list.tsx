import Link from "next/link"
import {
  PROJECTS_SUBMIT_PATH,
  PROJECT_STATUS_LABEL,
  projectEditPath,
  projectPath,
} from "@/lib/projects/constants"
import { PROJECT_STATUS, type ProjectStatus } from "@/lib/status"

export type MyProject = {
  slug: string
  title: string
  status: ProjectStatus
  /** El motivo del rechazo, si el panel lo rechazó. */
  note: string | null
}

/** Los proyectos donde la persona ya es parte del equipo, también los que están en revisión. */
export function MyProjectsList({ projects }: { projects: MyProject[] }) {
  return (
    <section id="proyectos" className="bv-card pf-section" aria-labelledby="pf-projects-title">
      <h2 id="pf-projects-title" className="hm-serif pf-h2">
        Tus proyectos
      </h2>
      {projects.length === 0 ? (
        <p className="bv-help">
          Todavía no tenés proyectos.{" "}
          <Link href={PROJECTS_SUBMIT_PATH} className="bv-link">
            Subí el primero
          </Link>
          .
        </p>
      ) : (
        <ul className="pf-invites">
          {projects.map((p) => (
            <li key={p.slug} className="pf-invite pf-project">
              <div>
                <span className="pf-project-title">{p.title}</span>
                <p className="bv-help">{PROJECT_STATUS_LABEL[p.status]}</p>
                {p.status === PROJECT_STATUS.rejected && p.note ? (
                  <p className="bv-help pf-review-note">
                    No lo publicamos porque: <span>{p.note}</span> Editalo y lo volvemos a revisar.
                  </p>
                ) : null}
              </div>
              <div className="pf-actions">
                <Link href={projectEditPath(p.slug)} className="hm-btn hm-btn-ghost hm-btn-sm">
                  Editar
                </Link>
                {p.status === PROJECT_STATUS.published ? (
                  <Link href={projectPath(p.slug)} className="hm-btn hm-btn-ghost hm-btn-sm">
                    Ver publicado
                  </Link>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
