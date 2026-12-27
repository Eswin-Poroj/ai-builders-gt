import "server-only"
// Quién recibe cada aviso. Todo corre en el servidor con el cliente admin: los
// correos nunca vuelven al navegador ni se registran. Ninguna de estas
// funciones lanza: un aviso que falla no hace fallar la acción.
import { digestIdsToMark, moderationHint, parseEmailList, studioHint, type PublishedProject } from "@/lib/email/helpers"
import { canSendEmail } from "@/lib/email/environment"
import { sendEmail } from "@/lib/email/send"
import {
  digestEmail,
  inviteEmail,
  offerEmail,
  projectPublishedEmail,
  projectRejectedEmail,
  reportEmail,
  reviewPendingEmail,
  type DigestProject,
  type SharedContacts,
} from "@/lib/email/templates"
import { projectEditPath, projectPath } from "@/lib/projects/constants"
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

// ---------------------------------------------------------------- entrega 2

const EMAIL_KIND = { offer: "offer", report: "report", digest: "digest", rejection: "rejection" } as const

/** ¿Cabe este correo hoy? `claim_email` lleva el tope diario (ver la migración de la entrega 2). */
async function claimEmail(admin: Admin, kind: string, ref: string | null): Promise<boolean> {
  // Un preview usa la base de producción: si no va a mandar, que no gaste cupo.
  if (!canSendEmail({ VERCEL_ENV: process.env.VERCEL_ENV, EMAIL_ALLOW_PREVIEW: process.env.EMAIL_ALLOW_PREVIEW })) return false
  const { data, error } = await admin.rpc("claim_email", { p_kind: kind, p_ref: ref })
  if (error) {
    logFailure("claim_email", error)
    return false
  }
  return data === true
}

type OfferNotification = {
  project: { slug: string; title: string }
  offerer: { name: string; handle: string }
  body: string
  need_title: string | null
  shared: SharedContacts
  recipients: string[]
}

/**
 * "Te echan la mano" → al equipo del proyecto, al momento. `true` si salió al
 * menos un correo; `false` si no había a quién, si hoy ya no hay cupo o si
 * algo falló. Un mismo comentario no se avisa dos veces.
 */
export async function notifyOffer(commentId: string): Promise<boolean> {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.rpc("offer_notification", { p_comment: commentId })
    const info = (data as OfferNotification | null) ?? null
    if (error || !info) {
      logFailure("leer la oferta", error)
      return false
    }
    if (info.recipients.length === 0) return false
    if (!(await claimEmail(admin, EMAIL_KIND.offer, commentId))) return false

    const mail = offerEmail({
      offererName: info.offerer.name,
      projectTitle: info.project.title,
      projectUrl: `${SITE_URL}${projectPath(info.project.slug)}`,
      body: info.body,
      needTitle: info.need_title,
      shared: info.shared ?? {},
    })
    let sent = false
    // De uno en uno: así nadie ve el correo del resto del equipo.
    for (const to of info.recipients) {
      const result = await sendEmail({ to, ...mail })
      sent = sent || result.ok
    }
    return sent
  } catch (error) {
    logFailure("aviso de mano", error)
    return false
  }
}

/** Reporte de un comentario → a los organizadores. */
export async function notifyReport(report: { id: string; commentId: string; reason: string | null; slug: string }) {
  try {
    const to = parseEmailList(process.env.ORGANIZER_EMAILS)
    if (to.length === 0) {
      console.warn("[correo] ORGANIZER_EMAILS vacío: nadie se entera del reporte")
      return
    }
    const admin = createAdminClient()
    const { data } = await admin.from("comments").select("body").eq("id", report.commentId).maybeSingle()
    if (!(await claimEmail(admin, EMAIL_KIND.report, report.id))) return
    await sendEmail({
      to,
      ...reportEmail({
        reason: report.reason,
        excerpt: (data as { body?: string } | null)?.body ?? "(ya no está)",
        projectUrl: `${SITE_URL}${projectPath(report.slug)}`,
        studioHint: moderationHint(report.commentId, process.env.NEXT_PUBLIC_SUPABASE_URL),
      }),
    })
  } catch (error) {
    logFailure("aviso de reporte", error)
  }
}

type DigestData = {
  recipients: { email: string; name: string; projects: (DigestProject & { comments: { id: string; author: string; body: string }[] })[] }[]
  comment_ids: string[]
}

/**
 * El resumen diario (lo llama el cron). Manda un correo por persona mientras
 * haya cupo y marca como resumidos solo los comentarios que les llegaron a
 * todas las personas que los esperaban.
 */
export async function sendCommentDigest(): Promise<{ recipients: number; sent: number; marked: number }> {
  const admin = createAdminClient()
  const { data, error } = await admin.rpc("comment_digest")
  if (error) {
    logFailure("comment_digest", error)
    throw new Error("comment_digest falló")
  }
  const digest = (data as DigestData | null) ?? { recipients: [], comment_ids: [] }
  const sent = new Set<string>()
  for (const r of digest.recipients) {
    if (!(await claimEmail(admin, EMAIL_KIND.digest, null))) break
    const result = await sendEmail({ to: r.email, ...digestEmail({ name: r.name, siteUrl: SITE_URL, projects: r.projects }) })
    if (result.ok) sent.add(r.email)
  }
  const ids = digestIdsToMark(digest.recipients, sent)
  if (ids.length > 0) {
    const { error: markError } = await admin.rpc("mark_comments_digested", { p_ids: ids })
    if (markError) logFailure("mark_comments_digested", markError)
  }
  return { recipients: digest.recipients.length, sent: sent.size, marked: ids.length }
}

// ---------------------------------------------------------------- panel /admin

type RejectionNotification = {
  project: { slug: string; title: string }
  note: string
  recipients: { email: string; name: string }[]
}

/**
 * Proyecto rechazado desde el panel → un correo a cada miembro aceptado, con el
 * motivo. La llave del cupo es la decisión (admin_actions.id): un reintento no
 * lo duplica y un segundo rechazo sí avisa. Nunca lanza.
 */
export async function notifyProjectRejected(actionId: string): Promise<void> {
  try {
    const admin = createAdminClient()
    const { data, error } = await admin.rpc("rejection_notification", { p_action: actionId })
    const info = (data as RejectionNotification | null) ?? null
    if (error || !info) {
      logFailure("leer el rechazo", error)
      return
    }
    if (info.recipients.length === 0) return
    if (!(await claimEmail(admin, EMAIL_KIND.rejection, actionId))) return

    const editUrl = `${SITE_URL}${projectEditPath(info.project.slug)}`
    // De uno en uno: así nadie ve el correo del resto del equipo.
    for (const person of info.recipients) {
      try {
        await sendEmail({
          to: person.email,
          ...projectRejectedEmail({ name: person.name, title: info.project.title, note: info.note, editUrl }),
        })
      } catch (personError) {
        logFailure("aviso de rechazo", personError)
      }
    }
  } catch (error) {
    logFailure("aviso de rechazo", error)
  }
}
