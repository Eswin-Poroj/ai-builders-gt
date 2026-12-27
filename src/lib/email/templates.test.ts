// Corre con: npm test (node --test con tipos removidos; sin dependencias).
import assert from "node:assert/strict"
import { test } from "node:test"
import { inviteEmail, projectPublishedEmail, reviewPendingEmail } from "./templates.ts"

const EVIL = `<script>alert("x")</script> & 'co'`
const ESCAPED = "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; &#39;co&#39;"
const SITE = "https://aibuildersgt.com"
const STUDIO = "Publicalo en https://supabase.com/dashboard/project/abc/editor"

const all = (title: string, person: string) => [
  projectPublishedEmail({ name: person, title, url: `${SITE}/proyectos/ojo-de-roya` }),
  inviteEmail({ inviterName: person, title, url: `${SITE}/perfil#invitaciones` }),
  reviewPendingEmail({ title, authorName: person, studioHint: STUDIO }),
]

test("el título y el nombre salen escapados en html y tal cual en text", () => {
  for (const mail of all(EVIL, EVIL)) {
    assert.ok(!mail.html.includes("<script>"), mail.html)
    assert.equal(mail.html.split(ESCAPED).length - 1 >= 2, true, mail.html)
    assert.ok(mail.text.includes(EVIL), mail.text)
  }
})

test("cada plantilla trae la URL completa y por qué llega", () => {
  const [published, invite, review] = all("Ojo de roya", "Ana")
  for (const body of [published.html, published.text]) {
    assert.ok(body.includes(`${SITE}/proyectos/ojo-de-roya`))
    assert.ok(body.includes("Te llegó este correo porque sos parte del equipo"))
  }
  for (const body of [invite.html, invite.text]) {
    assert.ok(body.includes(`${SITE}/perfil#invitaciones`))
    assert.ok(body.includes("Te llegó este correo porque Ana te invitó"))
  }
  for (const body of [review.html, review.text]) {
    assert.ok(body.includes("https://supabase.com/dashboard/project/abc/editor"))
    assert.ok(body.includes("Te llegó este correo porque sos parte de la organización"))
  }
})

test("solo la invitación enlaza a los avisos de /perfil (es el único aviso que se apaga ahí)", () => {
  const [published, invite, review] = all("Ojo de roya", "Ana")
  assert.ok(invite.html.includes(`href="${SITE}/perfil/contacto"`), invite.html)
  assert.match(invite.text, /https:\/\/aibuildersgt\.com\/perfil\/contacto$/m)
  assert.ok(invite.text.includes("Tus avisos por correo se manejan en tu perfil"))
  for (const mail of [published, review]) {
    assert.ok(!mail.html.includes("/perfil"), mail.html)
    assert.ok(!mail.text.includes("/perfil"), mail.text)
    assert.ok(!mail.text.includes("Tus avisos por correo"), mail.text)
  }
})

test("el asunto es una sola línea", () => {
  for (const mail of all("Uno\r\nBcc: otro", "Ana\nMaría")) {
    assert.ok(mail.subject.length > 0)
    assert.doesNotMatch(mail.subject, /[\r\n]/)
  }
})

// ---------------------------------------------------------------- entrega 2

test("te echan la mano: trae solo los contactos que se compartieron, el mensaje y la búsqueda", async () => {
  const { offerEmail } = await import("./templates.ts")
  const mail = offerEmail({
    offererName: "Beto",
    projectTitle: "Hermes",
    projectUrl: `${SITE}/proyectos/hermes`,
    body: "Doy un taller los sábados.\nLo puedo probar con mi grupo.",
    needTitle: "Alguien que lo pruebe en un aula",
    shared: { whatsapp: "+50255550000", linkedin: "https://www.linkedin.com/in/beto" },
  })
  assert.match(mail.subject, /Beto te echa la mano con Hermes/)
  for (const body of [mail.html, mail.text]) {
    assert.ok(body.includes("+50255550000"), body)
    assert.ok(body.includes("https://www.linkedin.com/in/beto"), body)
    assert.ok(body.includes("Alguien que lo pruebe en un aula"), body)
    assert.ok(body.includes("Lo puedo probar con mi grupo."), body)
    assert.ok(body.includes(`${SITE}/proyectos/hermes#conversacion`), body)
    assert.ok(body.includes(`${SITE}/perfil/contacto`), body)
    assert.ok(!body.includes("Correo:"), "no compartió el correo")
  }
})

test("te echan la mano: escapa el mensaje y el nombre", async () => {
  const { offerEmail } = await import("./templates.ts")
  const mail = offerEmail({
    offererName: EVIL,
    projectTitle: "Hermes",
    projectUrl: `${SITE}/proyectos/hermes`,
    body: EVIL,
    needTitle: null,
    shared: { email: "beto@example.com" },
  })
  assert.ok(!mail.html.includes("<script>"), mail.html)
  assert.ok(mail.text.includes(EVIL))
  assert.ok(mail.text.includes("Correo: beto@example.com"))
  assert.doesNotMatch(mail.subject, /[\r\n]/)
})

test("resumen diario: agrupa por proyecto y enlaza a cada conversación", async () => {
  const { digestEmail } = await import("./templates.ts")
  const mail = digestEmail({
    name: "Ana",
    siteUrl: SITE,
    projects: [
      { slug: "hermes", title: "Hermes", comments: [{ author: "Beto", body: "¿Funciona sin internet?" }, { author: "Dora", body: "Me encantó." }] },
      { slug: "ojo-de-roya", title: "Ojo de roya", comments: [{ author: "Cuenta eliminada", body: "Hola" }] },
    ],
  })
  assert.match(mail.subject, /3 comentarios nuevos en tus proyectos/)
  for (const body of [mail.html, mail.text]) {
    assert.ok(body.includes("Hermes"), body)
    assert.ok(body.includes("Beto: ¿Funciona sin internet?"), body)
    assert.ok(body.includes(`${SITE}/proyectos/hermes#conversacion`), body)
    assert.ok(body.includes(`${SITE}/proyectos/ojo-de-roya#conversacion`), body)
    assert.ok(body.includes(`${SITE}/perfil/contacto`), body)
  }
  assert.ok(mail.text.indexOf("Hermes") < mail.text.indexOf("Ojo de roya"))
})

test("resumen diario: un solo proyecto lo nombra en el asunto", async () => {
  const { digestEmail } = await import("./templates.ts")
  const mail = digestEmail({ name: "Ana", siteUrl: SITE, projects: [{ slug: "hermes", title: "Hermes", comments: [{ author: "Beto", body: "Hola" }] }] })
  assert.match(mail.subject, /1 comentario nuevo en Hermes/)
})

test("reporte: a organizadores, con el texto reportado y sin enlace a avisos", async () => {
  const { reportEmail } = await import("./templates.ts")
  const mail = reportEmail({ reason: "spam", excerpt: "compre ya", projectUrl: `${SITE}/proyectos/hermes`, studioHint: STUDIO })
  for (const body of [mail.html, mail.text]) {
    assert.ok(body.includes("spam") && body.includes("compre ya"), body)
    assert.ok(body.includes(`${SITE}/proyectos/hermes#conversacion`), body)
    assert.ok(!body.includes("/perfil"), body)
  }
})

test("projectRejectedEmail: el motivo sale escapado, por párrafos, y el link para editar", async () => {
  const { projectRejectedEmail } = await import("./templates.ts")
  const mail = projectRejectedEmail({
    name: "Lucía",
    title: "Ojo de Roya",
    note: "<b>Falta</b> un link\n\nal demo",
    editUrl: `${SITE}/proyectos/ojo-de-roya/editar`,
  })
  assert.equal(mail.subject, "Tu proyecto necesita cambios")
  assert.ok(!mail.html.includes("<b>Falta</b>"), mail.html)
  assert.ok(mail.html.includes("&lt;b&gt;Falta&lt;/b&gt; un link"), mail.html)
  assert.ok(mail.html.includes(">al demo</p>"), "cada línea del motivo es un párrafo")
  assert.ok(mail.html.includes(`href="${SITE}/proyectos/ojo-de-roya/editar"`), mail.html)
  assert.ok(mail.text.includes("<b>Falta</b> un link"), "el texto plano va tal cual")
  assert.ok(mail.text.includes("Ojo de Roya"))
  assert.ok(mail.text.includes(`${SITE}/proyectos/ojo-de-roya/editar`))
})
