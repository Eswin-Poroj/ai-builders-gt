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
