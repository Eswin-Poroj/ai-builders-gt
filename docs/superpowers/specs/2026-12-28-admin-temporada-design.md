# Temporada en `/admin/charlas`: fecha y perfil del speaker

**Estado:** aprobado por Eswin ("construyamos de una vez") · **Fecha:** 2026-12-28
**Decisión de arquitectura:** [ADR-0006](../../adr/0006-perfil-de-speaker-desde-la-propuesta.md) · sigue las capas de [ADR-0005](../../adr/0005-panel-admin-capas.md)

## Para qué

Cada martes necesita un speaker con fecha, perfil y foto. Hoy eso vive en el calendario de Eswin, en Luma y en su cabeza, y el perfil del speaker se crea con SQL en Studio (`docs/red-operacion.md`, "Crear el perfil de un speaker aceptado"). Con esto, desde el celular:

1. Ve los próximos martes de la temporada y cuáles están libres.
2. Le pone fecha a una charla aceptada.
3. Crea el perfil del speaker (o lo liga a uno que ya existe) con la foto y la bio de su propuesta.

**Terminado cuando:** Eswin acepta una propuesta, le pone el martes 26 de enero, toca "Crear perfil" y el speaker aparece en `/builders` con su foto; el 26 deja de ofrecerse en `/charlas/proponer`, y quien la propuso recibe su perfil al entrar con su correo.

## No entra

- Crear el evento en Luma: no hay API gratis. El calendario dice "Falta crearlo en Luma" hasta que el evento aparece en el iCal.
- Speakers que no llegaron por el formulario (Eduardo, Christian): se ven en el calendario cuando su evento está en Luma.
- Avisarle al speaker por correo: Eswin le escribe por WhatsApp, como hoy.
- Hitos (`builder_milestones`): las charlas ya salen en el perfil por `speaker_key` y Luma.

## Pantallas (celular primero)

- **`/admin/charlas?estado=temporada`** (pestaña nueva **Temporada**, después de Descartadas: Nuevas sigue siendo la que abre): los próximos 10 martes, uno por fila. Cada uno dice qué hay:
  - **En Luma:** el tema y los speakers del evento publicado.
  - **Asignado:** el título y el speaker de la propuesta, más "Falta crearlo en Luma".
  - **Libre** (con link a las aceptadas sin fecha), **Pausa** o **Reservado** (de `CHARLAS_SEASON`).
- **Aceptadas:** cada tarjeta suma dos bloques.
  - **Fecha:** un `<select>` con los martes libres (y el actual, si tiene) y "Guardar fecha". "Quitar fecha" si ya tiene.
  - **Perfil:** si ya está ligado, "Perfil: @handle" con link. Si no: el usuario propuesto (de su nombre, editable), "Crear perfil" o "Ya tiene perfil: ligar a @usuario". Debajo dice si le llega al entrar (su contacto es un correo) o "Pedile su correo".
- Mismo piso de accesibilidad del panel: 17px, controles a 5:1, toques de 44px y decisiones de 56px, `role="status"` y `role="alert"`, labels visibles.

## Reglas

- Solo una propuesta **aceptada** recibe fecha o perfil; si no, `CONFLICT`.
- La fecha es un martes, desde hoy (Guatemala) hasta 1 año. Si otra aceptada ya tiene ese martes, `CONFLICT` ("Ese martes ya es de X").
- Deshacer la aceptación (`undo` → nueva) quita la fecha. El perfil se queda: ya es público.
- Usuario del perfil: el formato de `builders.handle`. Si ya existe y el modo es "crear", `CONFLICT` ("Ese usuario ya existe: ligalo").
- Ligar: pone `speaker_key` al perfil si no tenía otro, y liga la propuesta.
- Crear:
  - `display_name` = su nombre;
  - `headline` = su rol (máximo 80) o "Speaker de Builders en Vivo";
  - `bio` = su bio;
  - `status` = `published`;
  - `speaker_key` = el usuario;
  - la foto, copiada a `builder-avatars/speakers/<usuario>.<ext>`;
  - si su contacto es un correo, va a `builder_claims`.
- Todo queda en `admin_actions`: `talk.schedule`, `talk.unschedule`, `talk.profile`.
- `/charlas/proponer` deja de ofrecer los martes ya asignados: `public.scheduled_talk_dates()` devuelve solo fechas, sin nombres.

## Datos

Migración `20261230120000_admin_temporada.sql`:
- `private.talk_proposals`: `scheduled_on date` (martes) y `builder_id uuid` (on delete set null). Índice único parcial en `scheduled_on` para las aceptadas.
- RPCs `admin_schedule_talk(p_id uuid, p_date date)` (null quita la fecha) y `admin_speaker_profile(p_id uuid, p_handle text, p_mode text, p_avatar_path text)`.
- `admin_talk_proposals` devuelve también `scheduled_on` y `builder_handle`, y `admin_decide_talk` quita la fecha al deshacer. Las dos con `create or replace` y el mismo contrato.
- `public.scheduled_talk_dates()`, para `anon` y `authenticated`.

## Capas

- **domain:** `validateTalkDate`, `normalizeHandle`, `isEmail`, `seasonCalendar`. Puros; pueden importar `../../charlas/feed.ts`, que no tiene imports.
- **application:**
  - `scheduleTalk`;
  - `createSpeakerProfile`, que copia la foto con el `PhotoPort` y después llama a la RPC. Si la copia falla, el perfil sale sin foto;
  - `getSeason`, que junta Luma, las fechas asignadas y la temporada.
- **infrastructure:** los adaptadores de Supabase, `storagePhotos` (copia entre buckets con el cliente admin) y `lumaTalks` (`getTalks`).

## Deuda que se paga de paso

- El inicio pedía los conteos dos veces: ahora `getOverview` se memoriza por request.
- El link para saltar dice "Ir al contenido".
- Moderar revisa que sea admin antes de validar la entrada.
- "Primer proyecto de X" usa a quien creó el proyecto, no al primero del equipo.
