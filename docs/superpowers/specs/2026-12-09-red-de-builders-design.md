# Diseño: Red de builders (cuentas, perfiles, interacción)

**Fecha:** 2026-12-09 · **Estado:** propuesta, pendiente de aprobación de Eswin
**Reemplaza en parte a:** [ADR-0001](../../adr/0001-proyectos-y-perfiles-de-builders.md) (que dejó las cuentas para después) y [diseño de proyectos y builders](../../specs/2026-12-01-proyectos-y-builders-design.md)
**Prototipo navegable:** canvas "AI Builders GT — 3 direcciones para la home", página **Red de builders** (https://claude.ai/code/artifact/17d03a70-7f77-48c0-af32-a7c37bb74de6#play-RedProyectos)

## 1. Intención

Que la gente de AI Builders GT **se conecte entre sí** en el sitio: que alguien encuentre quién le prueba su proyecto, quién le echa la mano o con quién construir. No es para que el sitio se vea lleno ni para presumir perfiles.

Dos cosas empujan esto ahora:

- Para que la constelación de la home incluya a cualquier builder (no solo speakers), cada persona necesita foto y datos propios, y hoy los cargamos a mano.
- Los datos de personas viven en el código (`src/content/home.ts`: `BUILDERS`, `SPEAKER_PHOTOS`, `SPEAKER_PROFILES`, `TALK_RECORDINGS`). Eswin quiere que salgan de la base de datos.

La diferencia con LinkedIn o Instagram: la interacción gira alrededor de **construir**, no de publicar. Las reacciones dicen algo útil, cada proyecto dice qué le falta, y lo que pasa en el sitio termina en el mundo real (Builders en Vivo cada martes, los eventos).

## 2. Quién y qué hace

| Persona | Qué quiere | Qué hace |
|---|---|---|
| Visitante sin cuenta | Ver qué se construye en Guatemala | Ve proyectos, perfiles, conversaciones y la constelación. No puede interactuar. |
| Builder con cuenta | Mostrar lo suyo, encontrar ayuda, ayudar | Crea su perfil con foto, sube y edita proyectos, reacciona, comenta, ofrece su mano, sigue a otros. |
| Organizador (Eswin y comité) | Que la red esté sana sin dedicarle horas | Revisa el primer proyecto de cada persona, oculta lo que no corresponde, carga hitos de eventos. Por ahora desde Supabase Studio. |

## 3. Objetivos, no-objetivos, anti-objetivos

**Objetivos**
- Cuentas con Google, GitHub o enlace al correo. Sin contraseñas.
- Perfil propio con foto obligatoria, editable por la persona.
- Cada quien sube y edita sus proyectos, con un apartado "¿Qué buscás?".
- Reacciones útiles: **Lo probé**, **Lo usaría** y **Te echo la mano**.
- Comentarios en proyectos.
- "Te echo la mano" deja un comentario público y le manda un correo al dueño con el contacto que la persona eligió compartir.
- Seguir a builders y una página `/inicio` con lo nuevo de la gente que seguís.
- **Rumbo al martes**: lista de proyectos con más "Lo probé" y "Lo usaría" en 7 días, como candidatos a Builders en Vivo.
- Constelación, perfiles y proyectos leen de Supabase. Nada de datos de personas en el código.

**No-objetivos (por ahora)**
- Mensajes directos entre builders (la comunidad ya habla en WhatsApp; se evalúa después).
- Panel de administración propio: se modera en Supabase Studio.
- App móvil, notificaciones push, inglés.
- Pagos o planes pagados de cualquier servicio.

**Anti-objetivos** (si pasa esto, fracasó aunque funcione)
- Que alguien aparezca en el sitio sin saberlo (en un proyecto ajeno, con una foto que no subió).
- Que un correo, teléfono o LinkedIn se vea en público sin que la persona lo haya elegido.
- Que se llene de spam o comentarios feos y nadie se entere.
- Que se vuelva un feed de publicaciones vacías en vez de proyectos que avanzan.
- Que se pierdan los perfiles y fotos que ya existen hoy (constelación y speakers).

## 4. Restricciones

- **Sin presupuesto:** todo en planes gratis. Supabase (ya en uso) y **Resend** gratis: 100 correos al día y 3,000 al mes, contando también los correos de inicio de sesión.
- El correo que trae Supabase Auth permite 2 mensajes por hora y no es para producción: los correos de Auth salen por el SMTP de Resend.
- Stack actual: Next.js 16.3 (App Router, `@supabase/ssr` 0.12, `@supabase/supabase-js` 2.116), Vercel. En Next 16 hay cambios de API: leer `node_modules/next/dist/docs/` antes de escribir código (ver `AGENTS.md`).
- Proyecto de Supabase: el de AI Builders GT. **Nunca** los proyectos de Carla (carla-prod, carla-dev, mary.money): el conector de Supabase de esta sesión solo ve esos; las migraciones las corre Eswin desde el SQL Editor.
- Textos en español de Guatemala, con voseo. Diseño: el de la home en producción (versión orgánica: Fraunces + Figtree, fondo `#0f0a1e`, menta `#5eead4`, violeta, teal).
- `/proyectos` sigue con `noindex` y sin pestaña en el menú hasta el lanzamiento (unos 6 proyectos publicados).
- Solo Eswin fusiona PRs.

## 5. Enfoques considerados

| Enfoque | Qué implica | Resultado |
|---|---|---|
| **A. Supabase Auth dentro del sitio, en tres entregas** | Cuentas en el Supabase que ya existe; `builders` ya tiene `auth_user_id`. Cada entrega sale en su PR y se usa sola. | **Elegido por Eswin.** |
| B. Lo mismo, todo de una vez | Un solo lanzamiento completo. | Descartado: semanas sin nada en producción y un PR imposible de revisar. |
| C. Plataforma externa de comunidad (Circle, Discord, foros) | Cero código de cuentas. | Descartado: cuesta dinero, pierde la constelación y el diseño, y los datos no quedan en nuestra base. |
| Otro proveedor de cuentas (Clerk, Auth.js) | Un servicio más. | Descartado: Supabase ya está y cubre lo necesario. |

Correo: **Resend**, elegido por Eswin, para los correos de Auth (como SMTP) y para los avisos (por API).

## 6. Qué decidió Eswin y qué propuse yo

**Decidido por Eswin**
- Cuentas reales; cada persona maneja su perfil con foto y sus proyectos.
- Ver es libre; reaccionar, comentar, seguir y subir pide cuenta.
- Interacción: comentarios, reacciones, seguir y una página de lo nuevo de la gente que seguís. Mensajes directos, después.
- Reacciones Lo probé / Lo usaría / Te echo la mano, y el "Busco…" en cada proyecto (aprobó el prototipo).
- "Te echo la mano" se conecta por las tres vías: comentario público, correo al dueño y contacto compartido.
- La constelación muestra hasta 24 personas en escritorio y 14 en celular, con un link a la lista completa.
- Tres entregas. Resend para correos.
- Una sola lista de **temas** para proyectos y personas (§7.2).

**Propuestas mías que Eswin vio en el prototipo y aprobó en general** (las marco por si quiere cambiar alguna)
- El primer proyecto de cada persona pasa por revisión; los siguientes se publican al momento.
- Al equipo de un proyecto se le invita y aparece solo cuando acepta.
- Rumbo al martes suma los Lo probé y Lo usaría de los últimos 7 días.
- El contacto de quien ofrece su mano le llega solo al dueño, por correo.

**Decisiones mías en este documento** (el builder puede ajustarlas sin cambiar lo que se construye)
- La foto es obligatoria para completar el perfil; sin foto no hay perfil público.
- Los comentarios llegan al dueño en un resumen diario; las ofertas de mano, al momento (§10).
- Las grabaciones de charlas pasan a una tabla (§12).

## 7. Modelo de datos

Se construye sobre lo que ya existe en `supabase/migrations/20261203120000_projects_builders.sql`: `public.builders`, `public.projects`, `public.project_builders`, `private.project_submissions` y el bucket `project-covers` (hoy guarda portadas y avatares, y los sube un organizador). Lo nuevo va en migraciones nuevas, una por entrega.

### 7.1 Cuentas y perfiles (entrega 1)

`public.builders` (existe) gana:

| Columna | Tipo | Notas |
|---|---|---|
| `topics` | `text[]` | 0 a 3 temas de §7.2. |
| `books` | `text[]` | Hasta 5 libros recomendados (hoy existen en `BUILDERS`). |
| `pinned` | `boolean default false` | Los que siempre están en la constelación (los 8 de hoy). Solo lo cambia un organizador. |
| `last_active_at` | `timestamptz` | Para ordenar la constelación. Se actualiza al publicar o editar proyecto, reaccionar o comentar. |

- Estados de `builders.status`: `pending` (cuenta creada sin terminar el perfil), `published`, `hidden` (un organizador lo ocultó). Un perfil pasa a `published` al completar la bienvenida, y solo si tiene `avatar_path`.
- `auth_user_id` liga el perfil a la cuenta (ya existe, único).
- **Perfiles que ya existen** (los 8 de `BUILDERS` y los speakers) se cargan como filas `published` sin `auth_user_id`. Para reclamarlos: `private.builder_claims (builder_id, email)`, cargado por un organizador. Al entrar por primera vez, si el correo de la cuenta coincide con un `email` de esa tabla, la cuenta se liga a ese perfil en vez de crear uno nuevo. Si no coincide, se crea un perfil nuevo; un organizador puede unirlos después.

`private.builder_contacts` (nueva, nunca pública):

| Columna | Notas |
|---|---|
| `builder_id` | PK, FK a builders. |
| `email` | El de la cuenta, copiado al crearla. |
| `whatsapp`, `linkedin_url` | Opcionales. |
| `share_email`, `share_whatsapp`, `share_linkedin` | Qué se comparte cuando ofrece o recibe una mano. Al menos uno en `true`. |
| `notify_offers`, `notify_comments`, `notify_invites` | Qué avisos recibe por correo. Todos `true` por defecto. |

`public.builder_milestones` (nueva): el "paso por la comunidad" que no se escribe a mano.

| Columna | Notas |
|---|---|
| `id`, `builder_id` | |
| `happened_on` | `date` |
| `label` | Ej. "Speaker en el Building with AI Summit, en Xela". Máx. 120. |
| `url` | Opcional. |
| `source` | `event` (lo carga un organizador) o `project` (lo crea un trigger al publicar un proyecto). |

Las charlas de Builders en Vivo **no** se guardan: se calculan desde el feed de Luma como hoy (`pastSpeakers`). Para cruzarlas con la persona, `builders` gana `speaker_key text unique` (lo pone un organizador; es `speakerSlug` del nombre como aparece en Luma). No se cruza por `handle`, porque el handle lo elige la persona.

**Speakers nuevos (decisión mía, a partir de cómo funciona hoy):** quien propone charla en `/charlas/proponer` ya manda su foto y acepta aparecer. Cuando un organizador acepta la charla, crea su perfil `published` (foto en `builder-avatars`, `speaker_key`, y su correo en `builder_claims` para que pueda reclamarlo). Así sigue apareciendo solo en la franja de charlas y en la constelación, como hoy, sin haber creado cuenta. La franja de charlas toma la foto de `builders.avatar_path` vía `speaker_key`; el bucket `speaker-photos` y `getSpeakerPhotos` se retiran cuando todas las fotos estén migradas. `docs/charlas-operacion.md` se actualiza con este paso.

**Handle:** se elige en `/bienvenida` y después no se cambia desde `/perfil` (las URLs de perfil no se rompen). Un organizador puede cambiarlo en Studio si hace falta.

### 7.2 Temas

Una lista cerrada, en código (`src/lib/topics.ts`), usada por personas y proyectos:
`robots`, `agentes`, `producto`, `infraestructura`, `educacion`, `startups`, `lenguas-mayas`, `agro`, `salud`, `pymes`.

`projects.categories` se reemplaza por `projects.topics` (1 a 3). Migración de valores: `lenguas-mayas`→`lenguas-mayas`, `rural-agricola`→`agro`, `pymes`→`pymes`, `salud-educacion`→`salud` y `educacion`, `otro`→ sin tema (el dueño elige al editar).

### 7.3 Proyectos (entrega 1)

`public.projects` (existe) cambia:
- `topics` reemplaza `categories` (§7.2).
- `created_by` (`builder_id`): quién lo subió. Solo él borra el proyecto.
- Estados: `pending` (en revisión), `published`, `rejected`, `hidden`. Se publica directo si su autor ya tiene al menos un proyecto `published`; si no, queda `pending`.
- Cualquier miembro aceptado del equipo puede editarlo. Editar un proyecto publicado no lo regresa a revisión.

`public.project_builders` (existe) gana `status`: `invited` o `accepted`. El autor entra como `accepted`. Una invitación se manda por `handle`; la persona acepta o rechaza en su inicio, y se le avisa por correo. Solo los `accepted` se ven en público.

`public.project_needs` (nueva): lo que el proyecto busca.

| Columna | Notas |
|---|---|
| `id`, `project_id` | |
| `title` | 3 a 80 caracteres. |
| `detail` | Opcional, máx. 200. |
| `status` | `open` o `resolved`. |
| `position` | Orden. Máx. 5 abiertas por proyecto. |

El envío anónimo actual (`/proyectos/enviar`, `submit_project`, `private.project_submissions`) se retira en la entrega 1: la ruta redirige a `/entrar?next=/proyectos/nuevo`. Los envíos que estén `pending` se revisan como siempre; si su contacto crea cuenta con el mismo correo, el organizador los liga.

**Datos que dejó el formulario anónimo (decisión mía):** hoy `/proyectos` no tiene proyectos publicados, así que no hay perfiles públicos creados por ese formulario. La migración: los `project_builders` existentes pasan a `accepted`; `created_by` queda en el primer builder del proyecto (`position = 0`); los `builders` sin cuenta y sin foto se quedan `pending` (no públicos) y se agregan a `builder_claims` con el contacto del envío cuando sea un correo. Si al migrar resulta que sí hay proyectos publicados, se revisan uno por uno antes de fusionar, para no romper las páginas.

### 7.4 Interacción (entrega 2)

`public.project_reactions`

| Columna | Notas |
|---|---|
| `project_id`, `builder_id`, `kind` | PK compuesta. `kind`: `probe` (Lo probé) o `usaria` (Lo usaría). |
| `created_at` | Para Rumbo al martes. |

Una persona puede tener las dos reacciones en el mismo proyecto. No se reacciona a un proyecto propio.

`public.comments`

| Columna | Notas |
|---|---|
| `id`, `project_id`, `builder_id` | |
| `body` | 1 a 1,000 caracteres. |
| `kind` | `comment` u `offer` (Te echo la mano). |
| `need_id` | Opcional, solo en `offer`: a qué búsqueda responde. |
| `parent_id` | Opcional: respuesta a otro comentario (un solo nivel). |
| `status` | `visible` o `hidden` (lo oculta un organizador o el dueño del proyecto). |
| `created_at`, `edited_at` | |

"Te echo la mano" = un comentario `offer`. El conteo público es el número de personas distintas con una `offer` visible. Al crear una `offer` se manda el correo al dueño (§10) con los contactos que la persona tiene marcados para compartir.

`private.reports`: `comment_id` o `project_id`, quién reporta, motivo, fecha. Un botón **Reportar** en cada comentario y proyecto.

### 7.5 Seguir e inicio (entrega 3)

- `public.follows (follower_id, followee_id, created_at)`, ambos `builder_id`. No te seguís a vos mismo.
- `public.activity`: lo que muestra `/inicio`. Lo escriben triggers, nunca el cliente. Tipos: `project_published`, `stage_changed`, `need_added`, `offer_made`, `talk_scheduled` (este último lo carga un organizador). Columnas: `id`, `actor_id`, `kind`, `project_id`, `need_id`, `created_at`. `/inicio` muestra la actividad de la gente que seguís y de los proyectos donde reaccionaste, más reciente primero, paginada de 20 en 20.
- **Rumbo al martes:** una vista `public.tuesday_ranking` con los proyectos `published` ordenados por (reacciones `probe` + `usaria` de los últimos 7 días). Muestra los 3 primeros. Un organizador confirma con el builder antes de anunciarlo; la vista solo ordena.

### 7.6 Permisos (RLS)

Regla general: **leer** lo publicado es libre (`anon` y `authenticated`); **escribir** pide sesión, y cada escritura se valida contra `auth.uid()` → `builders.auth_user_id`. Las columnas que solo cambia un organizador (`status` de moderación, `pinned`, `featured`) no se pueden escribir desde el cliente: se protegen con `grant update (columnas)` por columna o con funciones `security definer`.

| Tabla | Leer | Escribir |
|---|---|---|
| `builders` | `published` | La persona dueña: su fila, columnas de perfil. |
| `private.builder_contacts` | Nadie desde el cliente; la persona dueña vía función. | La persona dueña vía función. |
| `projects` | `published` | Miembros `accepted` editan; cualquier persona con perfil `published` crea. |
| `project_builders` | Filas `accepted` de proyectos publicados | El autor invita; la persona invitada acepta o rechaza. |
| `project_needs` | De proyectos publicados | Miembros `accepted`. |
| `project_reactions` | Todas las de proyectos publicados | La persona dueña: insertar y borrar las suyas. |
| `comments` | `visible` de proyectos publicados | La persona dueña: crear y editar las suyas; el dueño del proyecto puede ocultar. |
| `follows` | Todas | La persona dueña: insertar y borrar las suyas. |
| `activity` | Solo vía la consulta de `/inicio` (sesión) | Solo triggers. |

Límites anti-spam (en la base, no solo en el cliente): máximo 20 comentarios y 5 ofertas por persona por hora; máximo 3 proyectos nuevos por persona por día.

### 7.7 Fotos (Storage)

- Bucket nuevo `builder-avatars` (público) para fotos de perfil; `project-covers` (existe) queda para portadas. En los dos, cada persona sube en `<auth.uid()>/<uuid>.jpg`. Los avatares que hoy estén en `project-covers` se mueven al bucket nuevo. Políticas de `storage.objects` para que solo escriba en su carpeta.
- Antes de subir, el cliente achica la imagen a 800 px y la convierte a JPEG, como ya hace `/charlas/proponer`. Límite: 2 MB.
- Las fotos de speakers que hoy están en `public/home/builders/*.jpg` y en el bucket `speaker-photos` se copian a `builder-avatars` al cargar sus perfiles.

## 8. Cuentas y acceso

- Proveedores de Supabase Auth: **Google**, **GitHub** y **enlace al correo** (OTP por enlace). Sin contraseñas.
- Rutas nuevas: `/entrar` (las tres opciones), `/auth/callback` (intercambio del código), `/bienvenida` (crear perfil la primera vez), `/perfil` (editar el propio), `/salir`.
- Tras entrar: si la cuenta no tiene perfil `published`, va a `/bienvenida`; si no, vuelve a `next` (la página desde donde se pidió entrar).
- Sesión con `@supabase/ssr` en cookies. Qué rutas piden sesión se resuelve en el servidor de cada página o acción, no solo en el cliente. (En Next 16 la convención del middleware cambió: revisar la guía en `node_modules/next/dist/docs/` antes de elegir dónde vive el refresco de sesión.)
- Borrar cuenta, desde `/perfil`: se borra el perfil, las reacciones, los follows y los contactos; los comentarios quedan con el autor "Cuenta eliminada" y sin foto; los proyectos donde era el único miembro pasan a `hidden`.
- Organizadores: `private.admins (user_id)` y una función `private.is_admin()`. Por ahora solo se usa en las políticas de moderación; el trabajo de moderar sigue en Studio.

## 9. Moderación

- **Primer proyecto en revisión:** se avisa por correo a los organizadores (un correo por proyecto `pending`). Se aprueba en Studio cambiando `status` a `published`. Al publicarse, correo al autor.
- **Ocultar:** un organizador pone `hidden` en un perfil, proyecto o comentario. El dueño de un proyecto puede ocultar comentarios de su proyecto.
- **Reportes:** cada reporte manda un correo a los organizadores. Se revisan en `private.reports`.
- Guía de operación nueva: `docs/red-operacion.md` (cómo revisar, ocultar, ligar perfiles reclamados, cargar hitos).

## 10. Correos

Resend, en dos usos:

1. **SMTP de Supabase Auth** para los enlaces de entrada. Límite de Auth subido a 30 por hora (valor por defecto con SMTP propio).
2. **API de Resend** desde el servidor para los avisos. Remitente `avisos@aibuildersgt.com`. Requiere verificar el dominio en Resend (registros DNS que agrega Eswin).

| Aviso | A quién | Cuándo |
|---|---|---|
| Alguien te echa la mano | Dueño y miembros del proyecto con `notify_offers` | Al momento |
| Comentarios nuevos en tus proyectos | Dueño y miembros con `notify_comments` | Un resumen al día como máximo, si hubo comentarios |
| Te invitaron a un proyecto | Persona invitada (`notify_invites`) | Al momento |
| Tu proyecto se publicó | Autor | Al publicarse |
| Proyecto en revisión / reporte nuevo | Organizadores | Al momento |

Presupuesto: el plan gratis da 100 al día **incluidos los enlaces de entrada**. Si un día se pasa, Resend corta hasta el día siguiente. Por eso: Google y GitHub van primero en `/entrar`; los avisos de comentarios van en resumen; y un contador diario en la base (`private.email_log`) deja de mandar avisos no urgentes al llegar a 80, para guardar margen a los enlaces de entrada.

Cada correo dice por qué llegó y lleva un link a `/perfil` para apagar ese aviso.

## 11. Entregas

Cada entrega es un PR (o varios) que se puede fusionar y usar sin la siguiente.

**Revisión entre entregas.** Un comentario de la comunidad (9 dic) pidió que el sitio sea sobre todo un aparador con enlaces hacia afuera, y que pedir ayuda y colaborar pase por otros canales. La entrega 1 es justo ese aparador. Antes de empezar la entrega 2 se revisa con datos de uso (cuántas cuentas y proyectos hay, si la gente usa los contactos) y con lo que diga la comunidad, y se decide si va completa, recortada o no va.

### Entrega 1: cuentas, perfiles y proyectos propios

- Migración: columnas nuevas de `builders`, `builder_contacts`, `builder_claims`, `builder_milestones`, `project_needs`, `topics` en proyectos, `created_by`, `project_builders.status`, políticas, buckets.
- Carga inicial (`supabase/seed/` o migración de datos): los 8 de `BUILDERS` y los 5 speakers con perfil, foto, temas, libros, links e hitos; `pinned = true` para los 8.
- `/entrar`, `/auth/callback`, `/bienvenida`, `/perfil`, `/salir`.
- `/proyectos/nuevo` y edición de proyecto (incluye "¿Qué buscás?" e invitar equipo).
- `/proyectos/[slug]` muestra "Busco…" (sin botones de interacción todavía).
- Constelación desde la base: perfiles `published` con foto. Primero los `pinned`, después por `last_active_at`. Hasta 24 en escritorio y 14 en celular, y un link **Ver a todos los builders** a una página nueva `/builders`.
- `/builders` (lista de todos los perfiles publicados) y `/builders/[handle]` con su paso por la comunidad.
- Se borran de `home.ts`: `BUILDERS`, `SPEAKER_PHOTOS`, `SPEAKER_PROFILES`, `SKY_SLOTS` fijos y `buildersWithSpeakers`.
- Correos: SMTP de Auth, "tu proyecto se publicó", "te invitaron", "proyecto en revisión".

**Terminado cuando:** una persona nueva entra con Google, sube su foto, crea su perfil, sube un proyecto, este queda en revisión, Eswin lo publica en Studio y la persona aparece en la constelación y en `/builders`. Un speaker existente entra con su correo y recibe su perfil ya cargado.

### Entrega 2: interacción en proyectos

- Migración: `project_reactions`, `comments`, `private.reports`, límites anti-spam, `private.email_log`.
- Botones Lo probé / Lo usaría (con quiénes) y Te echo la mano (formulario con búsqueda, mensaje y qué se comparte).
- Conversación: comentar, responder un nivel, editar lo propio, ocultar (dueño del proyecto), reportar.
- Sin sesión, cualquier interacción abre "Creá tu cuenta para reaccionar" y vuelve al proyecto después de entrar.
- Correos: "te echan la mano", resumen diario de comentarios, reportes.
- `/proyectos` muestra conteos y "Busca: …" en cada tarjeta, y el filtro **Buscan ayuda**.

**Terminado cuando:** una persona con sesión ofrece su mano en una búsqueda de un proyecto ajeno, el comentario aparece en la conversación y al dueño le llega el correo con el contacto elegido.

### Entrega 3: seguir, inicio y Rumbo al martes

- Migración: `follows`, `activity` y sus triggers, vista `tuesday_ranking`.
- Botón Seguir en perfiles y en la ficha del dueño de un proyecto.
- `/inicio`: lo nuevo de la gente que seguís, con reacciones en línea; panel Rumbo al martes; "Gente que quizá conozcás" (mismos temas, sin seguirla todavía).
- Al entrar con sesión, el logo lleva a `/inicio`.
- Rumbo al martes también en `/proyectos`.

**Terminado cuando:** una persona sigue a otra, la otra publica un avance o una búsqueda, y aparece en el `/inicio` de la primera.

## 12. Qué sale del código y qué se queda

| Hoy en `src/content/home.ts` | Destino |
|---|---|
| `BUILDERS` (8 personas, fotos, libros, links, hitos, posición) | Filas en `builders` + `builder_milestones`. La posición deja de guardarse: se calcula. |
| `SPEAKER_PHOTOS` | `builders.avatar_path` |
| `SPEAKER_PROFILES` (temas) | `builders.topics` |
| `TALK_RECORDINGS` | Tabla `public.talk_recordings (date_key, youtube_url)`, que lee el feed de charlas; el link en la descripción de Luma sigue ganando si existe. |
| `ALLIES`, `FAQ`, `CHARLAS_SEASON`, `HOME_LINKS`, `TOPICS` (copy de la home) | Se quedan en código: es contenido del sitio, no datos de personas. |

## 13. Lo que queda a criterio del builder

- Estructura de archivos, nombres de componentes y de funciones SQL, siempre siguiendo los patrones del repo.
- Cómo se calcula la posición de cada estrella (mientras los `pinned` ocupen los mismos lugares que hoy y nadie se encime).
- Plantillas de correo (texto en español de Guatemala, estilo de la marca, versión de texto plano).
- Paginación, estados vacíos y de error, siguiendo el prototipo.
- Pruebas: las funciones puras con `node --test` como hoy; las políticas RLS con pruebas SQL en `supabase/tests/` contra el Postgres local.
- Si una entrega conviene partirla en varios PRs.

## 14. Riesgos

| Riesgo | Mitigación |
|---|---|
| Un lanzamiento con mucha gente agota los 100 correos del día | Google/GitHub primero; avisos no urgentes en resumen; corte en 80. |
| Comentarios feos o spam | Solo con cuenta, límites por hora, reportar, ocultar. |
| Perfiles duplicados (alguien reclama con otro correo) | `builder_claims` + unión manual en Studio, documentada en `docs/red-operacion.md`. |
| La constelación cambia de golpe al pasar a la base | La carga inicial reproduce exactamente a las 13 personas de hoy; se compara en la vista previa antes de fusionar. |
| Previews de Vercel escriben en la base de producción (pasa hoy) | Usar cuentas de prueba marcadas y borrarlas; evaluar una rama de Supabase después. |
