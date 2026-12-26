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
