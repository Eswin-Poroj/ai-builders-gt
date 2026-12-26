"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { ProjectCard } from "@/components/projects/project-card"
import { projectsCopy } from "@/content/projects"
import { PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"
import { filterProjects, modelKey } from "@/lib/projects/filter"
import type { ProjectSummary } from "@/lib/projects/types"
import { TOPICS, TOPIC_LABEL, isTopic, type Topic } from "@/lib/topics"
import type { ProjectStats } from "@/lib/interaction/rules"

const MAX_MODEL_FILTERS = 8

/** Modelos más usados primero, con la grafía más común de cada uno. */
function topModels(projects: ProjectSummary[]) {
  const counts = new Map<string, { label: string; count: number }>()
  for (const project of projects) {
    for (const model of project.models) {
      const key = modelKey(model)
      const current = counts.get(key)
      counts.set(key, { label: current?.label ?? model, count: (current?.count ?? 0) + 1 })
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1].count - a[1].count || a[1].label.localeCompare(b[1].label))
    .slice(0, MAX_MODEL_FILTERS)
    .map(([key, value]) => ({ key, label: value.label }))
}

export function ProjectsGallery({
  projects,
  stats = {},
}: {
  projects: ProjectSummary[]
  stats?: Record<string, ProjectStats>
}) {
  const copy = projectsCopy
  const [category, setCategory] = useState<Topic | null>(null)
  const [model, setModel] = useState<string | null>(null)
  const [seeksHelp, setSeeksHelp] = useState(false)

  const categories = useMemo(
    () => TOPICS.filter((item) => projects.some((project) => project.topics.includes(item))),
    [projects],
  )
  const models = useMemo(() => topModels(projects), [projects])

  // Estado inicial desde la URL (?tema=&modelo=) para que un filtro se pueda compartir.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = params.get("tema")
    if (isTopic(fromUrl)) {
      setCategory(fromUrl)
    }
    const modelFromUrl = params.get("modelo")
    if (modelFromUrl) setModel(modelKey(modelFromUrl))
    if (params.get("busca") === "1") setSeeksHelp(true)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (category) params.set("tema", category)
    else params.delete("tema")
    if (model) params.set("modelo", model)
    else params.delete("modelo")
    if (seeksHelp) params.set("busca", "1")
    else params.delete("busca")
    const query = params.toString()
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`)
  }, [category, model, seeksHelp])

  const visible = filterProjects(projects, { topic: category, model, seeksHelp })
  const anySeeksHelp = projects.some((project) => project.needs.length > 0)

  if (projects.length === 0) {
    return (
      <div className="pr-empty">
        <p className="hm-serif pr-empty-title">{copy.empty}</p>
        <p className="pr-empty-body">{copy.emptyBody}</p>
        <Link className="hm-btn hm-btn-mint" href={PROJECTS_SUBMIT_PATH}>
          {copy.emptyCta}
        </Link>
      </div>
    )
  }

  return (
    <>
      <div className="pr-filters" role="group" aria-label={copy.filtersLabel}>
        {categories.length > 1 ? (
          <div className="pr-filter-row">
            <span className="pr-filter-label">{copy.categoryLabel}</span>
            <button
              type="button"
              className="hm-chip"
              aria-pressed={category === null}
              onClick={() => setCategory(null)}
            >
              {copy.all}
            </button>
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                className="hm-chip"
                aria-pressed={category === item}
                onClick={() => setCategory(item)}
              >
                {TOPIC_LABEL[item]}
              </button>
            ))}
          </div>
        ) : null}
        {models.length > 1 ? (
          <div className="pr-filter-row">
            <span className="pr-filter-label">{copy.modelLabel}</span>
            <button
              type="button"
              className="hm-chip"
              aria-pressed={model === null}
              onClick={() => setModel(null)}
            >
              {copy.allModels}
            </button>
            {models.map((item) => (
              <button
                key={item.key}
                type="button"
                className="hm-chip"
                aria-pressed={model === item.key}
                onClick={() => setModel(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
        {anySeeksHelp || seeksHelp ? (
          <div className="pr-filter-row">
            <span className="pr-filter-label">{copy.helpLabel}</span>
            <button
              type="button"
              className="hm-chip"
              aria-pressed={seeksHelp}
              onClick={() => setSeeksHelp((value) => !value)}
            >
              {copy.seeksHelp}
            </button>
          </div>
        ) : null}
      </div>

      <p className="hm-summary pr-count" aria-live="polite">
        {visible.length} {visible.length === 1 ? "proyecto" : "proyectos"}
      </p>

      {visible.length > 0 ? (
        <div className="pr-grid">
          {visible.map((project) => (
            <ProjectCard key={project.slug} project={project} stats={stats[project.slug]} />
          ))}
        </div>
      ) : (
        <div className="pr-empty">
          <p className="hm-serif pr-empty-title">{copy.emptyFiltered}</p>
          <Link className="hm-btn hm-btn-mint" href={PROJECTS_SUBMIT_PATH}>
            {copy.emptyCta}
          </Link>
        </div>
      )}
    </>
  )
}
