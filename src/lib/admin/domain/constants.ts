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
  talkAccept: "talk.accept",
  talkDiscard: "talk.discard",
  talkUndo: "talk.undo",
  talkSchedule: "talk.schedule",
  talkUnschedule: "talk.unschedule",
  talkProfile: "talk.profile",
  reportHide: "report.hide",
  reportDismiss: "report.dismiss",
  reportUndo: "report.undo",
  moderateHide: "moderate.hide",
  moderateShow: "moderate.show",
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

// ---------------------------------------------------------------- charlas

/** `private.talk_proposal_status`. */
export const TALK_STATUS = {
  nueva: "nueva",
  aceptada: "aceptada",
  descartada: "descartada",
} as const
export type TalkStatus = (typeof TALK_STATUS)[keyof typeof TALK_STATUS]

export const TALK_DECISION = {
  accept: "accept",
  discard: "discard",
  /** Vuelve la propuesta a "nueva". */
  undo: "undo",
} as const
export type TalkDecision = (typeof TALK_DECISION)[keyof typeof TALK_DECISION]

/** Cómo se consigue el perfil del speaker (`admin_speaker_profile`). */
export const PROFILE_MODE = {
  /** Crea el perfil con el nombre, el rol, la bio y la foto de la propuesta. */
  create: "create",
  /** Liga la propuesta a un perfil que ya existe. */
  link: "link",
} as const
export type ProfileMode = (typeof PROFILE_MODE)[keyof typeof PROFILE_MODE]

/** El rol del perfil cuando la propuesta no trae uno. */
export const SPEAKER_DEFAULT_HEADLINE = "Speaker de Builders en Vivo"

/** Hasta cuántos días adelante se le pone fecha a una charla. */
export const SCHEDULE_MAX_DAYS = 365

/** Cuántos martes muestra la pestaña Temporada. */
export const SEASON_WEEKS = 10

// ---------------------------------------------------------------- reportes

/** Lo que se decide sobre un reporte. */
export const REPORT_RESOLUTION = {
  /** Oculta lo reportado (el comentario o el proyecto). */
  hide: "hide",
  /** Lo deja como está y cierra el reporte. */
  dismiss: "dismiss",
  /** Reabre el reporte y, si se había ocultado, lo vuelve a mostrar. */
  undo: "undo",
} as const
export type ReportResolution = (typeof REPORT_RESOLUTION)[keyof typeof REPORT_RESOLUTION]

/** `private.reports.resolution` (check `reports_resolution_valid`). */
export const REPORT_OUTCOME = {
  hidden: "hidden",
  dismissed: "dismissed",
} as const
export type ReportOutcome = (typeof REPORT_OUTCOME)[keyof typeof REPORT_OUTCOME]

// ---------------------------------------------------------------- moderar

export const MODERATION_TARGET = {
  builder: "builder",
  project: "project",
  comment: "comment",
} as const
export type ModerationTarget = (typeof MODERATION_TARGET)[keyof typeof MODERATION_TARGET]

/** `admin_search`: de 2 a 80 caracteres. */
export const SEARCH_LIMITS = { min: 2, max: 80 } as const

/** `admin_history`: de 1 a 100; el panel pide 50. */
export const HISTORY_LIMITS = { max: 100, default: 50 } as const

const isOneOf =
  <T extends string>(values: Record<string, T>) =>
  (value: unknown): value is T =>
    Object.values(values).some((v) => v === value)

export const isTalkStatus = isOneOf(TALK_STATUS)
export const isTalkDecision = isOneOf(TALK_DECISION)
export const isProfileMode = isOneOf(PROFILE_MODE)
export const isReportResolution = isOneOf(REPORT_RESOLUTION)
export const isReportOutcome = isOneOf(REPORT_OUTCOME)
export const isModerationTarget = isOneOf(MODERATION_TARGET)
