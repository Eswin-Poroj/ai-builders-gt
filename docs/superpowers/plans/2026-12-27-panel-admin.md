# Panel /admin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Un panel `/admin`, protegido y pensado primero para el celular, donde Eswin publica o rechaza proyectos, decide propuestas de charla, resuelve reportes, modera y ve el historial, sin abrir Supabase Studio.

**Architecture:** Capas limpias dentro de `src/lib/admin/`. `domain/` es puro: constantes, transiciones y validación. `application/` tiene un caso de uso por decisión y recibe los puertos por parámetro. `infrastructure/` tiene los adaptadores de Supabase (RPCs `admin_*`) y de correo. `container.ts` arma todo. La presentación vive en `src/app/(home)/admin/**`, `src/app/actions/admin.ts` y `src/components/admin/*`. Las RPCs vuelven a revisar `private.is_admin()` y escriben `private.admin_actions` en la misma transacción.

**Tech Stack:** Next.js 16.3.2 (App Router, Server Actions, `useActionState`), React 19.2, Supabase (Postgres 16, RLS, security definer), Resend, `node --test` con `--experimental-strip-types`.

**Spec:** `docs/superpowers/specs/2026-12-27-panel-admin-design.md` · **ADR:** `docs/adr/0005-panel-admin-capas.md` · **Prototipo:** canvas "Panel /admin".

## Global Constraints

- Estados, decisiones, códigos de error y límites van en constantes con nombre; nunca strings sueltos en condicionales (preferencia de Eswin).
- `domain/` y `application/` no importan `next/*`, `@supabase/*`, `@/lib/supabase/*` ni `@/lib/email/*`. Imports relativos con extensión `.ts` (los corre `node --test`).
- Toda RPC `admin_*` es `security definer`, `set search_path = ''`, empieza con `if not private.is_admin() then perform private.fail('FORBIDDEN')`, y se le da `execute` solo a `authenticated`. Las de correo, solo a `service_role`.
- Toda decisión escribe una fila en `private.admin_actions` en la misma transacción.
- Una transición no válida responde `private.fail('CONFLICT')`.
- La migración es `supabase/migrations/20261229120000_admin.sql`. Es idempotente y termina con `insert into private.schema_log … on conflict do nothing`. Eswin la corre a mano.
- No admin → `notFound()` (404). Sin sesión → `/entrar?next=/admin`.
- Las páginas `/admin` son dinámicas, `robots: { index: false, follow: false }`.
- El motivo es obligatorio al rechazar un proyecto: de 10 a 500 caracteres. En propuestas es opcional: hasta 500.
- El correo de rechazo usa `claim_email('rejection', <admin_actions.id>)`, sale después de guardar la decisión y nunca la revierte.
- Celular primero (desde 320px); índice lateral desde 960px. Texto base 17px, nada menor a 14px. Bordes de controles `rgba(246,242,255,.55)`. Foco con anillo menta de 3px y 3px de separación. Áreas táctiles de 44px o más; los botones de decisión, de 56px.
- Deshacer no tiene tiempo límite. El aviso tras decidir es `role="status"`.
- Copy con voseo. Sin "·" para unir datos. Sin degradados.

## Rulings (decisiones sobre huecos del spec)

1. **Ruta:** `src/app/(home)/admin/` en vez de `(admin)/admin/`: reusa el layout `(home)` con Fraunces y Figtree.
   Costo si es incorrecto: mover una carpeta.
2. **Motivo del rechazo:** el `review_note` del spec vive en `private.project_submissions`, que es del flujo anónimo retirado. Los proyectos nuevos no tienen esa fila. Se crea `private.project_reviews (project_id pk, note, decided_by, decided_at)` y se agrega `public.my_rejection_notes()`, para que el equipo lea su motivo en "Mis proyectos" y en editar.
3. **Llave del correo:** `claim_email` recibe un `uuid` como `ref`, así que la llave es el `id` de la fila en `admin_actions`, no `rechazo/<proyecto>/<reviewed_at>`. Un segundo rechazo es otra fila, entonces es otro correo.
4. **Deshacer = una decisión `undo`:**
   - Proyecto: `published | rejected → pending`.
   - Propuesta: `aceptada | descartada → nueva`.
   - Reporte: `resolved → abierto`. Si la resolución había ocultado el comentario, lo vuelve a mostrar.
   - Deshacer una publicación no recupera el correo "ya está publicado" que ya salió.
5. **Imports con `.ts`:** se agrega `"allowImportingTsExtensions": true` a `tsconfig.json`. Se puede porque ya tiene `noEmit`.
6. **¿Soy admin?:** `private` no se expone por la API, así que se agrega `public.am_i_admin()`.
7. **Una sola migración con todas las RPCs, también las del PR 2**, como pide el spec: Eswin corre una sola vez. El PR 2 solo agrega código de la app.

## Review Focus

1. **Dos admins deciden el mismo proyecto a la vez:** el segundo recibe "Alguien ya decidió esto" y la cola se recarga. La prueba está en las Tasks 1 y 5.
2. **Una persona con sesión que no es admin abre `/admin` o llama la acción directo:** recibe 404 o forbidden y nada cambia. La prueba está en las Tasks 1 y 7.
3. **Rechazo sin cupo de correo, o sin miembros con cuenta:** la decisión queda guardada y la interfaz dice "Rechazado". No hay error. La prueba está en la Task 5.
4. **Deshacer una publicación:** el proyecto vuelve a `pending` y deja de verse en público (`revalidateTag(PROJECTS_TAG)`). La prueba está en las Tasks 1 y 7.
5. **Motivo con HTML o saltos de línea:** se escapa en el correo y se ve como texto en "Mis proyectos". La prueba está en la Task 6.

---

## PR 1: base y proyectos (rama `feat/admin-1`)

### Task 1: Migración, parte A (tablas y RPCs de inicio y proyectos)

**Files:**
- Create: `supabase/migrations/20261229120000_admin.sql`
- Create: `supabase/tests/admin_test.sql`

**Interfaces:**
- Produces, todas en `public`:
  - `am_i_admin() → boolean`
  - `admin_overview() → jsonb {projects_pending, talks_new, reports_open, emails_today, email_cap:80, last_decision_at}`
  - `admin_projects_queue() → jsonb[]`, del más viejo al más nuevo. Cada elemento: `{id, slug, title, one_liner, problem, stage, repo_url, demo_url, video_url, press_url, submitted_at, needs:[{title}], team:[{name, handle}], first_project:boolean}`.
  - `admin_review_project(p_slug text, p_decision text, p_note text) → jsonb {action_id, status}`
  - `rejection_notification(p_action uuid) → jsonb {project:{slug,title}, note, recipients:[{email,name}]}`, solo `service_role`.
  - `my_rejection_notes() → jsonb {slug: note}`
- Tablas:
  - `private.admin_actions (id uuid pk, admin_user_id uuid, action text, target_type text, target_id uuid, note text, created_at)`
  - `private.project_reviews`
  - `public.projects.reviewed_at timestamptz`
  - `private.reports.resolved_at, resolution, resolved_by`

- [ ] **Step 1: Escribir `supabase/tests/admin_test.sql`** con el mismo armazón que `red_entrega_2_test.sql` (`expect_error`, `as_user`). Dueña Ana, admin Eva (en `private.admins`), Beto sin permisos. Asserts:
  - Beto: `admin_overview()`, `admin_projects_queue()` y `admin_review_project(...)` fallan con `FORBIDDEN`.
  - Eva: publicar `pending` → `status='published'`, `published_at` no es null y queda una fila `admin_actions` con `action='project.publish'`.
  - Eva: rechazar sin motivo o con menos de 10 caracteres → `VALIDATION`. Con motivo → `rejected`, la fila en `project_reviews` y `reviewed_at` no es null.
  - Publicar uno ya `published` → `CONFLICT`.
  - `undo` de `rejected` → `pending`; `undo` de `pending` → `CONFLICT`.
  - `rejection_notification(action_id)` trae a Ana con su correo y el motivo. Un miembro `invited` o con perfil `hidden` no aparece.
  - Ana: `my_rejection_notes()` trae `{slug: motivo}`. Beto no lo ve.
  - `anon` no puede ejecutar ninguna de las nuevas.
  - Termina con `select 'admin_test: OK';`.
- [ ] **Step 2: Correr `bash supabase/tests/run.sh`.** Esperado: `FAILED admin_test` (las funciones no existen).
- [ ] **Step 3: Escribir la parte A de la migración.**
  - Tablas con RLS `enable` y `force`; `revoke all` a `public, anon, authenticated`.
  - Columnas con `add column if not exists`. `resolution` con el check `in ('hidden','dismissed')`.
  - Acciones en `admin_actions.action`: `project.publish`, `project.reject` y `project.undo`, como constantes SQL comentadas que la Task 3 repite.
  - `admin_review_project`:
    - toma el lock con `select … for update`;
    - valida la transición con un `case`;
    - escribe `projects.status` y `reviewed_at`, y hace upsert en `project_reviews` al rechazar;
    - inserta la fila en `admin_actions` y devuelve `action_id`.
  - Al final, `insert into private.schema_log (file) values ('20261229120000_admin.sql') on conflict do nothing`.
- [ ] **Step 4: Correr `bash supabase/tests/run.sh`.** Esperado: `admin_test: OK`, todas las demás `OK` y `re-apply ok: 20261229120000_admin.sql`.
- [ ] **Step 5: Commit** `feat(admin): migración base y RPCs de proyectos`.

### Task 2: Migración, parte B (charlas, reportes, moderación, búsqueda e historial)

**Files:**
- Modify: `supabase/migrations/20261229120000_admin.sql` (se agrega antes del `schema_log`)
- Modify: `supabase/tests/admin_test.sql`

**Interfaces:**
- Produces:
  - `admin_talk_proposals(p_status text) → jsonb[]`, cada elemento `{id, title, takeaways, level, format, speaker_name, speaker_role, bio, profile_url, previous_talk_url, photo_path, preferred_dates, contact, created_at, status}`.
  - `admin_decide_talk(p_id uuid, p_decision text 'accept'|'discard'|'undo', p_note text) → jsonb {action_id, status}`. El motivo va a `talk_proposals.notes`.
  - `admin_reports(p_open boolean) → jsonb[]`, cada elemento `{id, reason, created_at, resolution, comment:{id, body, author_name, author_first_comment:boolean, status}, project:{slug,title}, reporter_name, same_target_count}`.
  - `admin_resolve_report(p_id uuid, p_resolution text 'hide'|'dismiss'|'undo') → jsonb {action_id, resolution}`. Con `hide` pone el comentario en `hidden`; con `undo` de un `hidden`, lo vuelve a `visible`.
  - `admin_search(p_query text) → jsonb {builders:[{id,handle,name,status}], projects:[{id,slug,title,status}], comments:[{id,body,project_slug,status}]}`. Exige al menos 2 caracteres, hace `ilike` y trae hasta 10 de cada tipo.
  - `admin_moderate(p_type text 'builder'|'project'|'comment', p_id uuid, p_visible boolean) → jsonb {action_id, status}`. Builder y proyecto van `published ↔ hidden`; comentario, `visible ↔ hidden`. Cualquier otro estado → `CONFLICT`.
  - `admin_history(p_limit int) → jsonb[]`, cada elemento `{id, action, target_type, target_label, note, admin_name, created_at}`. El límite va de 1 a 100.

- [ ] **Step 1: Agregar los asserts.** Para cada función:
  - FORBIDDEN para Beto;
  - la transición válida;
  - CONFLICT en la repetida;
  - la fila en `admin_actions`;
  - `admin_history` las trae en orden descendente;
  - `admin_search('a')` → `VALIDATION`.
- [ ] **Step 2: Correr `bash supabase/tests/run.sh`.** Esperado: FAIL.
- [ ] **Step 3: Implementar.** Nombres de acción: `talk.accept|discard|undo`, `report.hide|dismiss|undo` y `moderate.hide|show`.
- [ ] **Step 4: Correr `bash supabase/tests/run.sh`.** Esperado: todo `OK`, incluida la re-aplicación.
- [ ] **Step 5: Commit** `feat(admin): RPCs de charlas, reportes, moderación e historial`.

### Task 3: Dominio

**Files:**
- Create: `src/lib/admin/domain/constants.ts`, `transitions.ts`, `note.ts`, `result.ts`, `types.ts`
- Test: `src/lib/admin/domain/domain.test.ts`
- Modify: `tsconfig.json` (`allowImportingTsExtensions: true`)

**Interfaces:**
- Produces:
  - `PROJECT_DECISION = {publish:"publish", reject:"reject", undo:"undo"}`
  - `ADMIN_ERROR = {forbidden, conflict, validation, unavailable}`
  - `NOTE_LIMITS = {min:10, max:500}`
  - `type ProjectDecision`
  - `type AdminResult<T> = {ok:true; value:T} | {ok:false; error:AdminError}`
  - `nextProjectStatus(from: ProjectStatus, d: ProjectDecision): ProjectStatus | null`
  - `validateNote(text: string, required: boolean): {ok:true; note:string|null} | {ok:false; reason:"required"|"too_short"|"too_long"}`
  - `type Overview`, `type QueueProject`: los campos de la Task 1 en camelCase.

- [ ] **Step 1: Escribir las pruebas.**
  - `nextProjectStatus`: `("pending","publish") === "published"`, `("pending","reject") === "rejected"`, `("published","undo") === "pending"`, `("rejected","undo") === "pending"`, `("published","publish") === null`, `("hidden","undo") === null`.
  - `validateNote`: `("  ",true)` → `required`; `("corto",true)` → `too_short`; `("x".repeat(501),false)` → `too_long`; `("  Falta un link al repo ",true)` → `ok` con el texto recortado; `("",false)` → `ok` con `note:null`.
  - Un assert de que `PROJECT_DECISION` coincide con las tres acciones de la SQL, leyendo la migración con `readFileSync` como ya hace `rules.test.ts`.
- [ ] **Step 2: Correr `npm test`.** Esperado: falla, el módulo no existe.
- [ ] **Step 3: Implementar.** `transitions.ts` usa `PROJECT_STATUS` de `../../status.ts`.
- [ ] **Step 4: Correr `npm test` y `npx tsc --noEmit`.** Esperado: todo pasa.
- [ ] **Step 5: Commit** `feat(admin): dominio (decisiones, transiciones, motivo)`.

### Task 4: Prueba de arquitectura

**Files:**
- Test: `src/lib/admin/architecture.test.ts`

- [ ] **Step 1: Escribir la prueba.** Recorre `src/lib/admin/domain` y `src/lib/admin/application` con `readdirSync` y verifica tres reglas:
  - ningún archivo contiene `from "next`, `from "@supabase`, `from "@/lib/supabase` ni `from "@/lib/email`;
  - en `domain/`, todo import relativo apunta dentro de `domain/` o a `../../status.ts`;
  - las carpetas tienen al menos un archivo, para que la prueba no pase vacía.
- [ ] **Step 2: Correr `npm test`.** Esperado: PASS. Después, agregar temporalmente `import "next/cache"` en `transitions.ts`, ver que FALLA y quitarlo.
- [ ] **Step 3: Commit** `test(admin): la prueba de arquitectura`.

### Task 5: Casos de uso de inicio y proyectos

**Files:**
- Create: `src/lib/admin/application/ports.ts`, `get-overview.ts`, `list-project-queue.ts`, `review-project.ts`
- Test: `src/lib/admin/application/projects.test.ts`, con adaptadores en memoria en el mismo archivo

**Interfaces:**
- Consumes: la Task 3.
- Produces:
  - `OverviewPort { overview(): Promise<AdminResult<Overview>> }`
  - `ProjectReviewPort { queue(): Promise<AdminResult<QueueProject[]>>; review(slug, decision, note: string|null): Promise<AdminResult<{actionId:string; status:ProjectStatus}>> }`
  - `NotifierPort { projectRejected(actionId: string): Promise<void> }`
  - `getOverview(ports:{overview:OverviewPort})`
  - `listProjectQueue(ports:{reviews})`
  - `reviewProject(ports:{reviews; notifier}, input:{slug:string; decision:string; note:string}): Promise<AdminResult<{status:ProjectStatus}>>`

- [ ] **Step 1: Escribir las pruebas de `reviewProject`.**
  - Una decisión que no está en `PROJECT_DECISION` → `validation`, sin llamar a ningún puerto.
  - `reject` con motivo vacío → `validation`, sin llamar a `review`.
  - `reject` con motivo válido → llama a `review` con el motivo recortado y después a `notifier.projectRejected(actionId)`.
  - `publish` y `undo` → no llaman al notifier.
  - `review` devuelve `conflict` → se devuelve `conflict` y no se notifica.
  - El notifier lanza → igual devuelve `ok` (Review Focus 3).
  - Slug vacío → `validation`.
- [ ] **Step 2: Correr `npm test`.** Esperado: falla.
- [ ] **Step 3: Implementar.** `reviewProject` envuelve al notifier en `try/catch` y lo espera con `await`: así la acción no termina antes de que salga el correo.
- [ ] **Step 4: Correr `npm test`.** Esperado: pasa.
- [ ] **Step 5: Commit** `feat(admin): casos de uso de inicio y proyectos`.

### Task 6: Infraestructura y correo de rechazo

**Files:**
- Create: `src/lib/admin/infrastructure/mappers.ts`, `supabase-admin.ts`, `notifier.ts`, `src/lib/admin/container.ts`, `src/lib/admin/require-admin.ts`
- Modify:
  - `src/lib/email/templates.ts`: `projectRejectedEmail({name, title, note, editUrl})`
  - `src/lib/email/notify.ts`: `notifyProjectRejected(actionId)`, con kind `"rejection"`
- Test: `src/lib/admin/infrastructure/mappers.test.ts`, `src/lib/email/templates.test.ts`

**Interfaces:**
- Consumes: los puertos de la Task 5 y las RPCs de la Task 1.
- Produces:
  - `mapOverview(raw: unknown): Overview | null`
  - `mapQueueProject(raw: unknown): QueueProject | null`
  - `toAdminError(e: {code?:string; message?:string}): AdminError`, que usa `rpcErrorKind` vía `../../actions/rpc-error.ts`
  - `supabaseAdminPorts(supabase: SupabaseServer): {overview: OverviewPort; reviews: ProjectReviewPort}`
  - `resendNotifier: NotifierPort`
  - `adminApp(supabase)`, que devuelve `{getOverview, listProjectQueue, reviewProject}` ya armados
  - `requireAdmin(next: string): Promise<{supabase; user}>`

- [ ] **Step 1: Escribir las pruebas.**
  - Los mappers aceptan el JSON de la Task 1 y devuelven `null` si falta `slug` o `title`.
  - Un link que no es `https://` se descarta.
  - `toAdminError({message:"CONFLICT"}) === "conflict"` y `({code:"42501"}) === "forbidden"`; cualquier otro → `unavailable`.
  - `projectRejectedEmail` con `note: "<b>hola</b>\nlinea"`: el HTML trae `&lt;b&gt;`, el salto se vuelve `<br>`, el texto plano conserva el motivo y el asunto es `Tu proyecto necesita cambios`.
- [ ] **Step 2: Correr `npm test`.** Esperado: falla.
- [ ] **Step 3: Implementar.**
  - `requireAdmin` usa `requireUser(next)`, `supabase.rpc("am_i_admin")` y `notFound()` si no es `true` o si hay error.
  - `notifyProjectRejected` sigue el patrón de `notifyOffer`: lee `rejection_notification`, hace `claimEmail(admin, "rejection", actionId)` y manda uno por destinatario.
  - `editUrl = SITE_URL + projectEditPath(slug)`.
- [ ] **Step 4: Correr `npm test` y `npx tsc --noEmit`.** Esperado: pasa.
- [ ] **Step 5: Commit** `feat(admin): adaptadores de Supabase y correo de rechazo`.

### Task 7: Pantallas de inicio y proyectos, acción y "Mis proyectos"

**Files:**
- Create:
  - `src/app/(home)/admin/layout.tsx`, `page.tsx`, `proyectos/page.tsx`
  - `src/app/actions/admin.ts`
  - `src/components/admin/admin-shell.tsx`, `review-card.tsx`, `reject-sheet.tsx`, `admin.css`
  - `src/content/admin.ts`
- Modify:
  - `src/lib/perfil/load.ts` (`note` en `MyProject` desde `my_rejection_notes`)
  - `src/components/auth/my-projects-list.tsx`
  - `src/app/(home)/proyectos/[slug]/editar/page.tsx` (`StatusNote` rechazado muestra el motivo)
- Test: `src/content/admin.test.ts`, que verifica que la copy no use "·" ni deje un `{` sin cerrar

**Interfaces:**
- Consumes: `adminApp` y `requireAdmin` de la Task 6.
- Produces: `reviewProjectAction(prev: ReviewState, form: FormData): Promise<ReviewState>`, con `ReviewState = {kind:"idle"} | {kind:"done"; slug; decision; title} | {kind:"error"; message}`.

- [ ] **Step 1:** `layout.tsx` llama a `requireAdmin("/admin")`, exporta `dynamic = "force-dynamic"` y la metadata `noindex`, y envuelve en `AdminShell` con los conteos de `getOverview`. Si la lectura falla, la barra va sin conteos.
  - `AdminShell`: barra de 4 pestañas abajo, con `aria-label` "Proyectos, 2 por revisar" y el globito `aria-hidden`. Desde 960px, índice lateral. `aria-current` en la sección actual. Link "Ir a la revisión" visible al recibir el foco.
- [ ] **Step 2:** `page.tsx` (Inicio): saludo, tres tarjetas de pendientes, barra de correos de hoy contra 80 y link a Moderar. Copia el layout del artboard Main del canvas.
- [ ] **Step 3:** `proyectos/page.tsx` + `ReviewCard` (client), como el artboard Proyectos:
  - "Ver todo el texto" con `aria-expanded`.
  - Links externos con "(se abre en otra pestaña)".
  - Barra fija con la línea de efecto ligada por `aria-describedby`.
  - Al terminar, aviso `role="status"` con "Deshacer" (manda `undo`) y "Revisar el siguiente".
  - Cola vacía: "No hay nada por revisar." con la fecha de `lastDecisionAt`. Error: el mensaje y "Reintentar". Cargando: `proyectos/loading.tsx` con el esqueleto de la tarjeta.
  - `RejectSheet` es un `<dialog>` modal con el patrón de `offer-sheet.tsx`: el foco entra al campo, Escape cierra y el foco vuelve. Tiene los 3 motivos frecuentes de `content/admin.ts`, y si falta el motivo muestra el error con ícono, `aria-invalid` y `role="alert"`.
- [ ] **Step 4:** `reviewProjectAction`:
  1. vuelve a pedir la sesión con `requireAdmin` (Review Focus 2);
  2. llama a `reviewProject`;
  3. si sale bien: `revalidateTag(PROJECTS_TAG, {expire:0})`, `revalidatePath(PROJECTS_PATH)`, `revalidatePath(projectPath(slug))` y `revalidatePath("/admin", "layout")`;
  4. mapea los errores a la copy: `conflict` → "Alguien ya decidió esto. Recargamos la cola."; `forbidden` → `notFound()`; `validation` → el error del motivo; `unavailable` → "No pudimos guardar. Probá de nuevo."
- [ ] **Step 5:** "Mis proyectos" y editar: si `status === rejected` y hay motivo, se muestra "No lo publicamos porque:" y el motivo como texto (sin `dangerouslySetInnerHTML`), más el link "Editar".
- [ ] **Step 6: Correr `npm test`, `npx next typegen` y `npx tsc --noEmit`.** Esperado: todo pasa. `npx next build` también tiene que compilar; sin variables de Supabase vale que la página falle en runtime, pero no en compilación.
- [ ] **Step 7:** Probar en el navegador: `npm run dev`, abrir `/admin` sin sesión y ver la redirección a `/entrar?next=%2Fadmin`. Revisar el CSS de `/admin` a 390px y a 1280px con una cola falsa (fixture local, que no se commitea).
- [ ] **Step 8:** Docs:
  - `docs/red-operacion.md`, sección "Panel /admin": cómo dar acceso con el `insert into private.admins`, que la migración la corre Eswin y que Studio queda como respaldo.
  - ADR 0005 → Aceptado. Spec → estado "aprobado" y las rulings 2 y 4.
- [ ] **Step 9: Commit** `feat(admin): inicio, proyectos en revisión y motivo en Mis proyectos`. Push y PR a `main`.

---

## PR 2: el resto de las colas (rama `feat/admin-2`, desde `main` después del merge del PR 1)

### Task 8: Dominio y casos de uso de las colas que faltan

**Files:**
- Modify: `src/lib/admin/domain/constants.ts`, `transitions.ts`, `types.ts`
- Create: `src/lib/admin/application/decide-talk.ts`, `resolve-report.ts`, `moderate.ts`, `queries.ts` (`listTalks`, `listReports`, `search`, `history`)
- Test: `src/lib/admin/domain/domain.test.ts`, `src/lib/admin/application/queues.test.ts`

**Interfaces:**
- Produces:
  - `TALK_STATUS = {nueva, aceptada, descartada}`, `TALK_DECISION`, `REPORT_RESOLUTION = {hide, dismiss, undo}`, `MODERATION_TARGET = {builder, project, comment}`
  - `nextTalkStatus`, `nextReportState`
  - Los puertos `TalkProposalPort`, `ReportPort`, `ModerationPort` y `HistoryPort` en `ports.ts`
  - `decideTalk(ports, {id, decision, note})`, `resolveReport(ports, {id, resolution})`, `moderate(ports, {type, id, visible})` y `search(ports, query)`. Esta última devuelve `validation` si la consulta tiene menos de 2 caracteres, sin llamar al puerto.

- [ ] **Step 1: Escribir las pruebas,** con el mismo patrón de la Task 5: decisión desconocida → `validation`; el motivo de la charla es opcional pero con máximo 500; `conflict` se pasa tal cual; `search(" a ")` → `validation`.
- [ ] **Step 2: Correr `npm test`.** Esperado: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Correr `npm test`.** Esperado: PASS, incluida la prueba de arquitectura.
- [ ] **Step 5: Commit** `feat(admin): casos de uso de charlas, reportes y moderación`.

### Task 9: Adaptadores y pantallas de charlas, reportes, moderar e historial

**Files:**
- Modify: `src/lib/admin/infrastructure/mappers.ts`, `supabase-admin.ts`, `src/lib/admin/container.ts`, `src/app/actions/admin.ts`, `src/content/admin.ts`
- Create: `src/lib/admin/infrastructure/photos.ts` (`signedPhotoUrls(paths: string[]): Promise<Record<string,string>>`, con el cliente admin y `createSignedUrls` a 600 segundos), y las páginas `src/app/(home)/admin/charlas/page.tsx`, `reportes/page.tsx`, `moderar/page.tsx` e `historial/page.tsx`
- Test: `src/lib/admin/infrastructure/mappers.test.ts`

**Interfaces:**
- Produces: `decideTalkAction`, `resolveReportAction` y `moderateAction`, con la misma forma que `reviewProjectAction`.

- [ ] **Step 1: Escribir las pruebas de los mappers nuevos.** Una fecha inválida en `preferred_dates` se descarta. Un reporte sin comentario devuelve `null`.
- [ ] **Step 2: Correr `npm test`.** Esperado: FAIL.
- [ ] **Step 3: Implementar los adaptadores y las páginas,** según los artboards Charlas, Reportes y Escritorio del canvas:
  - Charlas: filtros "Nuevas", "Aceptadas" y "Descartadas" con `aria-pressed` y parámetro `?estado=`.
  - Reportes: el comentario va en `<figure>` con `<blockquote>`.
  - Moderar: `<form role="search">` por GET (`?q=`) y resultados con "Ocultar" o "Volver a mostrar".
  - Historial: una lista con fecha local de Guatemala.
  - El bucket de las fotos se lee de la migración de charlas, no se adivina.
  - Las acciones revalidan `/admin` y, en reportes y moderación, el proyecto afectado.
- [ ] **Step 4: Correr `npm test`, `npx next typegen`, `npx tsc --noEmit` y `npx next build`.** Esperado: todo pasa.
- [ ] **Step 5:** Probar en el navegador a 390px y a 1280px, como en la Task 7. Actualizar `docs/red-operacion.md`: los reportes y propuestas se resuelven desde el panel.
- [ ] **Step 6: Commit** `feat(admin): charlas, reportes, moderar e historial`. Push y PR a `main`.
