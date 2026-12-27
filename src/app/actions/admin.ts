"use server"

// Acciones del panel /admin. Solo traducen FormData ↔ caso de uso ↔ estado de
// la UI: las reglas viven en src/lib/admin. Cada acción vuelve a pedir que la
// persona sea admin (nunca confía en que el layout ya revisó).
import { revalidatePath, revalidateTag } from "next/cache"
import { notFound } from "next/navigation"
import { adminCopy as copy } from "@/content/admin"
import { adminApp } from "@/lib/admin/container"
import {
  ADMIN_ERROR,
  MODERATION_TARGET,
  PROJECT_DECISION,
  REPORT_RESOLUTION,
  TALK_DECISION,
  isProjectDecision,
  isReportResolution,
  isTalkDecision,
  type AdminError,
  type ProjectDecision,
} from "@/lib/admin/domain/constants"
import { NOTE_PROBLEM, validateNote } from "@/lib/admin/domain/note"
import { ADMIN_DECISION_FIELD as DECISION_FIELD, ADMIN_MODERATE_PATH, ADMIN_PATH, ADMIN_PROJECTS_PATH, ADMIN_REPORTS_PATH, ADMIN_TALKS_PATH } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"
import { BUILDERS_PATH, PROJECTS_PATH, PROJECTS_TAG, projectPath } from "@/lib/projects/constants"
import type { ProjectStatus } from "@/lib/status"

export type ReviewState =
  | { kind: "idle" }
  | { kind: "done"; slug: string; title: string; decision: ProjectDecision; status: ProjectStatus; at: number }
  | { kind: "error"; message: string; field?: "note"; at: number }

function errorMessage(error: AdminError): string {
  switch (error) {
    case ADMIN_ERROR.conflict:
      return copy.errors.conflict
    case ADMIN_ERROR.validation:
      return copy.errors.validation
    default:
      return copy.errors.unavailable
  }
}

function noteError(note: string): string | null {
  const check = validateNote(note, true)
  if (check.ok) return null
  if (check.reason === NOTE_PROBLEM.tooShort) return copy.projects.noteErrors.tooShort
  if (check.reason === NOTE_PROBLEM.tooLong) return copy.projects.noteErrors.tooLong
  return copy.projects.noteErrors.required
}

/** Publicar, rechazar (con motivo) o deshacer la decisión sobre un proyecto. */
export async function reviewProjectAction(_prev: ReviewState, form: FormData): Promise<ReviewState> {
  const slug = String(form.get("slug") ?? "")
  const title = String(form.get("title") ?? "")
  const decision = String(form.get("decision") ?? "")
  const note = String(form.get("note") ?? "")
  const at = Date.now()

  if (decision === PROJECT_DECISION.reject) {
    const message = noteError(note)
    if (message) return { kind: "error", message, field: "note", at }
  }

  // Sin sesión, requireAdmin redirige; si no es admin, responde 404.
  const { supabase } = await requireAdmin(ADMIN_PROJECTS_PATH)
  const result = await adminApp(supabase).reviewProject({ slug, decision, note })

  if (!result.ok || !isProjectDecision(decision)) {
    if (result.ok) return { kind: "error", message: copy.errors.validation, at }
    if (result.error === ADMIN_ERROR.forbidden) notFound()
    if (result.error === ADMIN_ERROR.conflict) revalidatePath(ADMIN_PATH, "layout")
    return { kind: "error", message: errorMessage(result.error), at }
  }

  // Lo publicado (o lo que dejó de estarlo) cambia en el sitio público.
  revalidateTag(PROJECTS_TAG, { expire: 0 })
  revalidatePath(PROJECTS_PATH)
  revalidatePath(projectPath(slug))
  revalidatePath(ADMIN_PATH, "layout")
  return { kind: "done", slug, title, decision, status: result.value.status, at }
}

// ---------------------------------------------------------------- las demás colas

/**
 * El estado de una cola genérica (charlas, reportes, moderar). `fields` vuelve
 * tal cual para que "Deshacer" mande lo mismo con `undo` como decisión.
 */
export type DecisionState =
  | { kind: "idle" }
  | { kind: "done"; message: string; fields: Record<string, string>; undo: string | null; at: number }
  | { kind: "error"; message: string; at: number }

const RESERVED = new Set([DECISION_FIELD, "note"])

function echoFields(form: FormData): Record<string, string> {
  const fields: Record<string, string> = {}
  for (const [key, value] of form.entries()) {
    if (!RESERVED.has(key) && !key.startsWith("$") && typeof value === "string") fields[key] = value
  }
  return fields
}

function failed(error: AdminError, at: number): DecisionState {
  if (error === ADMIN_ERROR.forbidden) notFound()
  return { kind: "error", message: errorMessage(error), at }
}

const withTitle = (message: string, title: string) => (title ? `${message}: ${title}` : message)

/** Aceptar, descartar o volver a nuevas una propuesta de charla. */
export async function decideTalkAction(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const at = Date.now()
  const decision = String(form.get(DECISION_FIELD) ?? "")
  const fields = echoFields(form)
  const { supabase } = await requireAdmin(ADMIN_TALKS_PATH)
  const result = await adminApp(supabase).decideTalk({ id: fields.id ?? "", decision, note: String(form.get("note") ?? "") })
  if (!result.ok || !isTalkDecision(decision)) return failed(result.ok ? ADMIN_ERROR.validation : result.error, at)

  revalidatePath(ADMIN_PATH, "layout")
  const undone = decision === TALK_DECISION.undo
  return {
    kind: "done",
    message: undone ? copy.decision.undone : withTitle(copy.talks.done[decision], fields.title ?? ""),
    fields,
    undo: undone ? null : TALK_DECISION.undo,
    at,
  }
}

/** Ocultar lo reportado, cerrar el reporte o reabrirlo. */
export async function resolveReportAction(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const at = Date.now()
  const resolution = String(form.get(DECISION_FIELD) ?? "")
  const fields = echoFields(form)
  const { supabase } = await requireAdmin(ADMIN_REPORTS_PATH)
  const result = await adminApp(supabase).resolveReport({ id: fields.id ?? "", resolution })
  if (!result.ok || !isReportResolution(resolution)) return failed(result.ok ? ADMIN_ERROR.validation : result.error, at)

  // Ocultar (o deshacerlo) cambia lo que se ve en el proyecto.
  if (resolution !== REPORT_RESOLUTION.dismiss) {
    revalidateTag(PROJECTS_TAG, { expire: 0 })
    revalidatePath(PROJECTS_PATH)
    if (fields.slug) revalidatePath(projectPath(fields.slug))
  }
  revalidatePath(ADMIN_PATH, "layout")
  const undone = resolution === REPORT_RESOLUTION.undo
  return {
    kind: "done",
    message: undone ? copy.decision.undone : withTitle(copy.reports.done[resolution], fields.title ?? ""),
    fields,
    undo: undone ? null : REPORT_RESOLUTION.undo,
    at,
  }
}

const VISIBLE = { show: "show", hide: "hide" } as const

/** Ocultar o volver a mostrar un perfil, un proyecto o un comentario. */
export async function moderateAction(_prev: DecisionState, form: FormData): Promise<DecisionState> {
  const at = Date.now()
  const choice = String(form.get(DECISION_FIELD) ?? "")
  if (choice !== VISIBLE.show && choice !== VISIBLE.hide) return failed(ADMIN_ERROR.validation, at)
  const fields = echoFields(form)
  const { supabase } = await requireAdmin(ADMIN_MODERATE_PATH)
  const result = await adminApp(supabase).moderate({ type: fields.type ?? "", id: fields.id ?? "", visible: choice === VISIBLE.show })
  if (!result.ok) return failed(result.error, at)

  revalidateTag(PROJECTS_TAG, { expire: 0 })
  revalidatePath(PROJECTS_PATH)
  if (fields.type === MODERATION_TARGET.builder) revalidatePath(BUILDERS_PATH, "layout")
  if (fields.slug) revalidatePath(projectPath(fields.slug))
  revalidatePath(ADMIN_PATH, "layout")
  return {
    kind: "done",
    message: withTitle(copy.moderate.done[choice], fields.title ?? ""),
    fields,
    undo: choice === VISIBLE.hide ? VISIBLE.show : VISIBLE.hide,
    at,
  }
}
