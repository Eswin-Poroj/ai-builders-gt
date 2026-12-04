"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { ProjectCard } from "@/components/projects/project-card"
import { projectsCopy } from "@/content/projects"
import { CATEGORY_LABEL, PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"
import type { ProjectSummary } from "@/lib/projects/types"
import { CATEGORIES, type ProjectCategory } from "@/lib/projects/validate"

const MAX_MODEL_FILTERS = 8

function modelKey(model: string) {
  return model.trim().toLowerCase()
}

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

export function ProjectsGallery({ projects }: { projects: ProjectSummary[] }) {
  const copy = projectsCopy
  const [category, setCategory] = useState<ProjectCategory | null>(null)
  const [model, setModel] = useState<string | null>(null)

  const categories = useMemo(
    () => CATEGORIES.filter((item) => projects.some((project) => project.categories.includes(item))),
    [projects],
  )
  const models = useMemo(() => topModels(projects), [projects])

  // Estado inicial desde la URL (?categoria=&modelo=) para que un filtro se pueda compartir.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const fromUrl = params.get("categoria")
    if (fromUrl && (CATEGORIES as readonly string[]).includes(fromUrl)) {
      setCategory(fromUrl as ProjectCategory)
    }
    const modelFromUrl = params.get("modelo")
    if (modelFromUrl) setModel(modelKey(modelFromUrl))
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    if (category) params.set("categoria", category)
    else params.delete("categoria")
    if (model) params.set("modelo", model)
    else params.delete("modelo")
    const query = params.toString()
    window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}`)
  }, [category, model])

  const visible = projects.filter(
    (project) =>
      (!category || project.categories.includes(category)) &&
      (!model || project.models.some((item) => modelKey(item) === model)),
  )

  if (projects.length === 0) {
    return (
      <div className="projects-empty">
        <p>{copy.empty}</p>
        <Link className="chip" href={PROJECTS_SUBMIT_PATH}>
          {copy.emptyCta}
        </Link>
      </div>
    )
  }

  return (
    <>
      <div className="projects-filters" role="group" aria-label={copy.filtersLabel}>
        {categories.length > 1 ? (
          <div className="projects-filter-row">
            <span className="projects-filter-label">{copy.categoryLabel}</span>
            <button
              type="button"
              className="chip"
              aria-pressed={category === null}
              onClick={() => setCategory(null)}
            >
              {copy.all}
            </button>
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                className="chip"
                aria-pressed={category === item}
                onClick={() => setCategory(item)}
              >
                {CATEGORY_LABEL[item]}
              </button>
            ))}
          </div>
        ) : null}
        {models.length > 1 ? (
          <div className="projects-filter-row">
            <span className="projects-filter-label">{copy.modelLabel}</span>
            <button
              type="button"
              className="chip"
              aria-pressed={model === null}
              onClick={() => setModel(null)}
            >
              {copy.allModels}
            </button>
            {models.map((item) => (
              <button
                key={item.key}
                type="button"
                className="chip"
                aria-pressed={model === item.key}
                onClick={() => setModel(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <p className="projects-count" aria-live="polite">
        {visible.length} {visible.length === 1 ? "proyecto" : "proyectos"}
      </p>

      {visible.length > 0 ? (
        <div className="projects-grid">
          {visible.map((project) => (
            <ProjectCard key={project.slug} project={project} />
          ))}
        </div>
      ) : (
        <div className="projects-empty">
          <p>{copy.emptyFiltered}</p>
          <Link className="chip" href={PROJECTS_SUBMIT_PATH}>
            {copy.emptyCta}
          </Link>
        </div>
      )}
    </>
  )
}
