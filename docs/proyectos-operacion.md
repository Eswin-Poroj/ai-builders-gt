# Proyectos: cómo se opera

Guía para organizadores. Diseño y decisión: `docs/specs/2026-12-01-proyectos-y-builders-design.md` y `docs/adr/0001-proyectos-y-perfiles-de-builders.md`.

## Puesta en marcha (una sola vez)

1. **Aplicar la migración** `supabase/migrations/20261203120000_projects_builders.sql` en el proyecto de Supabase (SQL Editor o `supabase db push`). Crea las tablas, las políticas y el bucket `project-covers`.
2. **Probarla** (opcional, en local, nunca en producción): `bash supabase/tests/run.sh`.
3. **Variable de entorno en Vercel** (Production y Preview): `PROJECTS_SECRET`, un texto aleatorio de 32 caracteres o más (`openssl rand -hex 32`). Sin ella los webhooks responden 401.
4. **Database Webhook en Supabase** (Database → Webhooks → Create):
   - Tablas: `projects`, `builders` y `project_builders` (un webhook por tabla con la misma configuración).
   - Eventos: Insert, Update, Delete.
   - Tipo: HTTP Request, `POST` a `https://aibuildersgt.com/api/revalidate`.
   - Header: `x-projects-secret: <el mismo valor de PROJECTS_SECRET>`.
   Sin webhook, lo publicado igual aparece, pero puede tardar hasta una hora.
5. **Aplicar `supabase/migrations/20261212120000_red_retire_anon_submit.sql`**, solo DESPUÉS de que el deploy del PR de proyectos propios esté en producción. Retira `submit_project` y `projects.categories`; el código anterior los usa y con la migración antes el sitio devuelve 500. El orden inverso es seguro.

## Cuentas, perfiles y proyectos

El formulario sin cuenta ya no existe: cada persona entra, arma su perfil y sube sus proyectos (con foto y portada) desde el sitio. La configuración de cuentas y correos, la revisión de proyectos, ocultar, entregar perfiles y unir duplicados están en `docs/red-operacion.md`.

Envíos viejos del formulario anónimo: el contacto que dejaron está en `private.project_submissions` y **nunca** se publica.

Para destacar un proyecto, `featured = true` en `projects`. Para completar un perfil sin cuenta, editá la fila en `builders`; `links` es un objeto con claves `github`, `linkedin`, `website`, `x`, `instagram` y valores `https://`.

## Lanzar la pestaña

Con al menos 6 proyectos publicados con permiso de sus autores, en `src/content/projects.ts` cambiar `projectsLaunch.navVisible` a `true`. Eso agrega la pestaña **Proyectos** al nav, quita el `noindex` y suma las páginas al sitemap.
