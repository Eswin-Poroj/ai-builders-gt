// Sin imports a propósito: se prueba con `npm test` (Node sin bundler).

export type ProjectFilter = {
  topic: string | null
  model: string | null
  /** Solo proyectos con búsquedas abiertas ("Buscan ayuda"). */
  seeksHelp: boolean
}

type Filterable = {
  topics: readonly string[]
  models: readonly string[]
  needs: readonly unknown[]
}

export function modelKey(model: string) {
  return model.trim().toLowerCase()
}

export function filterProjects<P extends Filterable>(projects: P[], filter: ProjectFilter): P[] {
  return projects.filter(
    (project) =>
      (!filter.topic || project.topics.includes(filter.topic)) &&
      (!filter.model || project.models.some((item) => modelKey(item) === filter.model)) &&
      (!filter.seeksHelp || project.needs.length > 0),
  )
}

/** "Busca: a, b" con un máximo de títulos; el resto se cuenta ("+2"). */
export function needsSummary(needs: readonly { title: string }[], max = 2): string {
  const shown = needs.slice(0, max).map((need) => need.title)
  const rest = needs.length - shown.length
  return rest > 0 ? `${shown.join(", ")} +${rest}` : shown.join(", ")
}
