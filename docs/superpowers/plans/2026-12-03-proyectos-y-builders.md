# Proyectos y builders — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publicar `/proyectos`, `/proyectos/[slug]`, `/builders/[handle]` y `/proyectos/enviar`, con envío por formulario y publicación desde Supabase Studio.

**Architecture:** Tablas `projects`, `builders`, `project_builders` con RLS de solo lectura para filas `published`; envío vía server action → RPC `submit_project` (solo `service_role`) con rate-limit por IP-hash. Páginas ISR que leen con un cliente Supabase sin cookies envuelto en `unstable_cache` con tag `projects`; un webhook de Supabase llama a `/api/revalidate`, que expira el tag.

**Tech Stack:** Next.js 16.3.2 App Router (sin Cache Components), React 19, `@supabase/supabase-js` 2.116, Postgres (Supabase), CSS plano con los tokens de `src/styles/tokens.css`.

**Spec:** `docs/specs/2026-12-01-proyectos-y-builders-design.md` y `docs/adr/0001-proyectos-y-perfiles-de-builders.md`.

## Global Constraints

- Leer `node_modules/next/dist/docs/` (o los docs de la etiqueta `v16.3.2`) antes de usar una API de Next (AGENTS.md).
- `revalidateTag` siempre con segundo argumento; el webhook usa `{ expire: 0 }`.
- Copy en español de Guatemala con voseo; banda ámbar con texto ink; teal nunca como texto chico (DESIGN.md).
- Contacto del envío solo en schema `private`; nunca se lee desde una página pública.
- URLs públicas solo `https://`; video solo YouTube; links externos con `rel="nofollow ugc noopener"`.
- Límites: título 2–80, una línea ≤ 120, problema 20–800, equipo 1–5, nombre 2–80, rol ≤ 40, headline ≤ 80, modelos y stack ≤ 8 items de ≤ 30 caracteres, contacto 5–120.
- Categorías: `lenguas-mayas`, `rural-agricola`, `pymes`, `salud-educacion`, `otro`. Etapas: `idea`, `prototipo`, `en-uso`, `negocio`.
- Rate-limit: 3 envíos por IP-hash por hora.
- Slugs reservados: `enviar`.
- Nueva variable: `PROJECTS_SECRET` (≥ 32 caracteres) para firmar IP-hash y autenticar el webhook.

## Decisiones de implementación (desvíos del diseño, a revisar en el PR)

1. **Sin subida de portada en el formulario (v1).** Server Actions limitan el body a 1 MB por defecto y el flujo de URL firmada duplica superficie. La migración crea el bucket `project-covers`; el organizador sube la imagen en Studio y llena `cover_path`. Sin portada se usa la portada tipográfica.
2. **Cada persona del equipo crea un builder `pending` nuevo.** No se vincula por handle desde el formulario (evita que alguien se cuelgue de un perfil ajeno). El organizador fusiona duplicados en Studio.
3. **Modelos y stack se guardan como se escribieron** (recortados) y se filtran sin distinguir mayúsculas.
4. **Lanzamiento con bandera** `projectsLaunch.navVisible` en `src/content/projects.ts` (false): la pestaña y el sitemap aparecen al pasarla a true, cuando haya ≥ 6 publicados. Mientras tanto las páginas existen con `noindex`.
5. Preguntas abiertas resueltas con las propuestas del diseño: sin restricción geográfica; proyectos de trabajo permitidos con permiso; la tarjeta abre con la línea del proyecto y cierra con el equipo.

## Review Focus

- **Migración no aplicada en el entorno (preview o build).** Las páginas deben construir y responder vacío, no romper el build.
- **Envío doble o reintento** (doble clic, refrescar): el botón se deshabilita mientras está pendiente y el rate-limit corta el abuso.
- **Texto con HTML o URLs `javascript:`** en cualquier campo: se guarda como texto, se renderiza escapado por React, y las URLs no `https://` se rechazan.
- **Proyecto publicado con un builder aún `pending`:** la página del proyecto no muestra a ese builder ni enlaza a un perfil que da 404.
- **Slug o handle repetido** (dos "Hermes"): el segundo recibe sufijo `-2`, `-3`.

---

### Task 1: Migración y prueba de RLS

**Files:**
- Create: `supabase/migrations/20261203120000_projects_builders.sql`
- Test: `supabase/tests/projects_builders_test.sql`

**Interfaces:**
- Produces: tablas `public.builders`, `public.projects`, `public.project_builders`, `private.project_submissions`, `private.project_submission_attempts`; función `public.submit_project(p_ip_hash text, p_project jsonb, p_team jsonb, p_contact text) returns jsonb` → `{ "slug": text }`; errores `RATE_LIMIT` (P0001) y `VALIDATION` (22023). Bucket `project-covers` público de lectura.

- [ ] **Step 1:** Escribir la prueba: como `anon`, `select` de `projects` devuelve solo `published`; `insert` falla; `submit_project` no es ejecutable por `anon`; como `service_role`, 3 envíos con el mismo `p_ip_hash` pasan y el 4.º lanza `RATE_LIMIT`; dos títulos "Hermes" producen `hermes` y `hermes-2`; título "Enviar" produce `enviar-2`; `p_project.repo_url = 'javascript:alert(1)'` lanza `VALIDATION`; `project_builders` de un proyecto publicado con builder pending no es visible para `anon`.
- [ ] **Step 2:** Correrla en un Postgres 16 local con roles stub (`anon`, `authenticated`, `service_role`, schema `storage`) y ver que falla.
- [ ] **Step 3:** Escribir la migración siguiendo el estilo de `20260919120000_hackathon_teams.sql` (schema `private`, `force row level security`, `security definer` con `search_path = ''`).
- [ ] **Step 4:** Correr la prueba; todas las aserciones pasan.
- [ ] **Step 5:** Commit.

### Task 2: Validación pura del formulario

**Files:**
- Create: `src/lib/projects/validate.ts` (sin imports, para poder probarlo con Node)
- Test: `src/lib/projects/validate.test.ts`
- Modify: `package.json` (script `test`), `tsconfig.json` (excluir `**/*.test.ts`)

**Interfaces:**
- Produces: `parseSubmission(formData: FormData): { ok: true; data: SubmissionPayload } | { ok: false; message: string; field?: string }`; `SubmissionPayload = { project: ProjectInput; team: TeamMemberInput[]; contact: string }`; `splitList(value: string): string[]`; `isHttpsUrl(value: string): boolean`; `isYouTubeUrl(value: string): boolean`; `classifyLink(url: string): "github" | "linkedin" | "website"`; constantes `CATEGORIES`, `STAGES`.

- [ ] **Step 1:** Pruebas con `node:test`: honeypot `website` lleno → `ok:false`; falta título → mensaje y `field: "title"`; ningún link → `field: "links"`; `repo_url` `http://` → error; video `https://vimeo.com/1` → error; `splitList(" Claude, ,GPT-4o ,claude")` → `["Claude","GPT-4o"]`; 6 personas → error; consentimientos sin marcar → error; caso feliz devuelve `team[0].links.linkedin` cuando el link es de linkedin.com.
- [ ] **Step 2:** `npm test` falla.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` pasa.
- [ ] **Step 5:** Commit.

### Task 3: Lectura pública y revalidación

**Files:**
- Create: `src/lib/supabase/public.ts`, `src/lib/projects/types.ts`, `src/lib/projects/data.ts`, `src/app/api/revalidate/route.ts`

**Interfaces:**
- Produces: `listPublishedProjects(): Promise<ProjectSummary[]>`, `getPublishedProject(slug: string): Promise<ProjectDetail | null>`, `getPublishedBuilder(handle: string): Promise<BuilderProfile | null>`, `listPublishedBuilderHandles(): Promise<string[]>`, `PROJECTS_TAG = "projects"`, `coverUrl(path: string | null): string | null`.
- `POST /api/revalidate` con header `x-projects-secret` igual a `PROJECTS_SECRET` → `revalidateTag(PROJECTS_TAG, { expire: 0 })`, 200; si no, 401.

- [ ] **Step 1:** Implementar con `unstable_cache(fn, keys, { tags: [PROJECTS_TAG], revalidate: 3600 })`. Ante error de Supabase: durante `next build` (`process.env.NEXT_PHASE === "phase-production-build"`) devolver vacío y loguear; en runtime, lanzar (ISR mantiene la versión anterior).
- [ ] **Step 2:** Verificar en el build de Vercel que las rutas compilan con la migración sin aplicar.
- [ ] **Step 3:** Commit.

### Task 4: Envío

**Files:**
- Create: `src/app/actions/projects.ts`, `src/lib/projects/ip-hash.ts`, `src/components/projects/submit-project-form.tsx`, `src/app/(public)/proyectos/enviar/page.tsx`

**Interfaces:**
- Consumes: `parseSubmission` (Task 2), `submit_project` (Task 1), `createAdminClient`.
- Produces: `submitProject(prev: SubmitProjectState, formData: FormData): Promise<SubmitProjectState>`; `SubmitProjectState = { status: "idle" } | { status: "error"; message: string; field?: string } | { status: "success" }`.

- [ ] **Step 1:** Server action: parsear → hash de IP con HMAC-SHA256 y `PROJECTS_SECRET` → RPC; `RATE_LIMIT` → "Ya mandaste varios proyectos en la última hora. Probá más tarde."; otro error → "No se pudo mandar el proyecto. Probá de nuevo o escribinos en el grupo."
- [ ] **Step 2:** Formulario cliente con `useActionState`; fieldset deshabilitado mientras `pending`; foco al mensaje de error; equipo de 1 a 5 personas; estado de éxito con el copy del diseño §8.
- [ ] **Step 3:** Commit.

### Task 5: Galería, detalle y perfil

**Files:**
- Create: `src/content/projects.ts`, `src/components/projects/{project-card.tsx,project-cover.tsx,projects-gallery.tsx,projects.css}`, `src/app/(public)/proyectos/page.tsx`, `src/app/(public)/proyectos/[slug]/page.tsx`, `src/app/(public)/builders/[handle]/page.tsx`

**Interfaces:**
- Consumes: Task 3.
- Produces: `ProjectCard({ project }: { project: ProjectSummary })`, `ProjectsGallery({ projects }: { projects: ProjectSummary[] })` (cliente; filtros por categoría y modelo sincronizados a `?categoria=` y `?modelo=` con `history.replaceState`).

- [ ] **Step 1:** Páginas con `export const revalidate = 3600`, `generateStaticParams` desde Task 3, `notFound()` si no existe, metadata con `robots` noindex mientras `projectsLaunch.navVisible` sea false.
- [ ] **Step 2:** Estilos según el mockup aprobado y DESIGN.md.
- [ ] **Step 3:** Commit.

### Task 6: Nav, sitemap y documentación

**Files:**
- Modify: `src/components/site-nav.tsx`, `src/app/sitemap.ts`, `PRODUCT.md`, `DESIGN.md`, `.env.example`
- Create: `docs/proyectos-operacion.md` (aplicar migración, webhook, publicar, rechazar, portada, fusionar builders)

- [ ] **Step 1:** Pestaña Proyectos y entradas de sitemap condicionadas a `projectsLaunch.navVisible`.
- [ ] **Step 2:** Actualizar docs.
- [ ] **Step 3:** Push; build de Vercel en verde; abrir PR.
