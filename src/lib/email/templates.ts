// Plantillas de los correos de la red. Puras y sin imports: las corre `node --test`.
// Todo dato de usuario se escapa en el HTML; el texto plano va tal cual.

export type Email = { subject: string; html: string; text: string }

const ENTITIES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ENTITIES[c])

const oneLine = (value: string) => value.replace(/\s+/g, " ").trim()

const link = (url: string, label: string) =>
  `<a href="${escapeHtml(url)}" style="color:#5eead4">${escapeHtml(label)}</a>`

/** Escapa un texto y vuelve clicables sus URLs https. Solo para texto nuestro, no de usuarios. */
const linkify = (value: string) =>
  escapeHtml(value).replace(/https:\/\/[^\s<]+[^\s<.,;)]/g, (url) => `<a href="${url}" style="color:#5eead4">${url}</a>`)

type Layout = {
  subject: string
  title: string
  /** Párrafos en texto plano (se escapan acá). */
  lines: string[]
  action?: { url: string; label: string }
  hint?: string
  reason: string
  settingsUrl?: string
}

const SETTINGS_LABEL = "Tus avisos por correo se manejan en tu perfil"

function render({ subject, title, lines, action, hint, reason, settingsUrl }: Layout): Email {
  const p = (content: string) => `<p style="margin:0 0 16px">${content}</p>`
  const html = [
    `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#0f0a1e;color:#f4f1fb;font-family:Figtree,Arial,sans-serif;font-size:16px;line-height:1.5">`,
    `<div style="max-width:520px;margin:0 auto">`,
    `<h1 style="font-family:Fraunces,Georgia,serif;font-size:24px;line-height:1.25;margin:0 0 16px">${escapeHtml(title)}</h1>`,
    ...lines.map((line) => p(escapeHtml(line))),
    action
      ? p(
          `<a href="${escapeHtml(action.url)}" style="display:inline-block;padding:12px 20px;border-radius:999px;background:#5eead4;color:#0f0a1e;font-weight:600;text-decoration:none">${escapeHtml(action.label)}</a>`,
        ) + p(`Si el botón no abre, copiá este enlace: ${link(action.url, action.url)}`)
      : "",
    hint ? p(linkify(hint)) : "",
    `<p style="margin:32px 0 0;font-size:13px;color:#b9b3cc">${escapeHtml(reason)}`,
    settingsUrl ? `<br>${link(settingsUrl, SETTINGS_LABEL)}.` : "",
    `</p></div></body></html>`,
  ].join("")

  const text = [
    title,
    ...lines,
    ...(action ? [`${action.label}: ${action.url}`] : []),
    ...(hint ? [hint] : []),
    `--\n${reason}`,
    ...(settingsUrl ? [`${SETTINGS_LABEL}: ${settingsUrl}`] : []),
  ].join("\n\n")

  return { subject: oneLine(subject), html, text }
}

// Los avisos de invitación se apagan en /perfil/contacto.
const profileUrl = (url: string) => new URL("/perfil/contacto", url).href

export function projectPublishedEmail({ name, title, url }: { name: string; title: string; url: string }): Email {
  return render({
    subject: `${title} ya está publicado`,
    title: "Tu proyecto ya está publicado",
    lines: [`Hola, ${name}.`, `${title} ya se puede ver en la red de builders. Compartilo con quien quieras.`],
    action: { url, label: "Ver el proyecto" },
    // Sin el enlace a los avisos del perfil: este correo no se puede apagar desde ahí.
    reason: "Te llegó este correo porque sos parte del equipo de este proyecto en AI Builders GT.",
  })
}

/** Proyecto rechazado desde el panel → a su equipo, con el motivo y dónde corregirlo. */
export function projectRejectedEmail({
  name,
  title,
  note,
  editUrl,
}: {
  name: string
  title: string
  note: string
  editUrl: string
}): Email {
  return render({
    subject: "Tu proyecto necesita cambios",
    title: "Tu proyecto necesita cambios",
    lines: [
      `Hola, ${name}.`,
      `Revisamos ${title} y todavía no lo publicamos. Este es el motivo:`,
      ...note.split(/\n+/).map((line) => line.trim()).filter(Boolean),
      "Cuando lo corrijas, editalo y lo volvemos a revisar. El motivo también queda en tu perfil, en tus proyectos.",
    ],
    action: { url: editUrl, label: "Editar el proyecto" },
    reason: "Te llegó este correo porque sos parte del equipo de este proyecto en AI Builders GT.",
  })
}

export function inviteEmail({ inviterName, title, url }: { inviterName: string; title: string; url: string }): Email {
  return render({
    subject: `${inviterName} te invitó a ${title}`,
    title: "Te invitaron a un proyecto",
    lines: [`${inviterName} te invitó al equipo de ${title}.`, "Entrá a tu perfil para aceptar o rechazar la invitación."],
    action: { url, label: "Ver la invitación" },
    reason: `Te llegó este correo porque ${inviterName} te invitó a un proyecto en AI Builders GT.`,
    settingsUrl: profileUrl(url),
  })
}

export function reviewPendingEmail({
  title,
  authorName,
  studioHint,
}: {
  title: string
  authorName: string
  studioHint: string
}): Email {
  return render({
    subject: `Proyecto por revisar: ${title}`,
    title: "Hay un proyecto por revisar",
    lines: [`${authorName} subió ${title} y está esperando revisión.`],
    hint: studioHint,
    reason: "Te llegó este correo porque sos parte de la organización de AI Builders GT.",
  })
}

// ---------------------------------------------------------------- entrega 2

const CONVERSATION = "#conversacion"
const EXCERPT = 280

const excerpt = (value: string) => {
  const flat = oneLine(value)
  return flat.length > EXCERPT ? `${flat.slice(0, EXCERPT - 1).trimEnd()}…` : flat
}

export type SharedContacts = { email?: string; whatsapp?: string; linkedin?: string }

/** "Te echan la mano": al equipo del proyecto, con lo que quien ofrece eligió compartir. */
export function offerEmail({
  offererName,
  projectTitle,
  projectUrl,
  body,
  needTitle,
  shared,
}: {
  offererName: string
  projectTitle: string
  projectUrl: string
  body: string
  needTitle: string | null
  shared: SharedContacts
}): Email {
  const contacts = [
    shared.email ? `Correo: ${shared.email}` : null,
    shared.whatsapp ? `WhatsApp: ${shared.whatsapp}` : null,
    shared.linkedin ? `LinkedIn: ${shared.linkedin}` : null,
  ].filter((line): line is string => Boolean(line))
  return render({
    subject: `${offererName} te echa la mano con ${projectTitle}`,
    title: "Alguien te echa la mano",
    lines: [
      `${offererName} se ofreció a echarle la mano a ${projectTitle}.`,
      ...(needTitle ? [`Con: ${needTitle}`] : []),
      "Su mensaje:",
      ...body.split(/\n+/).map((line) => line.trim()).filter(Boolean),
      ...(contacts.length > 0 ? ["Para contactarle:", ...contacts] : []),
      "Su mensaje también quedó en la conversación del proyecto.",
    ],
    action: { url: `${projectUrl}${CONVERSATION}`, label: "Ver la conversación" },
    reason: `Te llegó este correo porque sos parte del equipo de ${projectTitle} en AI Builders GT.`,
    settingsUrl: profileUrl(projectUrl),
  })
}

export type DigestProject = { slug: string; title: string; comments: { author: string; body: string }[] }

/** Resumen diario de comentarios nuevos (sin las ofertas, que ya llegaron al momento). */
export function digestEmail({ name, siteUrl, projects }: { name: string; siteUrl: string; projects: DigestProject[] }): Email {
  const total = projects.reduce((n, p) => n + p.comments.length, 0)
  const what = total === 1 ? "1 comentario nuevo" : `${total} comentarios nuevos`
  const where = projects.length === 1 ? projects[0].title : "tus proyectos"
  const url = (slug: string) => `${new URL(`/proyectos/${slug}`, siteUrl).href}${CONVERSATION}`
  const lines = [`Hola, ${name}. Esto se comentó en las últimas horas:`]
  for (const project of projects) {
    lines.push(`${project.title} (${url(project.slug)})`)
    for (const comment of project.comments) lines.push(`${comment.author}: ${excerpt(comment.body)}`)
  }
  return render({
    subject: `${what} en ${where}`,
    title: what.charAt(0).toUpperCase() + what.slice(1),
    lines,
    action: { url: url(projects[0]?.slug ?? ""), label: "Ver la conversación" },
    reason: "Te llegó este resumen porque sos parte del equipo de estos proyectos en AI Builders GT. Llega como máximo una vez al día.",
    settingsUrl: profileUrl(siteUrl),
  })
}

/** Reporte de un comentario: a organizadores. */
export function reportEmail({
  reason,
  excerpt: reported,
  projectUrl,
  studioHint,
}: {
  reason: string | null
  excerpt: string
  projectUrl: string
  studioHint: string
}): Email {
  return render({
    subject: "Reportaron un comentario",
    title: "Reportaron un comentario",
    lines: [`Comentario: «${excerpt(reported)}»`, `Motivo: ${reason?.trim() || "sin motivo"}`],
    action: { url: `${projectUrl}${CONVERSATION}`, label: "Ver la conversación" },
    hint: studioHint,
    reason: "Te llegó este correo porque sos parte de la organización de AI Builders GT.",
  })
}
