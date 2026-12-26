# Red de builders, entrega 2: interacción en proyectos. Plan de implementación

> **Para agentes:** usar superpowers:subagent-driven-development o superpowers:executing-plans, tarea por tarea. Los pasos van con casillas (`- [ ]`).

**Objetivo:** que en `/proyectos/[slug]` una persona con cuenta pueda decir Lo probé y Lo usaría, comentar y ofrecer su mano en una búsqueda. Al dueño le llega el correo con el contacto que la persona eligió compartir.

**Arquitectura:** la página del proyecto sigue estática. Una isla del cliente lee conteos y conversación de Supabase (lo público, por RLS) y escribe por server actions que llaman RPCs `security definer`. Las reglas, los límites y el tope de correos viven en la base. El resumen diario de comentarios sale con Vercel Cron. Detalle y alternativas: [ADR-0004](../../adr/0004-interaccion-en-proyectos.md).

**Stack:** Next.js 16.3.2 (App Router, server actions, `useActionState`), React 19.2, `@supabase/ssr` 0.12, Postgres 16 / Supabase, Resend (API), Vercel Hobby (Cron).

**Spec:** [diseño de la red de builders](../specs/2026-12-09-red-de-builders-design.md), §7.4 (datos), §7.6 (permisos), §9 (moderación), §10 (correos) y §11 (entrega 2). Prototipo aprobado: canvas "Red de builders", pantalla `RedProyectoSesion` (https://claude.ai/code/artifact/17d03a70-7f77-48c0-af32-a7c37bb74de6).

## Restricciones globales

- Leer `node_modules/next/dist/docs/` antes de escribir código de Next (ver `AGENTS.md`): APIs de caché, server actions y route handlers cambiaron en Next 16.
- Textos en español de Guatemala, con voseo. Diseño: el de la home en producción (Fraunces + Figtree, fondo `#0f0a1e`, menta `#5eead4`, violeta, teal) y los tokens de `.hm` en `src/components/home/home.css`.
- Sin presupuesto: Vercel Hobby, Supabase gratis, Resend gratis (100 correos al día, contando los enlaces de entrada).
- Nunca tocar los proyectos de Supabase de Carla. Las migraciones las corre Eswin en el SQL Editor y deben ser idempotentes.
- Las tablas nuevas no tienen permisos de escritura para `anon` ni `authenticated`: todo se escribe por RPC. El esquema `private` no se expone.
- Valores fijos del diseño:
  - `body`: 1 a 1,000 caracteres.
  - `kind`: `comment` | `offer`.
  - Reacciones: `probe` | `usaria`.
  - Respuestas: un solo nivel.
  - Límites: 20 comentarios y 5 ofertas por persona por hora.
  - Tope de correos: 80 al día en total y el resumen se corta en 60. El día se cuenta en hora de Guatemala.
- Los comentarios se muestran como texto plano: sin HTML ni markdown, y los links no son clicables en esta entrega (decisión mía, contra el spam).
- Cada constante va con nombre (ver `/projects/…/preferences.md`: constantes en vez de literales; los datos salen de la base).
- Pruebas: funciones puras con `npm test` (`node --experimental-strip-types --test`). Las de `src/lib` no importan nada para que corran sin bundler. Para RLS y RPCs: `bash supabase/tests/run.sh` contra el Postgres local.
- Solo Eswin fusiona PRs.

## Qué revisar con más cuidado

Casos que el spec da por cubiertos y ninguna prueba obvia ejercita:

1. **Doble envío de una oferta** (doble clic, reintento de red): debe quedar una sola oferta y salir un solo correo. Prueba: `add_comment` con la misma `client_key` dos veces → un registro; `claim_email` para esa oferta → una sola vez `true`.
2. **Persona con perfil `pending` o `hidden`** intenta reaccionar o comentar → `NOT_PUBLISHED`. Lo mismo en un proyecto `pending`, `rejected` o `hidden` → `NOT_FOUND`.
3. **Cuenta borrada:** sus comentarios quedan con autor nulo y se muestran como "Cuenta eliminada", sin foto. Sus reacciones se borran. Prueba SQL sobre `delete_my_profile`.
4. **Sin cupo de correos:** la oferta se guarda y la respuesta dice que no se avisó por correo. La interfaz lo muestra en vez de "Le avisamos por correo".
5. **Proyecto que se oculta con conversación:** la conversación deja de leerse por RLS y las RPCs rechazan escrituras nuevas.

---

## Antes de empezar: ¿va la entrega 2?

El spec (§11) pide revisar con datos de uso antes de arrancar. Eswin corre esto en el SQL Editor y decide si va completa, recortada o no va:

```sql
select
  (select count(*) from public.builders where status = 'published' and auth_user_id is not null) as cuentas_con_perfil,
  (select count(*) from public.projects where status = 'published') as proyectos_publicados,
  (select count(*) from public.projects where status = 'pending') as en_revision,
  (select count(*) from public.project_needs where status = 'open') as busquedas_abiertas;
```

---

## Deuda que conviene pagar antes (PR A, chico)

Puntaje = (impacto + riesgo) × (6 − esfuerzo), cada uno de 1 a 5.

| # | Deuda | Tipo | Imp. | Riesgo | Esf. | Puntaje | Por qué ahora |
|---|---|---|---|---|---|---|---|
| D1 | Los previews de Vercel usan la base y Resend de producción | Infraestructura | 4 | 5 | 1 | **45** | Con comentarios, probar en un preview publica comentarios reales y manda correos reales a dueños reales |
| D3 | Las migraciones se corren a mano y no queda registro de cuáles están aplicadas | Infraestructura | 3 | 4 | 1 | **35** | La entrega 2 depende de que la migración de JSONB y la de la entrega 1 estén; hoy no hay forma de comprobarlo |
| D2 | No hay CI: `npm test` y las pruebas SQL solo corren en una máquina | Pruebas | 4 | 4 | 2 | **32** | Se agregan RPCs con reglas de seguridad; una regresión de RLS debe frenar el PR |
| D4 | Nadie se entera si un webhook o un correo falla | Observabilidad | 3 | 3 | 1 | **30** | Ya pasó: los webhooks respondían 401 y no lo vimos durante días |
| D5 | Las pruebas SQL viejas reaplican migraciones y necesitan "preludios" para cada cambio | Pruebas | 2 | 2 | 3 | 12 | Después de la entrega 2 |
| D7 | `unstable_cache` en 10 lugares; Next 16 tiene APIs de caché nuevas | Dependencias | 2 | 2 | 3 | 12 | Después, con la guía de Next 16 en mano |
| D8 | 9 errores de lint de antes (JSX dentro de `try/catch` en `bienvenida`, `proyectos/nuevo` y `proyectos/[slug]/editar`; `setState` dentro de efectos en `account-button` y `projects-gallery`; memoización en `builders-map`). La CI los reporta sin frenar | Código | 2 | 2 | 2 | 16 | Encontrado al montar la CI; en su propio PR |
| D6 | CSS sin usar en `src/components/auth/perfil.css` (`pf-head`, `pf-readonly`, `pf-signout`) | Código | 1 | 1 | 1 | 10 | Va de paso en el PR A |

### Tarea 1: guardas para previews, registro de migraciones y chequeos de salud (D1, D3, D4, D6)

**Archivos:**
- Modificar: `src/lib/email/send.ts`
- Crear: `src/lib/email/environment.ts` + `environment.test.ts`
- Crear: `supabase/migrations/20261228110000_schema_log.sql` + `supabase/tests/schema_log_test.sql`
- Modificar: `docs/red-operacion.md`, `src/components/auth/perfil.css`

**Interfaces:**
- Produce: `canSendEmail(env: { VERCEL_ENV?: string; EMAIL_ALLOW_PREVIEW?: string }): boolean`, que es `true` solo en producción o con `EMAIL_ALLOW_PREVIEW === "1"`.
- Produce: tabla `private.schema_log (name text primary key, applied_at timestamptz default now())`. Desde esta migración, cada migración nueva termina con `insert into private.schema_log (name) values ('<archivo>') on conflict do nothing;`.

- [ ] **Paso 1: prueba que falla.** `canSendEmail({ VERCEL_ENV: "preview" }) === false`, `canSendEmail({ VERCEL_ENV: "production" }) === true`, `canSendEmail({ VERCEL_ENV: "preview", EMAIL_ALLOW_PREVIEW: "1" }) === true`, `canSendEmail({}) === false`.
- [ ] **Paso 2:** implementar y usarlo al inicio de `sendEmail`. Fuera de producción, en vez de mandar, registra `[correo] preview: no se mandó` y devuelve `{ ok: false }`.
- [ ] **Paso 3:** migración `schema_log`. Si las tablas o columnas de cada migración ya existen, registra también las anteriores (`20261210120000` … `20261227120000`); así la tabla queda al día. Prueba SQL: al aplicar dos veces quedan las mismas filas.
- [ ] **Paso 4:** agregar a `docs/red-operacion.md` la sección "Chequeo de salud", con tres consultas:
  - las últimas 20 respuestas de `net._http_response` con su estado;
  - `select * from private.schema_log order by applied_at`;
  - cómo ver en Resend los correos del día.
- [ ] **Paso 5:** borrar las tres reglas de CSS sin uso. Verificación: `grep -rn "pf-head\|pf-readonly\|pf-signout" src` no devuelve nada.
- [ ] **Paso 6:** `npm test` y `bash supabase/tests/run.sh` en verde. Commit: `chore: correos solo en producción, registro de migraciones y chequeo de salud`.

### Tarea 2: CI en GitHub Actions (D2)

**Archivos:** crear `.github/workflows/ci.yml`.

- [ ] **Paso 1:** un job en `ubuntu-latest` con:
  - Node 22;
  - `npm ci`, `npm test`, `npx tsc --noEmit` y `npm run lint` (si el script existe);
  - un servicio `postgres:16` para las pruebas SQL.

  `supabase/tests/run.sh` hoy usa un socket local. Se le agregan variables `PGHOST` y `PGPORT`, con los valores de hoy por defecto, para que funcione en CI sin cambiar el uso local.
- [ ] **Paso 2:** abrir el PR A y comprobar que el check corre y queda en verde. Si `run.sh` necesita algo del sistema (`_stub.sql` simula `auth` y `storage`), documentarlo en el mismo archivo.
- [ ] **Paso 3:** commit: `ci: pruebas de TS y SQL en cada PR`.

---

## Entrega 2 (PR B1: reacciones y conversación; PR B2: ofertas, correos y conteos)

### Tarea 3: migración de interacción (PR B1)

**Archivos:**
- Crear: `supabase/migrations/20261228120000_red_entrega_2.sql`
- Crear: `supabase/tests/red_entrega_2_test.sql`

**Interfaces que produce** (los nombres son fijos; los consumen las tareas 4 a 7):

Tablas:

- `public.project_reactions (project_id uuid fk on delete cascade, builder_id uuid fk on delete cascade, kind text check in ('probe','usaria'), created_at timestamptz default now(), primary key (project_id, builder_id, kind))`.
- `public.comments`, con estas columnas:
  - `id uuid pk default gen_random_uuid()`
  - `project_id fk on delete cascade`
  - `builder_id uuid null fk on delete set null`
  - `body text check (char_length between 1 and 1000)`
  - `kind text check in ('comment','offer') default 'comment'`
  - `need_id uuid null fk project_needs on delete set null`, solo con `kind = 'offer'` (check)
  - `parent_id uuid null fk comments on delete cascade`
  - `status text check in ('visible','hidden') default 'visible'`
  - `client_key uuid not null`
  - `created_at`, `edited_at`
  - `unique (builder_id, client_key)`
  - índices por `(project_id, created_at)` y por `(builder_id, created_at)`
- `private.reports (id, comment_id null, project_id null, reporter_id, reason text ≤ 300, created_at)`, con un check de que exactamente uno de los dos ids viene, y `unique (reporter_id, comment_id)`.
- `private.email_log (id bigserial, kind text, ref uuid null, sent_on date default (now() at time zone 'America/Guatemala')::date, created_at)`, con `unique (kind, ref)` cuando `ref` no es nulo.
- `private.comment_digests (comment_id pk, sent_at)`.

Vista:

- `public.project_stats (project_id, probe_count, usaria_count, offer_people)`, solo de proyectos `published`. `offer_people` = personas distintas con una oferta visible.

RPCs para `authenticated`:

| Función | Devuelve | Errores (`private.fail`) |
|---|---|---|
| `react_to_project(p_slug text, p_kind text, p_on boolean)` | `jsonb {probe_count, usaria_count, mine: text[]}` | `NOT_PUBLISHED`, `NOT_FOUND`, `OWN_PROJECT`, `VALIDATION` |
| `add_comment(p_slug text, p jsonb {body, kind, need_id?, parent_id?, client_key})` | `jsonb` del comentario creado (mismo formato que la lectura pública) | `NOT_PUBLISHED`, `NOT_FOUND`, `VALIDATION`, `RATE_LIMIT`, `OWN_PROJECT` (oferta a lo propio) |
| `edit_comment(p_id uuid, p_body text)` | `jsonb` | `NOT_FOUND`, `VALIDATION` |
| `hide_comment(p_id uuid)` | `void` | `NOT_FOUND` (solo el dueño del proyecto o un admin) |
| `report_content(p jsonb {comment_id? , project_id?, reason})` | `void` | `VALIDATION`, `RATE_LIMIT` (10 por hora) |

Solo para `service_role`:

- `claim_email(p_kind text, p_ref uuid) returns boolean`: aplica el tope de 80 al día; para `kind = 'digest'`, el de 60. Con `ref`, no repite.

RLS de lectura para `anon` y `authenticated`:

- `project_reactions` y `comments` de proyectos `published`.
- En `comments`, solo `status = 'visible'`.
- `private.*`: sin lectura.

`delete_my_profile()` cambia así:
- antes de borrar al builder, sus comentarios quedan con `builder_id = null` (lo hace el `on delete set null`);
- las reacciones se borran por cascada;
- no hace falta lógica nueva, pero se prueba.

Pruebas SQL (nombres de las aserciones):

- `anon no puede insertar en comments ni project_reactions`
- `reaccionar a lo propio da OWN_PROJECT`
- `perfil pending no comenta`
- `proyecto hidden no se lee ni acepta comentarios`
- `el comentario número 21 en una hora da RATE_LIMIT`
- `la oferta número 6 en una hora da RATE_LIMIT`
- `misma client_key devuelve el mismo comentario`
- `respuesta a una respuesta da VALIDATION`
- `oferta con need_id de otro proyecto da VALIDATION`
- `hide_comment de alguien ajeno da NOT_FOUND`
- `al borrar la cuenta, el comentario queda con builder_id null`
- `claim_email: el 81 del día da false y el digest 61 da false`
- `claim_email con la misma ref da true una sola vez`
- `project_stats cuenta personas distintas en offer_people`

- [ ] **Paso 1:** escribir `red_entrega_2_test.sql` con las aserciones de arriba y correrlo: falla porque la migración no existe.
- [ ] **Paso 2:** escribir la migración siguiendo el estilo de `20261210120000_red_entrega_1.sql`: `private.my_builder()`, `private.fail()`, `search_path = ''` y revocaciones explícitas. Al final, `insert into private.schema_log`.
- [ ] **Paso 3:** `bash supabase/tests/run.sh`: todas OK, incluida la reaplicación (idempotencia).
- [ ] **Paso 4:** commit: `feat(red): reacciones, comentarios, reportes y tope de correos en la base`.

### Tarea 4: validación, tipos y lectura en TS (PR B1)

**Archivos:**
- Crear: `src/lib/interaction/rules.ts` + `rules.test.ts` (sin imports)
- Crear: `src/lib/interaction/types.ts`
- Crear: `src/lib/interaction/read.ts` (cliente del navegador)
- Crear: `src/app/actions/interaction.ts`
- Modificar: `src/lib/actions/rpc-error.ts` (códigos `RATE_LIMIT` y `OWN_PROJECT`, con sus mensajes)
- Crear: `src/content/interaction.ts` (todo el texto de la isla)

**Interfaces:**

Constantes y validación:

- `COMMENT_LIMITS = { body: 1000, perHour: 20, offersPerHour: 5 }`
- `REACTION = { probe: "probe", usaria: "usaria" } as const`
- `validateCommentBody(body: string): { ok: true; value: string } | { ok: false; error: string }`
- `reactionLabel(count: number, mine: boolean): string`: "14 personas" o "Vos y 14 personas más"; el singular también.

Tipos:

- `PublicComment = { id, kind, body, needTitle: string | null, parentId: string | null, createdAt, editedAt: string | null, author: { handle: string; name: string; avatarUrl: string | null } | null }`. Con `author: null` se muestra "Cuenta eliminada".
- `ProjectInteractionData = { probeCount, usariaCount, offerPeople, mine: ReactionKind[], comments: PublicComment[], viewer: { builderId: string; name: string; isOwner: boolean } | null }`.

Lectura:

- `loadInteraction(slug: string): Promise<ProjectInteractionData>`. Lee con el cliente del navegador. `viewer` y `mine` salen de una ruta `GET /api/proyectos/[slug]/interaccion`, privada y `no-store`, que extiende el patrón de `/miembro`.
- Los 50 comentarios más recientes, con un botón "Ver anteriores" que pagina por `created_at`.

Server actions, que devuelven `{ ok: true, data } | { ok: false, error: string }`:

- `react(slug, kind, on)`
- `comment(slug, formData)`
- `editComment(id, body)`
- `hideComment(id)`
- `report(input)`

- [ ] **Paso 1:** pruebas de `rules.test.ts`:
  - `validateCommentBody("  ")` da error;
  - con 1,001 caracteres da error;
  - quita los espacios de los extremos;
  - `reactionLabel(0, false)` = "Sé la primera persona";
  - `reactionLabel(1, true)` = "Vos";
  - `reactionLabel(15, true)` = "Vos y 14 personas más".
- [ ] **Paso 2:** implementar. Correr `npm test`.
- [ ] **Paso 3:** las actions llaman la RPC con el cliente del servidor y traducen el error con `rpc-error.ts`. No hay `revalidatePath`: la página no cambia.
- [ ] **Paso 4:** commit: `feat(red): reglas y acciones de interacción`.

### Tarea 5: la isla en la página del proyecto (PR B1, con la hoja de oferta en B2)

**Archivos:**
- Crear en `src/components/interaction/`:
  - `project-interaction.tsx` (cliente)
  - `reaction-bar.tsx`
  - `conversation.tsx`
  - `comment-item.tsx`
  - `offer-sheet.tsx`
  - `interaction.css`
- Modificar: `src/app/(home)/proyectos/[slug]/page.tsx`: monta `<ProjectInteraction slug needs ownerName />` debajo del encabezado y la conversación en la columna principal, como en el prototipo `RedProyectoSesion`.

**Diseño:** el prototipo aprobado es la referencia. Lo único llamativo de la página es la barra de reacciones: tres botones de 64 px de alto con ícono en círculo, título y conteo. El resto queda sobrio:

- La conversación es una lista sin tarjetas por comentario. Los comentarios propios llevan un borde menta.
- Las ofertas llevan la etiqueta "Te echo la mano" y "Con: …" cuando responden a una búsqueda.
- Las respuestas van sangradas un nivel.

**Estados:**

| Estado | Qué se ve |
|---|---|
| Cargando | Esqueleto de la barra y de tres comentarios; nunca un spinner solo |
| Sin comentarios | "Nadie ha comentado todavía. Contá si lo probaste o qué le preguntarías." |
| Error de lectura | "No pudimos cargar la conversación." y un botón "Reintentar" |
| Sin sesión | Los botones se ven con sus conteos. Al tocarlos lleva a `/entrar?next=/proyectos/<slug>#conversacion`; el formulario dice "Entrá para comentar" |
| Perfil sin terminar | "Terminá tu perfil para comentar", con un link a `/bienvenida?next=…` |
| Proyecto propio | Las reacciones se muestran sin botón. Cada comentario de la conversación tiene "Ocultar" |

**Más reglas de la isla:**

- Las reacciones son optimistas: el botón cambia al momento y se revierte si la acción falla, con un mensaje en `role="status"`.
- El formulario de comentario usa `useActionState`. Manda una `client_key` (`crypto.randomUUID()`) que se genera una vez por borrador y el botón se bloquea mientras se envía, así no hay dobles envíos.
- La hoja de oferta (B2) es un `dialog`:
  - en celular ocupa todo el ancho desde abajo; en escritorio va centrada;
  - el foco se queda dentro, Escape cierra y al cerrar vuelve el foco al botón;
  - lleva la lista de búsquedas abiertas más "Otra cosa", el mensaje, y el bloque "Público / Solo para <dueño>" con los contactos que la persona comparte (de `get_my_settings`) y un link "Cambiar" a `/perfil/contacto`.
- `prefers-reduced-motion`: sin animación al abrir la hoja.

- [ ] **Paso 1:** construir la isla con datos de `loadInteraction`.
- [ ] **Paso 2:** revisar en el preview, en celular (390 px) y escritorio: con sesión, sin sesión y como dueño. Usar una cuenta de prueba y borrar después los comentarios de prueba (ver D1).
- [ ] **Paso 3:** commit: `feat(red): reacciones y conversación en la página del proyecto`.

### Tarea 6: correos de oferta, reportes y resumen diario (PR B2)

**Archivos:**
- Modificar: `src/lib/email/notify.ts`, `src/lib/email/templates.ts` y `templates.test.ts`
- Crear: `src/app/api/cron/comentarios/route.ts`, `vercel.json`

**Interfaces:**
- `notifyOffer(commentId: string): Promise<{ emailed: boolean }>`
  - llama `claim_email('offer', commentId)`;
  - destinatarios: dueño y miembros `accepted` con `notify_offers`;
  - el cuerpo lleva el mensaje, la búsqueda y los contactos que quien ofrece marcó para compartir (`share_*`).
- `notifyReport(reportId: string)`: va a `ORGANIZER_EMAILS`, con `claim_email('report', reportId)`.
- `GET /api/cron/comentarios`, cuando llega `Authorization: Bearer ${CRON_SECRET}`:
  - por cada dueño o miembro con `notify_comments`, junta los comentarios visibles de las últimas 24 horas que no estén en `private.comment_digests`;
  - con `claim_email('digest', null)`, manda un correo por persona;
  - marca esos comentarios como resumidos.
- `vercel.json`: `{ "crons": [{ "path": "/api/cron/comentarios", "schedule": "0 13 * * *" }] }`, que son las 7:00 en Guatemala.
- `add_comment` con `kind = 'offer'` responde `{ comment, emailed }`. La isla muestra "Le avisamos a <dueño> por correo" o "Tu oferta quedó en la conversación. Hoy no pudimos mandarle el correo".

- [ ] **Paso 1:** pruebas de plantillas:
  - el correo de oferta incluye los contactos compartidos y ningún otro;
  - lleva el link a `/perfil/contacto`;
  - el texto plano tiene el mismo contenido;
  - el resumen agrupa por proyecto.
- [ ] **Paso 2:** implementar. Prueba del cron: sin `CRON_SECRET` correcto responde 401.
- [ ] **Paso 3:** commit: `feat(red): correos de mano, reportes y resumen diario`.

### Tarea 7: conteos en `/proyectos` (PR B2)

**Archivos:**
- Modificar: `src/lib/projects/data.ts` (`fetchProjectStats`, con `unstable_cache` y tag `project-stats`, `revalidate: 600`)
- Modificar: `src/components/projects/project-card.tsx`, `src/lib/projects/types.ts`

El filtro "Buscan ayuda" y el "Busca: …" de cada tarjeta ya existen. Solo faltan los conteos: "14 lo probaron · 9 lo usarían", y se ocultan si son 0.

- [ ] **Paso 1:** leer `project_stats` y unirlo por `project_id`. Si la vista no existe (migración pendiente), las tarjetas se ven como hoy.
- [ ] **Paso 2:** commit: `feat(proyectos): conteos de reacciones en las tarjetas`.

### Tarea 8: documentación y textos legales (PR B2)

- [ ] `docs/red-operacion.md`:
  - aplicar `20261228120000_red_entrega_2.sql` (después del deploy, como la de JSONB);
  - crear `CRON_SECRET` en Vercel (Production);
  - cómo ocultar un comentario en Studio;
  - cómo revisar `private.reports`;
  - qué hacer si se llega al tope de correos.
- [ ] Privacidad y condiciones: los comentarios y ofertas son públicos; el contacto de una oferta solo le llega al dueño; existen los reportes y la moderación. **Es contenido público: Eswin lo revisa antes de fusionar.**
- [ ] Verificación final: `npm test`, `bash supabase/tests/run.sh`, CI en verde y el preview revisado en celular y escritorio. PRs B1 y B2 abiertos con su orden de despliegue.

## Orden

PR A → (Eswin fusiona) → PR B1 → (migración) → PR B2.

B1 sin B2 ya sirve: hay reacciones y conversación, sin ofertas ni correos. "Terminado" (spec §11) se cumple con B2: alguien ofrece su mano en una búsqueda ajena, el comentario aparece y al dueño le llega el correo con el contacto elegido.

## Lo que queda para la entrega 3

Seguir, `/inicio`, Rumbo al martes (`tuesday_ranking`) y la actividad. `project_reactions.created_at` ya deja lista la cuenta de 7 días.
