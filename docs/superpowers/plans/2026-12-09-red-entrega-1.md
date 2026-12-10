# Red de builders, entrega 1: cuentas, perfiles y proyectos propios — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que cualquier persona cree su cuenta y su perfil con foto, suba y edite sus proyectos, y que la constelación, los perfiles y `/proyectos` lean de Supabase, sin datos de personas en el código.

**Architecture:** Supabase Auth (Google, GitHub, enlace al correo) con sesión en cookies vía `@supabase/ssr`. Toda escritura pasa por funciones `security definer` en Postgres que validan contra `auth.uid()`; las tablas no dan `insert/update` al cliente. Las lecturas públicas siguen con el cliente sin cookies + `unstable_cache` (tag `projects`), así la home y `/proyectos` siguen siendo ISR; el botón de cuenta del menú es un componente cliente que lee la sesión en el navegador. Correos por la API HTTP de Resend con `fetch` (sin dependencia nueva).

**Tech Stack:** Next.js 16.3.2 App Router, React 19.2, `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.116, Postgres 16 (Supabase), Resend (HTTP API y SMTP), CSS plano con los tokens `.hm` de `src/components/home/home.css`.

**Spec:** `docs/superpowers/specs/2026-12-09-red-de-builders-design.md` (§7 datos, §8 cuentas, §9 moderación, §10 correos, §11 "Entrega 1", §12 qué sale del código). Prototipo: canvas, página "Red de builders" (artboards `RedEntrar`, `RedBienvenida`, `RedNuevo`, `RedPerfil`).

## Global Constraints

- **Antes de empezar:** el PR #21 (proyectos y builders al grupo `(home)`) debe estar fusionado. Rama nueva desde `main`: `feat/red-entrega-1`.
- Leer `node_modules/next/dist/docs/` antes de usar una API de Next (AGENTS.md). En particular: el archivo de "middleware" en Next 16 (proxy), `cookies()` asíncrono, `revalidateTag` siempre con segundo argumento.
- No se pueden instalar paquetes en este entorno: nada de dependencias nuevas. Resend se llama con `fetch` a `https://api.resend.com/emails`.
- La migración la aplica Eswin en el SQL Editor. **Nunca** tocar los proyectos de Supabase de Carla.
- Copy en español de Guatemala, con voseo. Diseño: el de `(home)` (Fraunces + Figtree, `#0f0a1e`, menta `#5eead4`) siguiendo los artboards del prototipo.
- Temas (una sola lista, en este orden): `robots`, `agentes`, `producto`, `infraestructura`, `educacion`, `startups`, `lenguas-mayas`, `agro`, `salud`, `pymes`. Personas: 0–3. Proyectos: 1–3.
- Mapeo de categorías viejas: `lenguas-mayas`→`lenguas-mayas`, `rural-agricola`→`agro`, `pymes`→`pymes`, `salud-educacion`→`salud`+`educacion`, `otro`→ ninguno.
- Límites de perfil: nombre 2–80, handle `^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$` y no reservado, headline ≤ 80, location ≤ 60, bio ≤ 280, libros ≤ 5 de ≤ 80 caracteres, foto obligatoria.
- Handles reservados: `entrar`, `salir`, `perfil`, `bienvenida`, `nuevo`, `editar`, `admin`, `api`, `auth`, `builders`, `proyectos`.
- Límites de búsquedas ("¿Qué buscás?"): título 3–80, detalle ≤ 200, máximo 5 abiertas por proyecto.
- Límites de proyecto: los de hoy (`LIMITS` en `src/lib/projects/validate.ts`) y máximo 3 proyectos nuevos por persona por día. Equipo: máximo 6 personas aceptadas más invitadas.
- Publicación: un proyecto nuevo queda `published` si su autor ya tiene al menos un proyecto `published`; si no, `pending`.
- Fotos: el cliente achica a 800 px de lado mayor, JPEG calidad 0.86; buckets con límite de 2 MB y tipos `image/jpeg`, `image/png`, `image/webp`. Ruta: `<auth.uid()>/<uuid>.jpg`.
- Constelación: hasta 24 estrellas en escritorio y 14 en celular (menos de 720 px), y el link "Ver a todos los builders" a `/builders`.
- `/proyectos` y `/builders` siguen con `noindex` y fuera del menú mientras `projectsLaunch.navVisible` sea `false`.
- Variables nuevas: `RESEND_API_KEY`, `EMAIL_FROM` (`AI Builders GT <avisos@aibuildersgt.com>`), `ORGANIZER_EMAILS` (lista separada por comas), `NEXT_PUBLIC_SITE_URL` si no existe ya (ver `src/lib/site.ts`).
- Solo Eswin fusiona PRs.

## Decisiones de implementación (desvíos del diseño, a revisar en el PR)

1. **`pinned_rank smallint` en vez de `pinned boolean`.** Los 8 de hoy necesitan ocupar los mismos lugares de la constelación; el rango (1–8) dice cuál. `null` = no fijo.
2. **Fotos de los perfiles cargados al inicio se quedan en el repo.** `avatar_path` que empieza con `/` es un archivo de `public/` (por ejemplo `/home/builders/yeffri-salazar.jpg`); cualquier otro valor es una ruta del bucket `builder-avatars`. Evita un paso manual de subida. Cuando la persona reclama su perfil y sube otra foto, se reemplaza.
3. **El handle temporal** de una cuenta sin perfil terminado es `u-` + 8 caracteres hex; se elige el definitivo en `/bienvenida` y después solo un organizador lo cambia.
4. **Invitaciones en `/perfil`** (no hay `/inicio` en esta entrega): sección "Invitaciones" arriba; el correo enlaza a `/perfil#invitaciones`.
5. **Tres PRs**, cada uno fusionable solo: **A** (tareas 1–6: base de datos, carga inicial, lectura desde la base y home sin datos en código; el sitio se ve igual), **B** (tareas 7–9: cuentas, bienvenida y perfil), **C** (tareas 10–13: proyectos propios, páginas públicas, correos y documentación).
6. **El límite diario de correos** (`private.email_log`, corte en 80) queda para la entrega 2: en esta entrega el volumen es bajo (publicación, invitación, revisión).

## Review Focus

- **Sesión vencida o ausente** en una página o acción que la pide: redirige a `/entrar?next=<ruta>` y, al volver, la persona queda donde estaba; una acción devuelve un error legible, nunca un 500.
- **Alguien edita un proyecto ajeno o un perfil ajeno** con una petición armada a mano (RPC directo con su sesión): la función lo rechaza. Lo cubren las pruebas SQL.
- **Handle tomado, reservado, con mayúsculas o tildes** en `/bienvenida`: se normaliza ("Sofía Ajú" → `sofia-aju`), y si está tomado se dice cuál está libre (`sofia-aju-2`).
- **Foto inválida** (HEIC que el navegador no decodifica, archivo de 12 MB, PDF renombrado): el cliente muestra "No pudimos leer esa foto, probá con otra JPG o PNG", el bucket rechaza > 2 MB o tipo no permitido, y sin foto no se puede terminar el perfil.
- **Base vacía, inalcanzable o sin la migración** (preview, build local): la home construye y muestra la constelación vacía con el link a `/builders`, sin romper el build; con más de 24 perfiles, los que no caben siguen en `/builders`.

---

### Task 1: Lista de temas

**Files:**
- Create: `src/lib/topics.ts`
- Test: `src/lib/topics.test.ts`

**Interfaces:**
- Produces: `TOPICS` (readonly tuple, orden de Global Constraints); `type Topic`; `TOPIC_LABEL: Record<Topic, string>` (`educacion`→"Educación", `lenguas-mayas`→"Lenguas mayas", `infraestructura`→"Infraestructura"…); `isTopic(v: unknown): v is Topic`; `parseTopics(values: unknown, min: number, max: number): Topic[] | null` (quita duplicados, `null` si alguno no es tema o la cuenta está fuera de rango); `categoriesToTopics(categories: string[]): Topic[]` (mapeo de Global Constraints, sin duplicados, máximo 3).
- El archivo no importa nada (lo corre `npm test` con `--experimental-strip-types`).

- [ ] **Step 1: Escribir las pruebas**

```ts
test("parseTopics valida, quita duplicados y respeta el rango", () => {
  assert.deepEqual(parseTopics(["agentes", "agentes", "robots"], 1, 3), ["agentes", "robots"])
  assert.equal(parseTopics(["hardware"], 0, 3), null)
  assert.equal(parseTopics([], 1, 3), null)
  assert.equal(parseTopics(["robots", "agentes", "producto", "pymes"], 1, 3), null)
})
test("categoriesToTopics mapea las categorías viejas", () => {
  assert.deepEqual(categoriesToTopics(["salud-educacion", "rural-agricola"]), ["salud", "educacion", "agro"])
  assert.deepEqual(categoriesToTopics(["otro"]), [])
})
test("TOPIC_LABEL tiene etiqueta para cada tema", () => {
  for (const t of TOPICS) assert.ok(TOPIC_LABEL[t].length > 0)
})
```

- [ ] **Step 2:** `npm test` → falla (módulo no existe).
- [ ] **Step 3:** Implementar `src/lib/topics.ts`.
- [ ] **Step 4:** `npm test` → pasan todas (las 36 de antes más estas).
- [ ] **Step 5:** Commit `Temas: una sola lista para personas y proyectos`.

### Task 2: Migración de esquema (tablas, columnas, lecturas)

**Files:**
- Create: `supabase/migrations/20261210120000_red_entrega_1.sql`
- Create: `supabase/tests/_stub.sql` (copia de `/home/claude/pgtest/stub.sql` más lo de abajo) y `supabase/tests/run.sh`
- Test: `supabase/tests/red_entrega_1_schema_test.sql`

**Interfaces:**
- Consumes: tablas de `20261203120000_projects_builders.sql`.
- Produces:
  - `public.builders` + `topics text[] not null default '{}'` (0–3, valores de la lista), `books text[] not null default '{}'` (≤ 5), `pinned_rank smallint` (1–24, único cuando no es null), `last_active_at timestamptz not null default now()`, `speaker_key text unique` (formato de handle). `grant select` por columnas: las de hoy más `topics, books, pinned_rank, last_active_at, speaker_key`.
  - `public.projects`: `topics text[]` (llenado desde `categories` con el mapeo; 1–3 cuando `status = 'published'`, 0–3 en `pending`), después se borran `categories` y su constraint. `created_by uuid references public.builders(id) on delete set null` (llenado con el builder de `position = 0`).
  - `public.project_builders.status text not null default 'accepted' check (status in ('invited','accepted'))`. Política de lectura pública: además de lo de hoy, `status = 'accepted'`.
  - `public.project_needs (id uuid pk, project_id uuid fk cascade, title text, detail text, status text check in ('open','resolved') default 'open', position smallint default 0, created_at timestamptz)`; lectura pública si el proyecto está publicado.
  - `public.builder_milestones (id uuid pk, builder_id uuid fk cascade, happened_on date not null, label text 3–120, url text https nullable, source text check in ('event','project'))`; lectura pública si el builder está publicado.
  - `public.talk_recordings (date_key text pk check formato YYYY-MM-DD, youtube_url text check youtube https)`; lectura pública.
  - `private.builder_contacts (builder_id uuid pk fk cascade, email text not null, whatsapp text, linkedin_url text, share_email bool default true, share_whatsapp bool default false, share_linkedin bool default false, notify_offers bool default true, notify_comments bool default true, notify_invites bool default true, check (share_email or share_whatsapp or share_linkedin))`.
  - `private.builder_claims (builder_id uuid fk cascade, email text, primary key (builder_id, email))`; índice en `lower(email)`.
  - `private.admins (user_id uuid pk)`; `private.is_admin() returns boolean` (stable, `auth.uid()` en la tabla).
  - `private.current_builder_id() returns uuid` (stable, security definer, `search_path = ''`): builder con `auth_user_id = auth.uid()`.
  - Lecturas para la persona con sesión: puede leer su propia fila de `builders` aunque esté `pending`; los miembros de un proyecto leen ese proyecto, sus `project_builders` y `project_needs` aunque esté `pending`.
  - Bucket `builder-avatars` (público). Políticas en `storage.objects` para `authenticated`: `insert/update/delete` solo si `bucket_id in ('builder-avatars','project-covers')` y `(storage.foldername(name))[1] = auth.uid()::text`.
  - `public.submit_project` se borra (`drop function`); `private.submit_project` y las tablas `private.project_submission*` se quedan como historial.
  - Datos del formulario anónimo: los `builders` sin `auth_user_id` que dejó se quedan con su `status` actual; se insertan en `private.builder_claims` con el `contact` de su envío cuando ese contacto es un correo.
- Stub de pruebas: schema `auth` con `auth.users (id uuid pk, email text)` y `auth.uid()` que devuelve `nullif(current_setting('request.jwt.claim.sub', true), '')::uuid`; `storage.objects (id uuid, bucket_id text, name text, owner uuid)` con RLS y `storage.foldername(name text) returns text[]` (`string_to_array(name, '/')` sin el último elemento).

- [ ] **Step 1: Escribir la prueba** (en una transacción que se revierte, como `projects_builders_test.sql`). Aserciones: como `anon`, un builder `pending` no se ve y uno `published` sí, con `topics`; `anon` no puede `insert` en `builders`, `projects`, `project_needs`, `builder_milestones`; `anon` y `authenticated` no leen nada de `private.*`; un `project_builders` con `status = 'invited'` no se ve en público; con `request.jwt.claim.sub` de la persona dueña, su builder `pending` sí se ve; un proyecto que antes tenía `categories = {salud-educacion}` queda con `topics = {salud,educacion}`; `topics = {'hardware'}` en `builders` viola la constraint; `pinned_rank` repetido viola la unicidad; un `insert` en `storage.objects` con nombre `<otro uid>/x.jpg` falla y con `<mi uid>/x.jpg` pasa.
- [ ] **Step 2:** `bash supabase/tests/run.sh` (aplica stub + todas las migraciones en una base nueva del Postgres local en `/tmp/pg:54329` y corre los `*_test.sql`) → falla.
- [ ] **Step 3:** Escribir la migración con el estilo del repo (idempotente: `if not exists`, `drop policy if exists`, `force row level security`, funciones con `search_path = ''`).
- [ ] **Step 4:** `bash supabase/tests/run.sh` → `red_entrega_1_schema_test: OK`, y la prueba vieja `projects_builders_test` sigue en OK salvo lo que dependía de `submit_project` y `categories`, que se ajusta en este mismo paso.
- [ ] **Step 5:** Aplicar la migración dos veces seguidas sobre la misma base: la segunda no falla.
- [ ] **Step 6:** Commit.

### Task 3: Funciones de escritura

**Files:**
- Modify: `supabase/migrations/20261210120000_red_entrega_1.sql`
- Test: `supabase/tests/red_entrega_1_writes_test.sql`

**Interfaces:**
- Consumes: Task 2.
- Produces (todas `security definer`, `search_path = ''`, `grant execute ... to authenticated`, `revoke ... from anon, public`; errores con `raise exception` y `errcode`: `VALIDATION` 22023, `FORBIDDEN` 42501, `RATE_LIMIT` P0001, `CONFLICT` 23505):
  - `public.link_or_create_profile() returns jsonb` → `{"handle": text, "status": "pending"|"published"}`. Si la cuenta ya tiene builder, lo devuelve. Si no y su correo (`auth.users.email`, sin distinguir mayúsculas) está en `private.builder_claims` de un builder sin `auth_user_id`, lo liga. Si no, crea un builder `pending` con handle temporal y nombre tomado de la parte antes de `@`. En los dos últimos casos crea `private.builder_contacts` con ese correo si no existe.
  - `public.complete_onboarding(p jsonb) returns jsonb` → `{"handle": text}`. Campos: `display_name`, `handle`, `headline`, `location`, `topics`, `avatar_path` (obligatorio), `contacts {whatsapp, linkedin_url, share_email, share_whatsapp, share_linkedin}`. Solo si el builder está `pending`; cambia el handle (tomado → `CONFLICT`), publica.
  - `public.update_my_profile(p jsonb) returns void`: `display_name, headline, location, bio, topics, books, links, avatar_path`. Nunca `handle`, `status`, `pinned_rank`, `speaker_key`. Actualiza `last_active_at`.
  - `public.get_my_settings() returns jsonb` y `public.update_my_settings(p jsonb) returns void`: contactos y avisos de `private.builder_contacts` de la persona.
  - `public.create_project(p jsonb) returns jsonb` → `{"slug": text, "status": text}`. Campos de hoy (`title, one_liner, problem, stage, topics, models, stack, repo_url, demo_url, video_url, press_url, cover_path`) más `needs` (lista de `{title, detail}`). Reglas: perfil `published` obligatorio; slug con sufijo `-2`, `-3` como hoy; `created_by` y `project_builders(accepted, position 0)` = la persona; estado según "Publicación" de Global Constraints; más de 3 en 24 h → `RATE_LIMIT`.
  - `public.update_project(p_slug text, p jsonb) returns void`: miembros `accepted`; no cambia `status`, `featured` ni `slug`.
  - `public.set_project_needs(p_slug text, p_needs jsonb) returns void`: reemplaza la lista (`id` opcional para conservar; `status` `open|resolved`); más de 5 `open` → `VALIDATION`.
  - `public.invite_to_project(p_slug text, p_handle text) returns uuid` (builder invitado): miembros `accepted`; el invitado debe estar `published`; equipo lleno → `VALIDATION`; ya está → `CONFLICT`.
  - `public.respond_to_invite(p_slug text, p_accept boolean) returns void`: la persona invitada; `false` borra la fila.
  - `public.my_invites() returns jsonb` (lista de `{slug, title, invited_by}`).
  - `public.delete_my_profile() returns void`: borra builder, contactos, claims y sus `project_builders`; los proyectos que quedan sin miembros pasan a `hidden`.
  - Trigger `private.project_published_side_effects` en `projects` (`status` pasa a `published`): inserta un `builder_milestones` (`source = 'project'`, label `Publicó <título>`) para cada miembro `accepted` y actualiza su `last_active_at`.

- [ ] **Step 1: Escribir la prueba** con dos usuarios de prueba en `auth.users` y `set local request.jwt.claim.sub`. Casos: claim por correo con mayúsculas distintas liga el perfil existente; sin claim crea `pending` con handle `u-…`; `complete_onboarding` sin `avatar_path` → `VALIDATION`; handle `entrar` → `VALIDATION`; handle tomado → `CONFLICT`; segundo `complete_onboarding` sobre un perfil ya publicado → `FORBIDDEN`; `update_my_profile` con `{"status":"hidden","pinned_rank":1}` no cambia esas columnas; primer `create_project` → `pending`, y después de publicarlo a mano el segundo → `published`; cuarto proyecto en el día → `RATE_LIMIT`; usuario B llama `update_project` sobre un proyecto de A → `FORBIDDEN`; 6 búsquedas abiertas → `VALIDATION`; invitar a alguien `pending` → `VALIDATION`; el invitado acepta y aparece en la lectura pública; publicar un proyecto crea el hito; `delete_my_profile` deja el proyecto de un solo miembro en `hidden`; `anon` no puede ejecutar ninguna de estas funciones.
- [ ] **Step 2:** `bash supabase/tests/run.sh` → falla.
- [ ] **Step 3:** Implementar las funciones reusando `private.slugify`, `private.clean_text`, `private.clean_url`, `private.clean_list` de la migración anterior.
- [ ] **Step 4:** `bash supabase/tests/run.sh` → los tres archivos de prueba en OK.
- [ ] **Step 5:** Commit.

### Task 4: Carga inicial de perfiles y grabaciones

**Files:**
- Create: `supabase/migrations/20261210120100_red_seed.sql`
- Test: `supabase/tests/red_seed_test.sql`

**Interfaces:**
- Produces: 13 filas `published` en `builders`, sin `auth_user_id`: los 8 de `BUILDERS` (`pinned_rank` 1–8 en el orden de hoy) y los 5 de `SPEAKER_PROFILES`. Valores copiados de `src/content/home.ts` tal como están hoy: nombre, `headline` = `role`, `topics` = `tags` mapeados a la lista (`educación`→`educacion`, `hardware`→`robots`; los que no estén en la lista se descartan), `books`, `links` (`linkedin`, `github`, `website` según la URL), `avatar_path` = `/home/builders/<archivo>.jpg` (los 13 archivos de `public/home/builders/`), `speaker_key` = `speakerSlug(nombre)` para quien dio charla. `builder_milestones` `source = 'event'` con cada entrada de `trail` que no sea una charla (las charlas salen de Luma). `talk_recordings` con las 5 de `TALK_RECORDINGS`. Todo `on conflict do nothing`.

- [ ] **Step 1:** Prueba: después de la carga hay 13 builders `published`, 8 con `pinned_rank`, ninguno con un tema fuera de la lista, 5 grabaciones; aplicar la carga dos veces no duplica nada.
- [ ] **Step 2:** Correr → falla. **Step 3:** Escribir la carga. **Step 4:** Correr → OK.
- [ ] **Step 5:** Commit.

### Task 5: Capa de datos de builders y constelación

**Files:**
- Create: `src/lib/builders/types.ts`, `src/lib/builders/avatar.ts`, `src/lib/builders/constellation.ts`, `src/lib/builders/data.ts`
- Test: `src/lib/builders/constellation.test.ts`, `src/lib/builders/avatar.test.ts`

**Interfaces:**
- Consumes: `Topic` (Task 1), tablas de Task 2, `PastSpeaker` y `pastSpeakers` de `src/lib/charlas/feed.ts`, `longDateLabel`.
- Produces:
  - `types.ts`: `type BuilderCard = { handle: string; name: string; headline: string | null; topics: Topic[]; avatarUrl: string | null }`; mueve el tipo `Builder` de `src/content/home.ts` tal cual (lo usa `BuildersMap`) y agrega `handle: string` y `project: { title; line; href } | null`. `type BuilderRow` con las columnas públicas de `builders`.
  - `avatar.ts` (sin imports): `avatarUrl(path: string | null, supabaseUrl: string): string | null` → `null` si no hay; tal cual si empieza con `/`; si no, `<supabaseUrl>/storage/v1/object/public/builder-avatars/<path codificado>`.
  - `constellation.ts` (sin imports): `SKY_SLOTS` de 24 posiciones `{x, y, size}`: las 8 primeras son las de `BUILDERS` hoy (en orden de `pinned_rank`), las 10 de `SKY_SLOTS` de hoy y 6 nuevas que no se encimen; `rankForSky(rows: {id; pinnedRank: number | null; lastActiveAt: string}[]): string[]` (ids: primero los fijos por rango, después por `lastActiveAt` descendente, máximo 24); `MOBILE_LIMIT = 14`.
  - `data.ts`: `getConstellation(now: Date, talks: Talk[]): Promise<{ builders: Builder[]; total: number }>` (envuelta en `unstable_cache` con tag `PROJECTS_TAG`; arma `trail` = hitos + charlas pasadas por `speaker_key` + proyectos publicados, ordenado por fecha; `project` = su proyecto publicado más reciente; ante cualquier error devuelve `{ builders: [], total: 0 }`); `listPublicBuilders(): Promise<BuilderCard[]>` para `/builders`; `getSpeakerPhotoMap(): Promise<Record<string, string>>` (`speaker_key` → URL de foto); `getTalkRecordings(): Promise<Record<string, string>>`.

- [ ] **Step 1: Pruebas**

```ts
test("rankForSky pone los fijos por rango y después los más activos", () => {
  const ids = rankForSky([
    { id: "a", pinnedRank: null, lastActiveAt: "2026-12-01T00:00:00Z" },
    { id: "b", pinnedRank: 2, lastActiveAt: "2026-01-01T00:00:00Z" },
    { id: "c", pinnedRank: 1, lastActiveAt: "2026-01-01T00:00:00Z" },
    { id: "d", pinnedRank: null, lastActiveAt: "2026-12-05T00:00:00Z" },
  ])
  assert.deepEqual(ids, ["c", "b", "d", "a"])
})
test("rankForSky corta en 24", () => { /* 30 filas → 24 ids */ })
test("SKY_SLOTS: 24 lugares dentro del área y sin encimarse", () => {
  // x e y entre 4 y 96; para cada par, la distancia en % es mayor que (size1 + size2) / 2 / 12
})
test("avatarUrl", () => {
  assert.equal(avatarUrl("/home/builders/a.jpg", "https://x.supabase.co"), "/home/builders/a.jpg")
  assert.equal(avatarUrl("u1/f 1.jpg", "https://x.supabase.co"), "https://x.supabase.co/storage/v1/object/public/builder-avatars/u1/f%201.jpg")
  assert.equal(avatarUrl(null, "https://x.supabase.co"), null)
})
```

- [ ] **Step 2:** `npm test` → falla. **Step 3:** Implementar. **Step 4:** `npm test` → pasa.
- [ ] **Step 5:** Commit.

### Task 6: Home sin datos de personas en el código (cierra el PR A)

**Files:**
- Modify: `src/app/(home)/page.tsx`, `src/components/home/builders-map.tsx`, `src/components/home/charlas-strip.tsx`, `src/components/home/home.css`, `src/lib/charlas/speaker-photos.ts`, `src/content/home.ts`
- Create: `src/app/(home)/builders/page.tsx`

**Interfaces:**
- Consumes: `getConstellation`, `getSpeakerPhotoMap`, `getTalkRecordings`, `listPublicBuilders` (Task 5).
- Produces: `BuildersMap({ builders, total }: { builders: Builder[]; total: number })`: cada estrella con `data-rank` (índice); en menos de 720 px se ocultan las de rango ≥ `MOBILE_LIMIT`; debajo, link "Ver a todos los builders" a `/builders` con `total`. La ficha enlaza al perfil (`/builders/<handle>`) y su proyecto a la página del proyecto. `CharlasStrip` recibe `recordings: Record<string, string>` y deja de importar `TALK_RECORDINGS`. `getSpeakerPhotos()` = fotos del bucket `speaker-photos` + `getSpeakerPhotoMap()` (gana la base). `/builders`: lista de perfiles publicados (foto, nombre, headline, temas), con el diseño de `(home)`, `noindex` mientras `navVisible` sea `false`.
- Se borran de `src/content/home.ts`: `Builder`, `XELA`, `BUILDERS`, `SPEAKER_PHOTOS`, `SPEAKER_PROFILES`, `TALK_RECORDINGS`, `SKY_SLOTS`, `buildersWithSpeakers`. `TOPICS` de la home pasa a usar `TOPICS`/`TOPIC_LABEL` de `src/lib/topics.ts`.

- [ ] **Step 1:** Cambiar los componentes y la página.
- [ ] **Step 2:** `npm test` pasa; `rg "BUILDERS|SPEAKER_PHOTOS|SPEAKER_PROFILES|TALK_RECORDINGS|buildersWithSpeakers" src` no encuentra nada.
- [ ] **Step 3:** Push y abrir el **PR A**. En la vista previa de Vercel (con la migración y la carga aplicadas por Eswin): la constelación muestra a las mismas 13 personas en los mismos lugares para los 8 fijos, con fotos, recorridos y libros; cada charla pasada sigue llevando a su grabación; `/builders` lista a las 13. Captura de escritorio y de celular en el PR.
- [ ] **Step 4:** Commit de cualquier ajuste.

### Task 7: Sesión, entrar y salir

**Files:**
- Create: el archivo de sesión de Next 16 en `src/` (nombre y forma según los docs: refresca la sesión de Supabase en cada request a rutas que no sean estáticas), `src/app/(home)/entrar/page.tsx`, `src/components/auth/sign-in-panel.tsx`, `src/app/auth/callback/route.ts`, `src/app/salir/route.ts`, `src/components/home/account-button.tsx`, `src/lib/auth/next-path.ts`
- Test: `src/lib/auth/next-path.test.ts`
- Modify: `src/components/home/home-sections.tsx` (`HomeNav`)

**Interfaces:**
- Produces:
  - `safeNextPath(raw: string | null): string` (sin imports): solo rutas internas que empiezan con `/` y no con `//`; si no, `/proyectos`.
  - `/entrar?next=…` (artboard `RedEntrar`): "Seguir con Google", "Seguir con GitHub" (`signInWithOAuth` con `redirectTo = <site>/auth/callback?next=…`), y correo → `signInWithOtp({ email, options: { emailRedirectTo } })` con el estado "Revisá tu correo".
  - `GET /auth/callback?code&next`: `exchangeCodeForSession`, después `rpc('link_or_create_profile')`; si `status = 'pending'` → `/bienvenida?next=…`, si no → `next`. Error → `/entrar?error=1` con mensaje.
  - `GET /salir`: `signOut` y vuelve a `/`.
  - `AccountButton` (cliente): sin sesión muestra "Entrar" (link a `/entrar?next=<ruta actual>`); con sesión, la foto o iniciales que lleva a `/perfil`. Lee la sesión con el cliente del navegador, así las páginas ISR no se vuelven dinámicas.
  - `requireUser(next: string)` en `src/lib/auth/session.ts`: en el servidor devuelve `{ supabase, user }` o redirige a `/entrar?next=…`.

- [ ] **Step 1: Pruebas** de `safeNextPath`: `"/proyectos/hermes"` → igual; `"//evil.com"`, `"https://evil.com"`, `null`, `"javascript:x"` → `/proyectos`.
- [ ] **Step 2:** `npm test` falla. **Step 3:** Implementar todo lo de arriba. **Step 4:** `npm test` pasa.
- [ ] **Step 5:** Commit.

### Task 8: Bienvenida (crear perfil)

**Files:**
- Create: `src/app/(home)/bienvenida/page.tsx`, `src/components/auth/onboarding-form.tsx`, `src/lib/builders/validate.ts`, `src/lib/images/resize.ts`, `src/app/actions/profile.ts`
- Test: `src/lib/builders/validate.test.ts`
- Modify: `src/components/charlas/propose-talk-form.tsx` (usa `resizeImage` del módulo nuevo)

**Interfaces:**
- Consumes: `requireUser`, `parseTopics`, `rpc('complete_onboarding')`.
- Produces:
  - `validate.ts` (sin imports salvo tipos): `toHandle(name: string): string` ("Sofía Ajú" → `sofia-aju`); `RESERVED_HANDLES`; `validateProfile(input, { requireHandle, requirePhoto }): { ok: true; value: ProfileInput } | { ok: false; errors: Partial<Record<keyof ProfileInput, string>> }` con los límites de Global Constraints y mensajes en español (`"Elegí otro usuario: ese está reservado."`).
  - `resizeImage(file: File, maxSide = 800, quality = 0.86): Promise<Blob>` (cliente; lanza `ImageReadError` si el navegador no puede decodificarla).
  - Formulario (artboard `RedBienvenida`): foto (sube a `builder-avatars/<uid>/<uuid>.jpg` con el cliente del navegador), nombre, usuario con vista de `aibuildersgt.com/builders/<usuario>`, línea, departamento, temas (máx. 3), contacto a compartir. A la par, la vista previa "Así aparecés en la constelación".
  - Acción `completeOnboarding(prev, formData): Promise<{ error?: string; fieldErrors?: … }>`: valida, llama la RPC, ante `CONFLICT` sugiere `<handle>-2`, al terminar `revalidateTag(PROJECTS_TAG, …)` y redirige a `next`.
  - `/bienvenida` con un perfil ya publicado redirige a `/perfil`.

- [ ] **Step 1: Pruebas** de `toHandle` (tildes, eñe, espacios dobles, símbolos, nombre de 1 letra → se completa a 3 caracteres válidos) y `validateProfile` (sin foto, handle reservado, 4 temas, headline de 81 caracteres → error con el mensaje esperado; caso válido → `ok`).
- [ ] **Step 2:** `npm test` falla. **Step 3:** Implementar. **Step 4:** `npm test` pasa.
- [ ] **Step 5:** Commit.

### Task 9: Mi perfil (cierra el PR B)

**Files:**
- Create: `src/app/(home)/perfil/page.tsx`, `src/components/auth/profile-form.tsx`, `src/components/auth/invites-list.tsx`
- Modify: `src/app/actions/profile.ts`

**Interfaces:**
- Consumes: `requireUser`, `validateProfile`, `resizeImage`, RPCs `update_my_profile`, `get_my_settings`, `update_my_settings`, `my_invites`, `respond_to_invite`, `delete_my_profile`.
- Produces: acciones `updateProfile`, `updateSettings`, `respondInvite(slug, accept)`, `deleteAccount()` (RPC y después `createAdminClient().auth.admin.deleteUser(user.id)`, `signOut`, redirige a `/` con aviso). Página `/perfil`: "Invitaciones" (si hay), datos del perfil (el usuario se muestra pero no se edita), libros, links, contacto y avisos, "Borrar mi cuenta" con confirmación escrita ("escribí BORRAR").

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** `npm test` pasa.
- [ ] **Step 3:** Push y abrir el **PR B**. En la vista previa, con Google configurado por Eswin (Task 13): entrar con una cuenta nueva → `/bienvenida` → sin foto no deja terminar → con foto termina y aparece en `/builders`; editar la línea en `/perfil` se ve en `/builders/<handle>`; borrar la cuenta la saca de `/builders`. Capturas en el PR.
- [ ] **Step 4:** Commit de ajustes.

### Task 10: Subir y editar proyectos

**Files:**
- Create: `src/app/(home)/proyectos/nuevo/page.tsx`, `src/app/(home)/proyectos/[slug]/editar/page.tsx`, `src/components/projects/project-form.tsx`, `src/app/actions/my-projects.ts`
- Modify: `src/lib/projects/validate.ts`, `src/lib/projects/validate.test.ts`, `src/lib/projects/types.ts`, `src/lib/projects/constants.ts`, `src/app/(home)/proyectos/enviar/page.tsx` (redirige a `/entrar?next=/proyectos/nuevo`)
- Delete: `src/components/projects/submit-project-form.tsx`, `src/components/projects/enviar.css`, `src/app/actions/projects.ts`

**Interfaces:**
- Consumes: `parseTopics`, `resizeImage`, `requireUser`, RPCs `create_project`, `update_project`, `set_project_needs`, `invite_to_project`.
- Produces:
  - `validate.ts`: `parseProject(formData): { ok: true; value: ProjectInput } | { ok: false; errors }` con `topics` (1–3) en vez de `categories`; `parseNeeds(values: {title; detail}[]): { ok; value } | { ok: false; error }`. Se borran `parseSubmission`, `ProjectDraft`, `PROJECT_STEPS`, `projectStepError`, `draftToFormData`, `isEmailOrWhatsApp` y `CATEGORIES`/`ProjectCategory`. `CATEGORY_LABEL` se borra de `constants.ts`; `PROJECTS_SUBMIT_PATH = "/proyectos/nuevo"`.
  - Formulario (artboard `RedNuevo`): nombre, línea, problema, etapa, temas, modelos, stack, links, portada opcional, "¿Qué buscás?" (agregar/quitar, máx. 5), equipo (invitar por usuario), vista previa de la tarjeta. Al publicar: "quedó en revisión" o va directo a la página del proyecto si se publicó.
  - Acciones: `createProject`, `updateProject(slug, …)`, `saveNeeds(slug, needs)`, `inviteMember(slug, handle)`. Cada una: `requireUser`, valida, llama la RPC, traduce `VALIDATION`/`FORBIDDEN`/`RATE_LIMIT`/`CONFLICT` a mensajes ("Ya subiste 3 proyectos hoy. Probá mañana."), `revalidateTag(PROJECTS_TAG, …)`. Correos: Task 12.
  - `/proyectos/[slug]/editar`: solo miembros `accepted` (si no, 404).

- [ ] **Step 1: Pruebas** en `validate.test.ts`: `parseProject` con `topics` vacíos o con `hardware` → error; caso válido → `ok`; `parseNeeds` con 6 → error; título de 2 caracteres → error. Borrar las pruebas de lo que se elimina.
- [ ] **Step 2:** `npm test` falla. **Step 3:** Implementar. **Step 4:** `npm test` pasa.
- [ ] **Step 5:** Commit.

### Task 11: Páginas públicas con temas, búsquedas y recorrido

**Files:**
- Modify: `src/lib/projects/data.ts`, `src/components/projects/projects-gallery.tsx`, `src/components/projects/project-card.tsx`, `src/app/(home)/proyectos/[slug]/page.tsx`, `src/app/(home)/builders/[handle]/page.tsx`, `src/components/projects/proyectos.css`

**Interfaces:**
- Consumes: `TOPIC_LABEL`, `avatarUrl`, `getTalks`, `pastSpeakers`.
- Produces: `ProjectSummary.topics: Topic[]` y `needs: { title: string }[]` (abiertas); `ProjectDetail.needs: { title; detail }[]`. Galería filtrada por temas y por "Buscan ayuda". Tarjeta con "Busca: …". Página del proyecto: sección "<Nombre> busca" (sin botones de interacción en esta entrega) y "Editar" visible para miembros (lo resuelve un componente cliente que consulta la sesión, sin volver dinámica la página). Perfil: foto real (`avatarUrl`), temas, libros y "Su paso por la comunidad" = hitos + charlas por `speaker_key` + proyectos publicados.

- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** `npm test` pasa.
- [ ] **Step 3:** Commit.

### Task 12: Correos

**Files:**
- Create: `src/lib/email/templates.ts`, `src/lib/email/send.ts`, `src/app/api/hooks/projects/route.ts`
- Test: `src/lib/email/templates.test.ts`
- Modify: `src/app/actions/my-projects.ts`

**Interfaces:**
- Produces:
  - `templates.ts` (sin imports): `projectPublishedEmail({ name, title, url })`, `inviteEmail({ inviterName, title, url })`, `reviewPendingEmail({ title, authorName, studioHint })` → cada una `{ subject: string; html: string; text: string }`. Escapan HTML de todo dato de usuario, dicen por qué llega el correo y enlazan a `/perfil` para apagar avisos (salvo el de organizadores).
  - `send.ts` (servidor): `sendEmail({ to, subject, html, text }): Promise<{ ok: boolean }>` con `fetch` a la API de Resend (`Authorization: Bearer RESEND_API_KEY`, `from: EMAIL_FROM`). Sin `RESEND_API_KEY` no manda y devuelve `{ ok: false }` sin lanzar (previews y local).
  - `POST /api/hooks/projects` (Database Webhook de `projects` en `UPDATE`, mismo header `x-projects-secret` que `/api/revalidate`): si `old_record.status = 'pending'` y `record.status = 'published'`, manda `projectPublishedEmail` a los miembros con correo; responde 200 siempre que el secreto sea válido.
  - En las acciones: `create_project` con `pending` → `reviewPendingEmail` a `ORGANIZER_EMAILS`; `invite_to_project` → `inviteEmail` al invitado si `notify_invites` (el correo se lee con el cliente admin, nunca se devuelve al navegador).

- [ ] **Step 1: Pruebas**: un título con `<script>` sale escapado en `html` y tal cual en `text`; cada plantilla trae la URL completa y la línea de por qué llega.
- [ ] **Step 2:** `npm test` falla. **Step 3:** Implementar. **Step 4:** `npm test` pasa.
- [ ] **Step 5:** Commit.

### Task 13: Operación y configuración (cierra el PR C)

**Files:**
- Create: `docs/red-operacion.md`
- Modify: `docs/charlas-operacion.md`, `docs/proyectos-operacion.md`, `src/content/projects.ts` (textos de `/proyectos` que mencionaban el formulario anónimo)

**Interfaces:**
- Produces: guía en español, paso a paso, para Eswin:
  1. Aplicar `20261210120000_red_entrega_1.sql` y `20261210120100_red_seed.sql` en el SQL Editor (en ese orden).
  2. Resend: crear cuenta, verificar `aibuildersgt.com` (registros DNS), crear la API key; en Vercel: `RESEND_API_KEY`, `EMAIL_FROM`, `ORGANIZER_EMAILS`.
  3. Supabase Auth: SMTP propio con Resend (`smtp.resend.com`, puerto 465, usuario `resend`, contraseña = API key), límite de correos de Auth a 30 por hora; proveedores Google y GitHub (crear las apps OAuth y pegar ID y secreto); Site URL `https://aibuildersgt.com` y Redirect URLs (`https://aibuildersgt.com/auth/callback` y el patrón de previews de Vercel); plantilla del enlace en español.
  4. Webhook nuevo: `projects` en `UPDATE` → `https://aibuildersgt.com/api/hooks/projects` con el header `x-projects-secret`.
  5. Agregarse como admin: `insert into private.admins (user_id) values ('<tu id de auth.users>')`.
  6. Operación diaria: aprobar un primer proyecto (cambiar `status`), ocultar (`hidden`), cargar `builder_claims` (correo de cada persona de la constelación para que reclame su perfil), cargar hitos de eventos, unir perfiles duplicados, crear el perfil de un speaker aceptado (con `speaker_key`).
- `charlas-operacion.md`: el paso de la foto del speaker pasa a "crear su perfil" (spec §7.1). `proyectos-operacion.md`: remite a la guía nueva para todo lo de cuentas.

- [ ] **Step 1:** Escribir y actualizar los documentos.
- [ ] **Step 2:** `npm test` pasa; `bash supabase/tests/run.sh` en OK.
- [ ] **Step 3:** Push y abrir el **PR C**. Prueba de punta a punta en la vista previa (criterio de "Terminado" de la entrega 1 en el spec): persona nueva entra con Google, sube foto, crea perfil, sube un proyecto que queda en revisión, a los organizadores les llega el correo, Eswin lo publica en Studio, a la persona le llega "tu proyecto se publicó" y aparece en la constelación y en `/builders`; un speaker con `builder_claims` cargado entra con su correo y recibe su perfil ya armado. Capturas y resultado en el PR.
- [ ] **Step 4:** Commit de ajustes.
