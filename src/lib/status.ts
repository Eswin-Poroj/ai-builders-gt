// Sin imports a propósito: se prueba con `npm test` (Node sin bundler).
// Los valores tienen que coincidir con los enums de Postgres
// (supabase/migrations/20261203120000_projects_builders.sql y 20261210120000_red_entrega_1.sql).

/** `public.builder_status`. */
export const BUILDER_STATUS = {
  /** Cuenta creada, perfil sin terminar (o cargado sin foto): no se ve en público. */
  pending: "pending",
  /** Perfil visible en la constelación y en /builders. */
  published: "published",
  /** Ocultado por moderación: no se ve y la cuenta no puede entrar. */
  hidden: "hidden",
} as const
export type BuilderStatus = (typeof BUILDER_STATUS)[keyof typeof BUILDER_STATUS]

/** `public.project_status`. */
export const PROJECT_STATUS = {
  pending: "pending",
  published: "published",
  rejected: "rejected",
  hidden: "hidden",
} as const
export type ProjectStatus = (typeof PROJECT_STATUS)[keyof typeof PROJECT_STATUS]

/** `project_builders.status`. */
export const MEMBER_STATUS = {
  invited: "invited",
  accepted: "accepted",
} as const
export type MemberStatus = (typeof MEMBER_STATUS)[keyof typeof MEMBER_STATUS]
