// Dominio del panel /admin: valores puros, sin imports de Next ni de Supabase.
// La migración 20261229120000_admin.sql repite estos valores y
// domain.test.ts los compara con ella.

/** Lo que se puede decidir sobre un proyecto en revisión. */
export const PROJECT_DECISION = {
  publish: "publish",
  reject: "reject",
  /** Vuelve a "en revisión" la última decisión. */
  undo: "undo",
} as const
export type ProjectDecision = (typeof PROJECT_DECISION)[keyof typeof PROJECT_DECISION]

/** Los nombres que quedan en `private.admin_actions.action`. */
export const ADMIN_ACTION = {
  projectPublish: "project.publish",
  projectReject: "project.reject",
  projectUndo: "project.undo",
} as const
export type AdminAction = (typeof ADMIN_ACTION)[keyof typeof ADMIN_ACTION]

/** Por qué falló un caso de uso. La presentación decide qué decirle a la persona. */
export const ADMIN_ERROR = {
  /** No es admin (o se le venció la sesión). */
  forbidden: "forbidden",
  /** Otra persona ya decidió, o el estado cambió. */
  conflict: "conflict",
  /** Los datos no cumplen las reglas. */
  validation: "validation",
  /** La base no respondió. */
  unavailable: "unavailable",
} as const
export type AdminError = (typeof ADMIN_ERROR)[keyof typeof ADMIN_ERROR]

/** El motivo de un rechazo (obligatorio) o la nota de una propuesta (opcional). */
export const NOTE_LIMITS = { min: 10, max: 500 } as const

/** Tope diario de correos de aviso (claim_email). */
export const EMAIL_DAILY_CAP = 80

export function isProjectDecision(value: unknown): value is ProjectDecision {
  return Object.values(PROJECT_DECISION).some((decision) => decision === value)
}
