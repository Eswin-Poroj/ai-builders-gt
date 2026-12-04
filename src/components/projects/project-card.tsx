import Link from "next/link"
import { BuilderMark } from "@/components/projects/builder-mark"
import { ProjectCover } from "@/components/projects/project-cover"
import { STAGE_LABEL, projectPath } from "@/lib/projects/constants"
import type { ProjectSummary } from "@/lib/projects/types"

export function ProjectCard({ project }: { project: ProjectSummary }) {
  return (
    <Link className="project-card" href={projectPath(project.slug)}>
      <ProjectCover title={project.title} slug={project.slug} coverUrl={project.coverUrl}>
        <span className="project-tag project-tag--stage">{STAGE_LABEL[project.stage]}</span>
      </ProjectCover>
      <div className="project-card-body">
        <h3 className="project-card-title">{project.title}</h3>
        <p className="project-card-line">{project.oneLiner}</p>
        {project.models.length > 0 ? (
          <ul className="project-models" aria-label="Modelos">
            {project.models.map((model) => (
              <li key={model}>{model}</li>
            ))}
          </ul>
        ) : null}
        {project.builders.length > 0 ? (
          <p className="project-card-who">
            <span className="project-card-marks">
              {project.builders.slice(0, 3).map((builder) => (
                <BuilderMark key={builder.handle} name={builder.name} size="sm" />
              ))}
            </span>
            <span>{project.builders.map((builder) => builder.name).join(", ")}</span>
          </p>
        ) : null}
      </div>
    </Link>
  )
}
