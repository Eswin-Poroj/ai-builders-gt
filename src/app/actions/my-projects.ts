"use server"

import { revalidatePath, revalidateTag } from "next/cache"
import { redirect } from "next/navigation"
import {
  RATE_LIMIT_ERROR,
  VALIDATION_ERROR,
  getSession as getBaseSession,
  isRedirect,
  rpcErrorKind,
  type SupabaseServer,
} from "@/lib/actions/rpc"
import { notifyInvite, notifyReviewPending } from "@/lib/email/notify"
import { PROJECTS_PATH, PROJECTS_SUBMIT_PATH, PROJECTS_TAG, projectPath } from "@/lib/projects/constants"
import {
  LIMITS,
  parseNeeds,
  parseProject,
  type NeedInput,
  type ProjectErrors,
  type ProjectInput,
} from "@/lib/projects/validate"
import { PROJECT_STATUS } from "@/lib/status"

// Los correos (invitaciones, proyecto en revisión) salen solo cuando la RPC salió
// bien, y nunca hacen fallar la acción (ver src/lib/email/notify.ts).

const SAVE_ERROR = "No pudimos guardar tu proyecto. Probá de nuevo en un momento."
const DAILY_LIMIT_ERROR = "Ya subiste 3 proyectos hoy. Probá mañana."
const COVER_ERROR = "No pudimos usar esa portada. Probá con otra JPG o PNG."
const FORBIDDEN_ERROR = "No podés editar este proyecto."
const TEAM_FULL_ERROR = "El equipo ya tiene 6 personas, contando a quienes invitaste."

/** `create_project` devuelve uno de estos dos: queda en revisión o ya publicado. */
type CreatedStatus = typeof PROJECT_STATUS.pending | typeof PROJECT_STATUS.published

export type ProjectFormState = {
  error?: string
  fieldErrors?: ProjectErrors & { needs?: string; cover_path?: string }
  /** Editar: se guardó. */
  saved?: boolean
  /** Crear: el proyecto existe. `pending` = lo revisamos antes; `published` sin avisos se va directo a la página. */
  created?: { slug: string; title: string; status: CreatedStatus; invites: InviteResult[] }
}

export type InviteResult = { handle: string; ok: boolean; error?: string }

export type InviteState = { error?: string; invited?: string }
export type NeedsState = { error?: string; saved?: boolean }

const getSession = () => getBaseSession(SAVE_ERROR)

const text = (fd: FormData, key: string) => {
  const v = fd.get(key)
  return typeof v === "string" ? v : ""
}

/** Las filas `need_title` / `need_detail` (y `need_id` / `need_status` al editar) del formulario. */
function readNeeds(fd: FormData) {
  const titles = fd.getAll("need_title")
  const details = fd.getAll("need_detail")
  const ids = fd.getAll("need_id")
  const statuses = fd.getAll("need_status")
  const str = (v: FormDataEntryValue | undefined) => (typeof v === "string" ? v : "")
  return titles.map((title, i) => ({
    title: str(title),
    detail: str(details[i]),
    id: str(ids[i]),
    status: str(statuses[i]),
  }))
}

function cleanHandle(raw: string) {
  return raw.trim().replace(/^@/, "").toLowerCase().slice(0, 40)
}

function revalidateProjects(slug?: string) {
  try {
    revalidateTag(PROJECTS_TAG, { expire: 0 })
    revalidatePath(PROJECTS_PATH)
    revalidatePath("/perfil")
    if (slug) revalidatePath(projectPath(slug))
  } catch (error) {
    console.error("[proyectos] revalidar falló", error)
  }
}

/** Mensaje legible para un error de RPC de proyectos. */
function projectRpcError(fn: string, error: { code?: string; message?: string }): string {
  switch (rpcErrorKind(error)) {
    case "rate":
      return DAILY_LIMIT_ERROR
    case "forbidden":
      return FORBIDDEN_ERROR
    case "validation":
      return VALIDATION_ERROR
    case "conflict":
      return "Ese nombre de proyecto ya está en uso. Probá con otro."
    default:
      console.error(`[proyectos] ${fn} falló`, error.code, error.message)
      return SAVE_ERROR
  }
}

/** Errores de `invite_to_project` para mostrar al lado del usuario invitado. */
function inviteRpcError(error: { code?: string; message?: string }): string {
  switch (rpcErrorKind(error)) {
    case "conflict":
      return "Esa persona ya está en el equipo o ya la invitaste."
    case "validation":
      return "No encontramos a esa persona, o el equipo ya está completo (máximo 6)."
    case "forbidden":
      return FORBIDDEN_ERROR
    case "rate":
      return RATE_LIMIT_ERROR
    default:
      console.error("[proyectos] invite_to_project falló", error.code, error.message)
      return SAVE_ERROR
  }
}

/** Una portada nueva siempre está bajo `<uid>/` (la RPC lo vuelve a exigir). */
function checkCover(value: ProjectInput, userId: string): string | null {
  if (value.cover_path && !value.cover_path.startsWith(`${userId}/`)) {
    return COVER_ERROR
  }
  return null
}

/** Invita por usuario a cada persona de la lista; sigue con las demás si una falla. */
async function sendInvites(
  supabase: SupabaseServer,
  userId: string,
  slug: string,
  handles: string[],
): Promise<InviteResult[]> {
  const results: InviteResult[] = []
  for (const handle of handles) {
    try {
      const { data: inviteeId, error } = await supabase.rpc("invite_to_project", { p_slug: slug, p_handle: handle })
      if (error) {
        results.push({ handle, ok: false, error: inviteRpcError(error) })
      } else {
        results.push({ handle, ok: true })
        if (typeof inviteeId === "string") await notifyInvite(slug, inviteeId, userId)
      }
    } catch (error) {
      console.error("[proyectos] invite_to_project falló", error)
      results.push({ handle, ok: false, error: SAVE_ERROR })
    }
  }
  return results
}

// ---------------------------------------------------------------------------
// /proyectos/nuevo
// ---------------------------------------------------------------------------

export async function createProject(_prev: ProjectFormState, formData: FormData): Promise<ProjectFormState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const { supabase, userId } = session

  const parsed = parseProject(formData)
  const needs = parseNeeds(readNeeds(formData))
  if (!parsed.ok || !needs.ok) {
    return {
      fieldErrors: { ...(parsed.ok ? {} : parsed.errors), ...(needs.ok ? {} : { needs: needs.error }) },
    }
  }
  const coverError = checkCover(parsed.value, userId)
  if (coverError) return { fieldErrors: { cover_path: coverError } }

  const handles = [...new Set(formData.getAll("invite").map((v) => cleanHandle(String(v))).filter(Boolean))]
  if (handles.length > LIMITS.teamMax - 1) {
    return { error: TEAM_FULL_ERROR }
  }

  let created: { slug: string; status: CreatedStatus }
  try {
    const { data, error } = await supabase.rpc("create_project", {
      p: { ...parsed.value, needs: needs.value.map(toNeedPayload) },
    })
    if (error) {
      if (rpcErrorKind(error) === "forbidden") {
        // Sin perfil terminado: /bienvenida lo resuelve y vuelve acá.
        redirect(`/bienvenida?next=${encodeURIComponent(PROJECTS_SUBMIT_PATH)}`)
      }
      return { error: projectRpcError("create_project", error) }
    }
    const out = data as { slug?: string; status?: string } | null
    if (!out?.slug || (out.status !== PROJECT_STATUS.pending && out.status !== PROJECT_STATUS.published)) {
      console.error("[proyectos] create_project devolvió algo inesperado", data)
      return { error: SAVE_ERROR }
    }
    created = { slug: out.slug, status: out.status }
  } catch (error) {
    if (isRedirect(error)) throw error
    console.error("[proyectos] create_project falló", error)
    return { error: SAVE_ERROR }
  }
  if (created.status === PROJECT_STATUS.pending) {
    await notifyReviewPending({ slug: created.slug, title: parsed.value.title }, userId)
  }

  const invites = await sendInvites(supabase, userId, created.slug, handles)
  revalidateProjects(created.slug)

  const allInvited = invites.every((i) => i.ok)
  if (created.status === PROJECT_STATUS.published && allInvited) redirect(projectPath(created.slug))
  return { created: { slug: created.slug, title: parsed.value.title, status: created.status, invites } }
}

function toNeedPayload(need: NeedInput) {
  return {
    ...(need.id ? { id: need.id } : {}),
    title: need.title,
    detail: need.detail,
    ...(need.status ? { status: need.status } : {}),
  }
}

// ---------------------------------------------------------------------------
// /proyectos/[slug]/editar
// ---------------------------------------------------------------------------

export async function updateProject(
  slug: string,
  _prev: ProjectFormState,
  formData: FormData,
): Promise<ProjectFormState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }
  const { supabase, userId } = session

  const parsed = parseProject(formData)
  if (!parsed.ok) return { fieldErrors: parsed.errors }
  const coverError = checkCover(parsed.value, userId)
  if (coverError) return { fieldErrors: { cover_path: coverError } }

  try {
    const { error } = await supabase.rpc("update_project", { p_slug: String(slug), p: parsed.value })
    if (error) return { error: projectRpcError("update_project", error) }
  } catch (error) {
    console.error("[proyectos] update_project falló", error)
    return { error: SAVE_ERROR }
  }
  revalidateProjects(String(slug))
  return { saved: true }
}

export async function saveNeeds(slug: string, _prev: NeedsState, formData: FormData): Promise<NeedsState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }

  const needs = parseNeeds(readNeeds(formData))
  if (!needs.ok) return { error: needs.error }

  try {
    const { error } = await session.supabase.rpc("set_project_needs", {
      p_slug: String(slug),
      p_needs: needs.value.map(toNeedPayload),
    })
    if (error) return { error: projectRpcError("set_project_needs", error) }
  } catch (error) {
    console.error("[proyectos] set_project_needs falló", error)
    return { error: SAVE_ERROR }
  }
  revalidateProjects(String(slug))
  return { saved: true }
}

export async function inviteMember(slug: string, _prev: InviteState, formData: FormData): Promise<InviteState> {
  const session = await getSession()
  if ("error" in session) return { error: session.error }

  const handle = cleanHandle(text(formData, "handle"))
  if (!handle) return { error: "Escribí el usuario de la persona que querés invitar." }

  const [result] = await sendInvites(session.supabase, session.userId, String(slug), [handle])
  if (!result.ok) return { error: result.error }
  revalidatePath(`${projectPath(String(slug))}/editar`)
  return { invited: handle }
}
