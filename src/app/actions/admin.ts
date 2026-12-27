"use server"

// Acciones del panel /admin. Solo traducen FormData ↔ caso de uso ↔ estado de
// la UI: las reglas viven en src/lib/admin. Cada acción vuelve a pedir que la
// persona sea admin (nunca confía en que el layout ya revisó).
import { revalidatePath, revalidateTag } from "next/cache"
import { notFound } from "next/navigation"
import { adminCopy as copy } from "@/content/admin"
import { adminApp } from "@/lib/admin/container"
import { ADMIN_ERROR, PROJECT_DECISION, isProjectDecision, type AdminError, type ProjectDecision } from "@/lib/admin/domain/constants"
import { NOTE_PROBLEM, validateNote } from "@/lib/admin/domain/note"
import { ADMIN_PATH, ADMIN_PROJECTS_PATH } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"
import { PROJECTS_PATH, PROJECTS_TAG, projectPath } from "@/lib/projects/constants"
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
