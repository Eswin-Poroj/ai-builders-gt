# Proyectos: cómo se opera

Guía para organizadores. Diseño y decisión: `docs/specs/2026-12-01-proyectos-y-builders-design.md` y `docs/adr/0001-proyectos-y-perfiles-de-builders.md`.

## Puesta en marcha (una sola vez)

1. **Aplicar la migración** `supabase/migrations/20261203120000_projects_builders.sql` en el proyecto de Supabase (SQL Editor o `supabase db push`). Crea las tablas, las políticas, la función `submit_project` y el bucket `project-covers`.
   Orden de despliegue de `20261212120000_red_retire_anon_submit.sql` (retira `submit_project` y `projects.categories`): aplicarla DESPUÉS de que el deploy del PR de proyectos propios esté en producción; el código anterior lee `categories` y llama `submit_project`, y con la migración antes el sitio devuelve 500. El orden inverso es seguro.
2. **Probarla** (opcional, en local o en un branch, nunca en producción): `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/projects_builders_test.sql`. Corre en una transacción que se revierte y termina con `projects_builders_test: OK`.
3. **Variable de entorno en Vercel** (Production y Preview): `PROJECTS_SECRET`, un texto aleatorio de 32 caracteres o más (`openssl rand -hex 32`). Sin ella el formulario responde con error y el webhook con 401.
4. **Database Webhook en Supabase** (Database → Webhooks → Create):
   - Tablas: `projects`, `builders` y `project_builders` (un webhook por tabla, o uno por tabla con la misma configuración).
   - Eventos: Insert, Update, Delete.
   - Tipo: HTTP Request, `POST` a `https://aibuildersgt.com/api/revalidate`.
   - Header: `x-projects-secret: <el mismo valor de PROJECTS_SECRET>`.
   Sin webhook, lo publicado igual aparece, pero puede tardar hasta una hora.

## Revisar la cola (cada martes, antes de Builders en Vivo)

1. Supabase Studio → Table Editor → `projects`, filtrar `status = pending`.
2. Para cada envío revisar:
   - Que los links existan y no sean maliciosos.
   - Que el texto no tenga datos personales (teléfonos, correos, direcciones).
   - El contacto y los consentimientos están en `private.project_submissions` (mismo `project_id`). Ese contacto **nunca** se publica.
3. **Publicar:** cambiar `status` a `published`. Sus builders en `pending` se publican solos. `published_at` se llena solo. Opcional: `featured = true` para que salga primero.
4. **Rechazar:** `status = rejected` y una nota en `private.project_submissions.review_note`. No se muestra en ningún lado.
5. **Ocultar algo ya publicado:** `status = hidden` (en `projects` o en `builders`). Un builder oculto desaparece de los proyectos donde aparecía.
6. Avisar a la persona por el contacto que dejó.

## Portadas y avatares

El formulario no sube imágenes. Si alguien manda una portada (por WhatsApp o correo):

1. Storage → bucket `project-covers` → subir la imagen (JPG, PNG o WebP, hasta 2 MB) en `covers/<slug>.jpg`.
2. En `projects`, poner `cover_path = covers/<slug>.jpg`.

Avatares igual, en `avatars/<handle>.jpg` y `builders.avatar_path`. Sin portada se usa la portada tipográfica con el nombre del proyecto.

## Builders repetidos

Cada envío crea builders nuevos en `pending` (así nadie puede colgarse de un perfil ajeno desde el formulario). Si alguien que ya tiene perfil manda otro proyecto, va a aparecer como `nombre-2`:

1. En `project_builders`, cambiar el `builder_id` del vínculo nuevo al del perfil existente.
2. Borrar el builder duplicado (o dejarlo en `hidden`).

Para completar un perfil (ubicación, bio, más links), editar la fila en `builders`. `links` es un objeto con claves `github`, `linkedin`, `website`, `x`, `instagram` y valores `https://`.

## Lanzar la pestaña

Con al menos 6 proyectos publicados con permiso de sus autores, en `src/content/projects.ts` cambiar `projectsLaunch.navVisible` a `true`. Eso agrega la pestaña **Proyectos** al nav, quita el `noindex` y suma las páginas al sitemap.
