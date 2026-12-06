# ADR-0001: Proyectos y perfiles de builders en aibuildersgt.com

**Status:** Propuesto
**Fecha:** 2026-12-01
**Deciders:** Eswin Poroj (organizador), con visto bueno del comité de AI Builders GT

## Contexto

En el grupo de WhatsApp preguntaron si hay un lugar donde ver lo que la comunidad ha construido y con qué modelos (1/12/26). No existe: el sitio es una sola página de comunidad, charlas y archivo de eventos. Lo que se comparte en el chat (p. ej. Hermes, el humanoide de Yeffri Salazar) queda enterrado en días.

Fuerzas en juego:

- **Equipo:** 1–2 organizadores con trabajo full-time. Cualquier cosa que requiera moderación diaria va a morir.
- **Stack existente:** Next.js 16 App Router en Vercel, Supabase ya conectado (`@supabase/ssr`, clientes server/admin, migraciones con schema `private`, RLS forzado, RPC `security definer`, rate-limit por IP hash en el gate de jurados).
- **Auditoría previa** (`docs/audit-ux-ui-arquitectura.md` §8–10) ya ubicó `/proyectos` y perfiles en su "Fase 3", con Supabase Auth (magic link) y tabla `profiles` 1-1 con `auth.users`. Advierte: no reusar el gate de jurados para miembros, y no exponer PII de `hackathon_teams.contact`.
- **PRODUCT.md** hoy dice "sin formularios propios" y "no hay app, auth ni CMS". Esta decisión cambia eso parcialmente; hay que actualizarlo en el mismo PR.
- **Riesgo de arranque en frío:** una galería con 2 proyectos se ve abandonada.

## Decisión

Construir `/proyectos`, `/proyectos/[slug]`, `/builders/[handle]` y `/proyectos/enviar` como **vitrina curada en Supabase, sin cuentas de miembros todavía**:

1. Cualquiera manda un proyecto por un formulario propio (server action → RPC con rate-limit). Entra como `pending`.
2. Un organizador lo publica cambiando `status` a `published` desde el **Table Editor de Supabase**. Un Database Webhook llama a `/api/revalidate` y la página se regenera. Cero UI de admin en v1.
3. Las páginas públicas son estáticas (ISR + revalidación on-demand) y solo leen filas `published` vía RLS.
4. El esquema deja lista la Fase 3: `builders.auth_user_id` nullable y único, para que un builder "reclame" su perfil con magic link más adelante sin migrar datos.

## Opciones consideradas

### Opción A: Git como CMS (filas en `src/content/projects.ts`)

| Dimensión | Evaluación |
|---|---|
| Complejidad | Baja |
| Costo | $0 |
| Escalabilidad | Mala: cada proyecto es un PR y un deploy |
| Familiaridad | Alta (así viven `events.ts` y `event.ts`) |

**Pros:** cero backend nuevo; tipado; preview en PR; consistente con cómo se publican eventos.
**Cons:** el envío tendría que ser un formulario externo (Tally/Google Forms) y alguien copia a mano a TS; publicar requiere a un dev; no hay camino natural hacia perfiles editables.

### Opción B: Supabase + formulario propio + moderación en Studio (elegida)

| Dimensión | Evaluación |
|---|---|
| Complejidad | Media-baja |
| Costo | Dentro del plan actual de Supabase/Vercel |
| Escalabilidad | Buena hasta cientos de proyectos sin cambios |
| Familiaridad | Alta: repite los patrones de `hackathon_teams` y jurados |

**Pros:** publicar es cambiar un campo, no un deploy; el formulario vive en la marca; datos estructurados (modelos, stack, categoría) que permiten filtrar; el esquema ya sirve para la Fase 3.
**Cons:** formulario público = superficie de spam (mitigado con rate-limit, honeypot y moderación previa); moderar en Studio exige acceso al proyecto de Supabase; hay que mantener la migración y las políticas.

### Opción C: Supabase Auth desde el día 1 (Fase 3 de la auditoría)

| Dimensión | Evaluación |
|---|---|
| Complejidad | Alta |
| Costo | Igual en infra; mucho mayor en tiempo |
| Escalabilidad | La mejor a largo plazo |
| Familiaridad | Media: no hay auth de miembros todavía |

**Pros:** cada builder edita lo suyo; base para red social.
**Cons:** login, sesiones en Proxy, recuperación de cuenta, perfiles vacíos de gente que se registra y no sube nada, soporte. Todo antes de saber si la comunidad manda proyectos.

## Análisis de trade-offs

La pregunta que no sabemos responder todavía es **si la gente va a mandar proyectos**. A responde eso más barato pero deja a un dev como cuello de botella para publicar. C invierte semanas antes de tener la respuesta. B cuesta poco más que A, saca al dev del camino de publicación y no tira nada cuando llegue C: `auth_user_id` se llena después.

La moderación en Studio es deliberadamente fea: si un día molesta, es la señal de que hay volumen suficiente para construir `/admin` (o pasar a C).

## Consecuencias

- **Más fácil:** publicar proyectos sin deploy; filtrar por modelo/categoría/etapa; enlazar perfiles desde charlas, ganadores del hackathon y speakers.
- **Más difícil:** hay que cuidar el formulario público (spam, links maliciosos, datos de terceros sin consentimiento).
- **Cambia el producto:** PRODUCT.md pasa de "sin formularios propios" a "un formulario: enviar proyecto". En `/proyectos` la banda ámbar es «Mandá tu proyecto»; WhatsApp queda en el footer. Se agrega la pestaña **Proyectos** al nav (4 pestañas).
- **Revisar después:** pasar a C cuando se cumpla alguna de estas señales: más de ~10 envíos al mes, builders pidiendo editar su perfil, o visitas externas sostenidas a `/builders/*`.

## Action items

1. [ ] Migración `supabase/migrations/2026120X_projects_builders.sql` (tablas, RLS, RPC `submit_project`, tabla privada de intentos).
2. [ ] Bucket de Storage `project-covers` (público solo lectura para objetos publicados; subida vía URL firmada desde server action).
3. [ ] Rutas: `/proyectos`, `/proyectos/[slug]`, `/builders/[handle]`, `/proyectos/enviar`, `/api/revalidate` (secreto en header).
4. [ ] Database Webhook en Supabase → `/api/revalidate` al cambiar `status`.
5. [ ] Sembrar ≥6 proyectos reales **con permiso escrito** de sus autores antes de abrir la pestaña (Hermes primero).
6. [ ] Actualizar PRODUCT.md, DESIGN.md (componentes nuevos) y sitemap.
7. [ ] Mensaje en el grupo de WhatsApp lanzando el formulario.
