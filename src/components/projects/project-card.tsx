import Link from "next/link"
import { BuilderMark } from "@/components/projects/builder-mark"
import { ProjectCover } from "@/components/projects/project-cover"
import { STAGE_LABEL, projectPath } from "@/lib/projects/constants"
import { projectsCopy } from "@/content/projects"
import { needsSummary } from "@/lib/projects/filter"
import { statsLine, type ProjectStats } from "@/lib/interaction/rules"
import type { ProjectSummary } from "@/lib/projects/types"

export function ProjectCard({ project, stats }: { project: ProjectSummary; stats?: ProjectStats }) {
  const reactions = statsLine(stats)
  return (
    <Link className="pr-card" href={projectPath(project.slug)}>
      <ProjectCover title={project.title} slug={project.slug} coverUrl={project.coverUrl}>
        <span className="pr-stage">{STAGE_LABEL[project.stage]}</span>
      </ProjectCover>
      <span className="pr-card-body">
        <span className="hm-serif pr-card-title">{project.title}</span>
        <span className="pr-card-line">{project.oneLiner}</span>
        {project.needs.length > 0 ? (
          <span className="pr-card-seeks">
            <strong>{projectsCopy.seeks}</strong> {needsSummary(project.needs)}
          </span>
        ) : null}
        {reactions ? <span className="pr-card-stats">{reactions}</span> : null}
        {project.models.length > 0 ? (
          <span className="hm-tags pr-card-tags">
            {project.models.map((model) => (
              <span key={model} className="hm-tag">
                {model}
              </span>
            ))}
          </span>
        ) : null}
        {project.builders.length > 0 ? (
          <span className="pr-card-who">
            <span className="pr-faces">
              {project.builders.slice(0, 3).map((builder) => (
                <BuilderMark key={builder.handle} name={builder.name} size="sm" />
              ))}
            </span>
            <span>{project.builders.map((builder) => builder.name).join(", ")}</span>
          </span>
        ) : null}
      </span>
    </Link>
  )
}
