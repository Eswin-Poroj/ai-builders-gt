import "server-only"
// Quién recibe cada aviso. Todo corre en el servidor con el cliente admin: los
// correos nunca vuelven al navegador ni se registran. Ninguna de estas
// funciones lanza: un aviso que falla no hace fallar la acción.
import { parseEmailList, studioHint, type PublishedProject } from "@/lib/email/helpers"
import { sendEmail } from "@/lib/email/send"
import { inviteEmail, projectPublishedEmail, reviewPendingEmail } from "@/lib/email/templates"
import { projectPath } from "@/lib/projects/constants"
import { SITE_URL } from "@/lib/site"
import { BUILDER_STATUS, MEMBER_STATUS } from "@/lib/status"
import { createAdminClient } from "@/lib/supabase/admin"

type Admin = ReturnType<typeof createAdminClient>

function logFailure(what: string, error: unknown) {
  const detail =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : error instanceof Error
        ? error.name
        : "desconocido"
  console.error(`[correo] ${what} falló`, detail)
}

async function accountEmail(admin: Admin, userId: string): Promise<string | null> {
  const { data, error } = await admin.auth.admin.getUserById(userId)
  if (error) {
    logFailure("leer la cuenta", error)
    return null
  }
  return data.user?.email ?? null
}

async function displayName(admin: Admin, userId: string): Promise<string> {
  const { data, error } = await admin.from("builders").select("display_name").eq("auth_user_id", userId).maybeSingle()
  if (error) logFailure("leer el perfil", error)
  return (data as { display_name?: string } | null)?.display_name ?? "Alguien de la red"
}

/** Proyecto nuevo en revisión → a los organizadores. */
export async function notifyReviewPending(project: { slug: string; title: string }, authorId: string) {
  try {
    const to = parseEmailList(process.env.ORGANIZER_EMAILS)
    if (to.length === 0) {
      console.warn("[correo] ORGANIZER_EMAILS vacío: nadie se entera del proyecto en revisión")
      return
    }
    const authorName = await displayName(createAdminClient(), authorId)
    const hint = studioHint(project.slug, process.env.NEXT_PUBLIC_SUPABASE_URL)
    await sendEmail({ to, ...reviewPendingEmail({ title: project.title, authorName, studioHint: hint }) })
  } catch (error) {
    logFailure("aviso de revisión", error)
  }
}

/**
 * Invitación → a la persona invitada. `claim_invite_email` decide: solo si
 * tiene cuenta, quiere esos avisos y hoy no se le mandó ya uno de este proyecto.
 * Si la función falla (p. ej. falta la migración), no se manda.
 */
export async function notifyInvite(slug: string, inviteeId: string, inviterId: string) {
  try {
    const admin = createAdminClient()
    const { data: project, error: projectError } = await admin
      .from("projects")
      .select("id, title")
      .eq("slug", slug)
      .maybeSingle()
    if (projectError || !project) {
      logFailure("leer el proyecto", projectError)
      return
    }
    const { id, title } = project as { id: string; title: string }

    const { data: claimed, error: claimError } = await admin.rpc("claim_invite_email", {
      p_project: id,
      p_builder: inviteeId,
    })
    if (claimError) {
      logFailure("claim_invite_email", claimError)
      return
    }
    if (claimed !== true) return

    const { data: invitee, error: inviteeError } = await admin
      .from("builders")
      .select("auth_user_id")
      .eq("id", inviteeId)
      .maybeSingle()
    const userId = (invitee as { auth_user_id?: string | null } | null)?.auth_user_id
    if (inviteeError || !userId) {
      logFailure("leer a la persona invitada", inviteeError)
      return
    }
    const to = await accountEmail(admin, userId)
    if (!to) return

    const inviterName = await displayName(admin, inviterId)
    const url = `${SITE_URL}/perfil#invitaciones`
    await sendEmail({ to, ...inviteEmail({ inviterName, title, url }) })
  } catch (error) {
    logFailure("aviso de invitación", error)
  }
}

/** Proyecto publicado → un correo a cada miembro aceptado con cuenta y perfil no oculto. */
export async function notifyPublished(project: PublishedProject) {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin
      .from("project_builders")
      .select("builders!inner(display_name, auth_user_id, status)")
      .eq("project_id", project.id)
      .eq("status", MEMBER_STATUS.accepted)
    if (error) {
      logFailure("leer el equipo", error)
      return
    }
    type Member = { display_name: string; auth_user_id: string | null; status: string }
    const rows = (data ?? []) as unknown as { builders: Member }[]
    const url = `${SITE_URL}${projectPath(project.slug)}`
    // De uno en uno: Resend limita las peticiones por segundo.
    for (const { builders: member } of rows) {
      try {
        // Un perfil oculto por moderación no recibe avisos.
        if (!member.auth_user_id || member.status === BUILDER_STATUS.hidden) continue
        const to = await accountEmail(admin, member.auth_user_id)
        if (!to) continue
        await sendEmail({ to, ...projectPublishedEmail({ name: member.display_name, title: project.title, url }) })
      } catch (memberError) {
        logFailure("aviso de publicación", memberError)
      }
    }
  } catch (error) {
    logFailure("aviso de publicación", error)
  }
}
