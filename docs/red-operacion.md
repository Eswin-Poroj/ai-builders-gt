# Red de builders: cómo se opera

Guía para organizadores. Diseño: `docs/superpowers/specs/2026-12-09-red-de-builders-design.md`.

Los bloques SQL se corren en Supabase, proyecto de AI Builders GT, SQL Editor (nunca en los proyectos de Carla). Cambiá lo que está en `MAYUSCULAS` antes de correrlos. Los nombres de menú de Supabase, Vercel, Resend, Google y GitHub pueden variar un poco.

## Puesta en marcha (una sola vez)

Seguí los pasos en orden.

### 0. Lo que ya está en la base

`20261210120000_red_entrega_1.sql` y `20261210120100_red_seed.sql` ya están aplicadas en producción. **No las volvás a correr.** Comprobá que quedó la versión final de la primera:

```sql
select conname from pg_constraint
where contype = 'f'
  and conrelid = 'public.project_builders'::regclass
  and confrelid = 'public.builders'::regclass;
```

Tiene que salir una sola fila. Si además sale `project_builders_invited_by_fkey`, corré esto (con las dos llaves, las páginas de proyectos fallan):

```sql
alter table public.project_builders drop constraint if exists project_builders_invited_by_fkey;
```

### 1. Resend

1. Creá la cuenta en https://resend.com (plan gratis).
2. Domains → Add Domain → `aibuildersgt.com`.
3. Agregá en el DNS del dominio los registros que te muestra Resend, tal cual. Esperá a que el dominio salga como **Verified**. Sin eso no sale ningún correo a terceros.
4. API Keys → creá una con permiso de envío. Guardala en tu gestor de contraseñas: se muestra una sola vez. No va en el repo ni en chats.

### 2. Variables en Vercel

Settings → Environment Variables, en **Production** (y en Preview si querés probar correos en las vistas previas):

| Variable | Valor |
|---|---|
| `RESEND_API_KEY` | La API key del paso 1. |
| `EMAIL_FROM` | `AI Builders GT <avisos@aibuildersgt.com>` |
| `ORGANIZER_EMAILS` | Correos separados por coma, el tuyo primero. Reciben los proyectos en revisión. |

Revisá que ya existan `SUPABASE_SECRET_KEY`, `PROJECTS_SECRET` y `NEXT_PUBLIC_SITE_URL` (`https://aibuildersgt.com`). Las variables nuevas solo aplican a deploys posteriores: si ya desplegaste, hacé redeploy.

Sin `RESEND_API_KEY` o `EMAIL_FROM` el sitio funciona, pero no manda avisos.

### 3. Supabase Auth

Hacelo antes de anunciar las cuentas. Sin SMTP propio, Supabase solo manda correos a la gente de tu equipo.

**SMTP** (Authentication → Emails → SMTP Settings → activar Custom SMTP):

| Campo | Valor |
|---|---|
| Sender email | `avisos@aibuildersgt.com` |
| Sender name | `AI Builders GT` |
| Host | `smtp.resend.com` |
| Port | `465` |
| Username | `resend` |
| Password | La API key de Resend |

**Límite:** Authentication → Rate Limits → correos por hora: **30**.

**URLs** (Authentication → URL Configuration):

- Site URL: `https://aibuildersgt.com`
- Redirect URLs:
  - `https://aibuildersgt.com/auth/callback**`
  - El patrón de las vistas previas de Vercel: `https://*-TU-EQUIPO.vercel.app/**` (copiá la dirección de una vista previa para ver cómo termina).

El `**` del final hace falta porque el enlace de regreso lleva `?next=...`.

**Google** (https://console.cloud.google.com):

1. Creá o elegí un proyecto. En Google Auth Platform configurá la pantalla de consentimiento (nombre `AI Builders GT`, audiencia externa) y publicala.
2. Clients → Create client → Web application.
3. Authorized redirect URI: la que muestra Supabase en Authentication → Sign In / Providers → Google (`https://TU-REF.supabase.co/auth/v1/callback`).
4. Pegá el Client ID y el Client Secret en ese mismo panel de Supabase y activá el proveedor.

**GitHub** (GitHub → Settings → Developer settings → OAuth Apps → New OAuth App):

1. Homepage URL: `https://aibuildersgt.com`.
2. Authorization callback URL: la misma `https://TU-REF.supabase.co/auth/v1/callback`.
3. Generá el client secret, pegá ID y secreto en Supabase → Providers → GitHub y activalo.

**Enlace al correo:** en Providers → Email, dejá activados el proveedor y **Confirm email** (un perfil precargado solo se entrega a un correo confirmado).

**Plantillas** (Authentication → Emails → Templates). Cambiá las dos: **Confirm sign up** (le llega a quien entra por primera vez) y **Magic Link** (a quien ya tiene cuenta). No cambiés `{{ .ConfirmationURL }}`.

Asunto: `Tu enlace para entrar a AI Builders GT`

```html
<h2>Entrá a AI Builders GT</h2>
<p>Tocá el enlace para entrar. Sirve una sola vez y vence pronto.</p>
<p><a href="{{ .ConfirmationURL }}">Entrar</a></p>
<p>Abrilo en el mismo dispositivo y navegador donde lo pediste. Si no lo pediste vos, ignorá este correo.</p>
```

### 4. Desplegar el PR de proyectos propios (PR C)

Fusionalo y esperá a que el deploy de producción quede **Ready**. Abrí `https://aibuildersgt.com/proyectos` y confirmá que carga.

### 5. Aplicar `20261212120000_red_retire_anon_submit.sql`

**Solo después del paso 4.** Pegá el archivo completo de `supabase/migrations/` en el SQL Editor y corrélo una vez. Retira el envío sin cuenta y la columna `projects.categories`.

- Si se aplica antes del deploy, `/proyectos`, las páginas de proyecto y de builder y el formulario viejo dan error 500.
- Después de aplicarla, no regresés Vercel a un deploy anterior al PR C.
- Desde ese momento `20261210120000` ya no se puede volver a correr.

### 6. Aplicar `20261213120000_red_email_caps.sql`

Corré el archivo en el SQL Editor. No depende del orden con el deploy (se puede antes o después), pero **mientras falte no sale ningún correo de invitación**. La invitación igual aparece en `/perfil`.

### 7. Aplicar `20261214120000_red_ajustes.sql`

Corré el archivo en el SQL Editor. Se puede **antes o después del deploy** (paso 4) y no depende de los pasos 5 y 6: solo reemplaza funciones que ya existen. Es idempotente: si dudás si ya la corriste, corréla otra vez.

- Publicar un proyecto ya no publica a integrantes sin foto (ni a quienes solo están invitados).
- Un perfil oculto con una sesión abierta ya no edita proyectos, no invita ni acepta invitaciones, ni cambia su perfil.
- En `/perfil`, una invitación enlaza a la página del proyecto solo si ya está publicado. Mientras falte esta migración, las invitaciones salen sin enlace (solo el título y los botones).

### 7.1 Aplicar `20261226120000_perfil_ajustes.sql`

Corré el archivo en el SQL Editor. Se puede antes o después del deploy y es idempotente.

- Agrega `my_avatar_path()`: el botón de cuenta del encabezado muestra la foto del perfil de builder. Mientras falte, muestra la de Google/GitHub (como antes).
- Un solo LinkedIn: el que se comparte en "Contacto y avisos" es el de "Tus links". Cuando el del perfil cambia, el del contacto queda igual; si se quita, deja de compartirse. Si era lo único compartido, la base no deja quitarlo y `/perfil` lo avisa.
- Las cuentas de antes que tenían un LinkedIn solo en el contacto lo conservan. En `/perfil` ven un botón "Usar ese" para pasarlo a "Tus links": nunca se publica solo.

### 7.2 Aplicar `20261227120000_perfil_jsonb.sql` (después del deploy)

Primero desplegá el PR del `/perfil` por secciones; después corré el archivo en el SQL Editor. En ese orden porque el sitio nuevo ya lee los dos formatos de libros (lista de títulos y lista de objetos); al revés, el sitio de antes rompería las páginas de builders al recibir objetos. Entre el deploy y la migración, guardar libros o redes nuevas en `/perfil` da error: corré la migración apenas termine el deploy. Es idempotente.

- `builders.books` pasa de `text[]` a `jsonb`: cada libro es `{title, author?, isbn?, url?}`, hasta 5. Los títulos que ya había quedan como `{"title": "..."}`.
- El enlace de compra solo se acepta de estas tiendas: Amazon (.com, .com.mx, .es), Sophos, Artemis Edinter, Pacifiko, Buscalibre, Apple Books y Google Play. Para agregar una, cambiala en `private.book_stores()` y en `BOOK_STORES` (`src/lib/builders/books.ts`); una prueba revisa que coincidan.
- Las portadas salen de Open Library con el ISBN; no se suben archivos.
- `builders.links` acepta 16 redes (cada una revisada por su dominio), `website` (cualquier `https`) y hasta 3 `otros` con nombre. La lista vive en `private.link_networks()` y en `LINK_NETWORKS` (`src/lib/builders/links.ts`), con la misma prueba.
- Para revisar después de correrlo: `select data_type from information_schema.columns where table_schema = 'public' and table_name = 'builders' and column_name = 'books';` debe decir `jsonb`.

### 7.3 Aplicar `20261228110000_schema_log.sql` (PR de deuda)

Antes o después del deploy, da igual; es idempotente. Crea `private.schema_log` y anota las migraciones que ya están. Para revisar: `select name from private.schema_log order by name;`.

### 7.4 Entrega 2: reacciones, conversación y Te echo la mano

1. Fusionar el PR de reacciones y conversación (2a) y después el de Te echo la mano (2b). Esperar el deploy.
2. Correr `20261228120000_red_entrega_2.sql` en el SQL Editor. Si ya lo habías corrido con la versión del PR 2a, **corrélo otra vez** después del PR 2b (es idempotente; la 2b le agrega `slug` a `project_stats` y el `id` de cada comentario al resumen). Mientras falte, la conversación dice "No pudimos cargar la conversación" y las tarjetas de `/proyectos` no muestran conteos.
3. En Vercel → Settings → Environment Variables, crear `CRON_SECRET` (solo Production) con un valor largo y aleatorio. Vercel lo manda al cron solo. Sin esa variable, el resumen diario no corre (responde 401).
4. Revisar en Vercel → Settings → Cron Jobs que aparezca `/api/cron/comentarios` a las 13:00 UTC (7:00 en Guatemala).

Qué hace:

- **Reacciones:** Lo probé y Lo usaría, una por persona y tipo; no se reacciona a lo propio.
- **Conversación:** comentarios y respuestas de un nivel, editables por su autor. Texto plano, sin links clicables.
- **Te echo la mano:** es un comentario con etiqueta. Al equipo le llega un correo al momento con los contactos que la persona marcó para compartir.
- **Resumen diario:** a cada miembro con `notify_comments`, con los comentarios nuevos de otras personas (sin las ofertas, que ya llegaron).
- **Límites:** 20 comentarios y 5 ofertas por persona por hora; 10 reportes por hora.
- **Tope de correos:** 80 avisos al día en total y el resumen hasta 60, así quedan unos 20 para los enlaces de entrada (el plan gratis de Resend da 100 al día).

### 7.5 Panel `/admin`

1. Fusionar el PR del panel (1/2) y esperar el deploy.
2. Correr `20261229120000_admin.sql` en el SQL Editor (es idempotente). Trae las RPCs de los dos PRs del panel, así que no hay que correrla otra vez con el 2/2. Mientras falte, `/admin` responde 404 a todos: `am_i_admin()` todavía no existe.
3. Tener tu cuenta en `private.admins` (paso 9). Abrí `https://www.aibuildersgt.com/admin` desde el celular.

Qué cambia:

- **Proyectos:** se publican y se rechazan desde `/admin/proyectos`. Rechazar pide un motivo (10 a 500 caracteres): le llega por correo al equipo ("Tu proyecto necesita cambios") y lo ve en su perfil y al editar. El correo cuenta en el tope de 80 al día; si ya no hay cupo, no sale, pero el motivo igual se ve en el perfil.
- **Deshacer:** vuelve el proyecto a "en revisión". Deshacer una publicación no recupera el correo "ya está publicado" que ya salió.
- **Registro:** cada decisión queda en `private.admin_actions` (quién, qué y cuándo).
- **Studio:** sigue sirviendo de respaldo. Lo que cambies a mano ahí no queda en el registro.

Temporada (fecha y perfil del speaker), con `20261230120000_admin_temporada.sql` (también idempotente; correla después de la del panel):

- **Charlas → Temporada:** los próximos 10 martes. Cada uno dice si ya está en Luma, si tiene una charla asignada que falta crear en Luma, si está libre, en pausa o reservado.
- **Charlas → Aceptadas:** cada charla tiene **Fecha** (un martes libre) y **Perfil del speaker**. "Crear perfil" copia su nombre, rol, bio y foto de la propuesta, lo publica en `/builders` y, si su contacto es un correo, se lo entrega al entrar con ese correo. "Ya tiene perfil: ligarlo" pone su usuario y liga la charla. Sus charlas de Luma se ligan por su nombre en la propuesta, así que creá el evento en Luma con ese mismo nombre.
- **Formulario público:** un martes asignado en el panel deja de ofrecerse en `/charlas/proponer`.
- **Deshacer la aceptación** le quita la fecha. El perfil se queda: ya es público.

### 7.6 Portadas de libros sin ISBN

1. Correr `20261231120000_portadas_libros.sql` (idempotente). Antes del deploy también sirve: la base solo aprende a aceptar `books[].cover`.
2. Fusionar y esperar el deploy.

Qué cambia:

- **Al guardar libros:** si el libro no tiene ISBN, el servidor busca la portada en Open Library por título y autor y guarda su número en `books[].cover`. Un `0` quiere decir que se buscó y no había. Si Open Library no responde a tiempo (3 s), el libro se guarda igual, sin portada.
- **Cron `/api/cron/portadas`:** todos los días a las 12:30 UTC (6:30 en Guatemala) busca hasta 20 libros sin portada buscada: los que ya estaban antes de esto y los que se guardaron cuando Open Library falló. Usa el mismo `CRON_SECRET`. Para llenar ya los libros que había, correlo una vez desde Vercel → Settings → Cron Jobs → Run.
- **El ISBN manda:** si la persona escribe el ISBN, se usa ese y no se busca nada.
- **Una portada equivocada:** se corrige escribiendo el ISBN del libro en su perfil.

### 8. Webhook de publicación

Database → Webhooks → Create. Es aparte del de `/api/revalidate`, que se queda como está.

- Nombre: `proyecto-publicado`
- Tabla: `public.projects`
- Evento: solo **Update**
- Tipo: HTTP Request, `POST` a `https://www.aibuildersgt.com/api/hooks/projects` (con `www`: la dirección sin `www` redirige)
- Header: `x-projects-secret` con el mismo valor de la variable `PROJECTS_SECRET` de Vercel, en **HTTP Headers** (no en HTTP Parameters: ahí viaja en la URL y la ruta responde 401). Los de `/api/revalidate` van igual, a `https://www.aibuildersgt.com/api/revalidate`.

### 9. Agregarte como admin

Primero entrá una vez al sitio con tu cuenta. Después:

```sql
select id, email from auth.users where lower(email) = lower('TU_CORREO');
```

```sql
insert into private.admins (user_id) values ('TU_ID') on conflict do nothing
returning user_id;
```

Si no devuelve ninguna fila, ya estabas.

Esta tabla decide quién entra a `/admin` (el panel y cada una de sus funciones lo vuelven a revisar). No tiene relación con `ORGANIZER_EMAILS`, que solo decide quién recibe correos.

### 10. Antes de anunciar

1. Cargá el correo de cada persona precargada (ver "Entregar un perfil a su dueño").
2. Sacá de público las filas de prueba (ver "Ocultar").
3. Probá con un correo que no sea el tuyo: entrar, subir foto, crear perfil, subir un proyecto, recibir el correo de revisión, publicarlo y recibir "ya está publicado".

El correo "ya está publicado" lo manda el webhook, que apunta a producción: en una vista previa solo vas a ver los correos de revisión e invitación.

## Correos: qué esperar

El plan gratis de Resend da **100 correos al día y 3,000 al mes**, contando los enlaces de entrada de Supabase Auth. Cada destinatario cuenta como uno. El día se reinicia a las 00:00 UTC (6:00 pm en Guatemala). Si se llena, tampoco salen enlaces de entrada: pediles que entren con Google o GitHub. El sitio no tiene un corte propio antes del límite.

| Aviso | A quién | Cuándo |
|---|---|---|
| Proyecto por revisar | `ORGANIZER_EMAILS` | Al subirse un proyecto que queda en revisión |
| Te invitaron | La persona invitada, si no apagó esos avisos | Máximo uno por persona, por proyecto y por día |
| Ya está publicado | Todos los integrantes que aceptaron | Cuando el proyecto pasa de `pending` a `published` |

- "Ya está publicado" no se puede apagar desde `/perfil`.
- Quien ya tiene un proyecto publicado publica los siguientes al momento, y **igual recibe** "ya está publicado". No pasa por revisión y a vos no te llega aviso.
- Pasar de `hidden` o `rejected` a `published` no manda nada.
- Si un envío falla no se reintenta. Revisá Resend → Emails y los logs de Vercel (buscá `[correo]`).

## Operación diaria

### Chequeo de salud (una vez por semana, o si algo se ve raro)

Tres consultas en el SQL Editor y una mirada a Resend:

1. **¿Los webhooks responden?** Las últimas 20 llamadas que hizo Supabase al sitio. Todo debería ser `200`; un `401` es el secreto mal puesto (va en HTTP Headers, no en Parameters) y un `404`/`308`, la URL (va con `www`).

   ```sql
   select created, status_code, error_msg
   from net._http_response
   order by created desc
   limit 20;
   ```

2. **¿Qué migraciones están aplicadas?** Desde `20261228110000_schema_log.sql`, cada migración se anota al final.

   ```sql
   select name, applied_at from private.schema_log order by name;
   ```

3. **¿Se está llegando al tope de correos?** (Desde la entrega 2.)

   ```sql
   select sent_on, kind, count(*) from private.email_log
   group by sent_on, kind order by sent_on desc, kind limit 20;
   ```

4. **Resend:** en resend.com → Emails se ven los del día, con su estado (entregado, rebotado). El plan gratis manda 100 al día contando los enlaces de entrada.

**Previews:** desde `src/lib/email/environment.ts`, los previews de Vercel no mandan correos (usan la base de producción, así que mandarían avisos reales). Para probar un correo en un preview a propósito, agregá `EMAIL_ALLOW_PREVIEW=1` solo al entorno Preview en Vercel y quitalo al terminar.


### Cuándo se ve un cambio hecho en Supabase

Los cambios en `projects`, `builders` y `project_builders` se ven al momento si el webhook de revalidación está puesto (`docs/proyectos-operacion.md`). Lo demás (hitos, grabaciones) tarda hasta una hora. Para forzarlo, desde tu terminal, con `PROJECTS_SECRET` cargada en esa sesión:

```bash
curl -X POST https://aibuildersgt.com/api/revalidate -H "x-projects-secret: $PROJECTS_SECRET"
```

Un redeploy no garantiza que se limpie la caché.

### Aprobar un primer proyecto

```sql
select p.slug, p.title, p.submitted_at, b.handle as autor, c.email
from public.projects p
left join public.builders b on b.id = p.created_by
left join private.builder_contacts c on c.builder_id = b.id
where p.status = 'pending'
order by p.submitted_at;
```

Te llega un correo por cada uno; igual revisá la cola cada martes, antes de Builders en Vivo. Mirá que los links existan y no sean maliciosos, y que el texto no traiga datos personales. Para publicar (o en Table Editor, cambiando `status`):

```sql
update public.projects set status = 'published' where slug = 'SLUG' and status = 'pending'
returning slug, status;
```

Tiene que devolver 1 fila con `published`. Si no devuelve ninguna, el slug no existe o ya no estaba en revisión.

Desde el panel es más corto: `/admin/proyectos` → Publicar. Para rechazar, usá el panel: pide el motivo y se lo manda al equipo. Hacerlo en Studio con `status = 'rejected'` no manda correo ni guarda motivo.

### Comentarios y reportes

Desde el panel: `/admin/reportes` muestra cada reporte con el comentario, quién lo escribió y quién lo reportó; **Ocultar comentario** o **Dejarlo visible**, y Deshacer si te equivocás. Para ocultar algo sin reporte, `/admin/moderar` busca perfiles, proyectos y comentarios. Las propuestas de charla se aceptan o descartan en `/admin/charlas`. Lo de abajo queda como respaldo en Studio.

- **Ocultar un comentario:** el equipo del proyecto lo puede hacer desde la página ("Ocultar"). Un organizador, en Studio: tabla `comments`, buscá el `id` (viene en el correo del reporte) y cambiá `status` a `hidden`. Para volver a mostrarlo, `visible`.
- **Reportes:** cada reporte manda un correo a `ORGANIZER_EMAILS` con el texto y cómo ocultarlo. Todos quedan en `private.reports`:

  ```sql
  select r.created_at, r.reason, c.body, p.slug
  from private.reports r
  left join public.comments c on c.id = r.comment_id
  left join public.projects p on p.id = coalesce(r.project_id, c.project_id)
  order by r.created_at desc limit 20;
  ```

- **Si se llegó al tope de correos:** las ofertas se guardan igual y la persona ve que hoy no salió el correo. El resumen que no salió se manda al día siguiente con lo pendiente. Para ver el día: la consulta 3 del chequeo de salud.

### Ocultar

Un proyecto:

```sql
update public.projects set status = 'hidden' where slug = 'SLUG'
returning slug, status;
```

El perfil de alguien con cuenta:

```sql
update public.builders set status = 'hidden' where handle = 'HANDLE'
returning handle, status;
```

En los dos casos tiene que devolver 1 fila; si no devuelve ninguna, revisá el slug o el handle.

Ocultar el perfil no oculta sus proyectos: ocultalos aparte. La persona ya no puede volver a entrar, y con `20261214120000` aplicada una sesión que ya tenga abierta tampoco edita ni invita. Si es un abuso, además bloqueá la cuenta en Authentication → Users.

Una fila sin cuenta que no debe aparecer (por ejemplo, de una prueba). Primero mirá cuáles hay:

```sql
select b.handle, b.display_name, b.avatar_path, c.email as correo_para_reclamar
from public.builders b
left join private.builder_claims c on c.builder_id = b.id
where b.status = 'published' and b.auth_user_id is null
order by b.created_at;
```

```sql
update public.builders set status = 'pending' where handle = 'HANDLE' and auth_user_id is null
returning handle, status;
```

Tiene que devolver 1 fila. Con `pending` deja de verse y, si tiene un correo cargado, la persona todavía puede reclamarlo y completarlo con foto. Con `hidden` no podría entrar. Ojo: si la fila tiene foto, publicar un proyecto donde es integrante aceptada la vuelve a publicar (sin foto ya no, desde `20261214120000`). Para que no vuelva nunca, usá `hidden`.

### Entregar un perfil a su dueño (`builder_claims`)

Cargá el correo **antes** de que la persona entre por primera vez: el de su cuenta de Google o GitHub, o el que va a usar para el enlace. Confirmalo con ella: quien controle ese correo se queda con el perfil.

```sql
insert into private.builder_claims (builder_id, email)
select id, lower(trim('CORREO')) from public.builders
where handle = 'HANDLE' and auth_user_id is null
on conflict do nothing
returning builder_id, email;
```

Tiene que devolver 1 fila con el correo. Si no devuelve ninguna, el handle no existe, ya tiene cuenta o ese correo ya estaba cargado: revisalo antes de avisarle a la persona, o al entrar va a quedar con un perfil nuevo y vacío. Quiénes faltan:

```sql
select b.handle, b.display_name from public.builders b
where b.auth_user_id is null and b.status = 'published'
  and not exists (select 1 from private.builder_claims c where c.builder_id = b.id)
order by b.display_name;
```

### Cargar hitos de eventos

`label`: de 3 a 120 caracteres. Las charlas de Builders en Vivo no se cargan: salen de Luma.

```sql
insert into public.builder_milestones (builder_id, happened_on, label, source)
select id, date '2026-09-19', 'Speaker en el Building with AI Summit, en Xela', 'event'
from public.builders
where handle in ('HANDLE_1', 'HANDLE_2')
on conflict do nothing
returning builder_id, label;
```

Devuelve una fila por persona. Si falta alguna, revisá su handle (o ya tenía ese hito ese día).

### Unir perfiles duplicados

Pasa cuando alguien entra con un correo distinto al cargado: queda el perfil precargado (sin cuenta) y uno nuevo (con cuenta). Esto le pasa la cuenta al precargado y borra el nuevo. Del nuevo se conservan contacto, avisos, proyectos, invitaciones e hitos; si el precargado ya estaba en un proyecto como invitado y el nuevo como integrante, queda como integrante. La foto del nuevo se usa solo si el precargado no tenía; su nombre y textos se pierden, así que avisale que los revise en `/perfil`. Si al final ninguno de los dos tenía foto, el perfil queda `pending` y la persona lo termina en `/bienvenida`. Cambiá los dos handles y corré el bloque completo:

```sql
do $$
declare
  v_keep uuid;
  v_drop uuid;
  v_user uuid;
  v_avatar text;
begin
  select id into v_keep from public.builders
    where handle = 'HANDLE_PRECARGADO' and auth_user_id is null;
  select id, auth_user_id, avatar_path into v_drop, v_user, v_avatar from public.builders
    where handle = 'HANDLE_NUEVO' and auth_user_id is not null;
  if v_keep is null or v_drop is null then
    raise exception 'Revisá los handles: el precargado no debe tener cuenta y el nuevo sí';
  end if;

  delete from private.builder_contacts where builder_id = v_keep;
  update private.builder_contacts set builder_id = v_keep where builder_id = v_drop;

  insert into public.project_builders (project_id, builder_id, role, position, status, invited_by)
    select project_id, v_keep, role, position, status, invited_by
    from public.project_builders where builder_id = v_drop
    on conflict (project_id, builder_id) do update set status = 'accepted'
      where excluded.status = 'accepted';
  update public.project_builders set invited_by = v_keep where invited_by = v_drop;
  update public.projects set created_by = v_keep where created_by = v_drop;

  insert into public.builder_milestones (builder_id, happened_on, label, url, source)
    select v_keep, happened_on, label, url, source
    from public.builder_milestones where builder_id = v_drop
    on conflict do nothing;

  delete from public.builders where id = v_drop;
  update public.builders set
    auth_user_id = v_user,
    avatar_path = coalesce(avatar_path, v_avatar),
    status = (case when coalesce(avatar_path, v_avatar) is null then 'pending' else 'published' end)::public.builder_status
  where id = v_keep;
end $$;
```

Comprobalo:

```sql
select handle, status, avatar_path, auth_user_id is not null as con_cuenta
from public.builders where handle in ('HANDLE_PRECARGADO', 'HANDLE_NUEVO');
```

Tiene que salir una sola fila, la del precargado, con cuenta.

### Crear el perfil de un speaker aceptado

Desde el panel: **Charlas → Aceptadas → Crear perfil** (sección 7.5). Lo de abajo es el respaldo a mano, para un speaker que no llegó por el formulario.

1. Buscá sus datos:

```sql
select speaker_name, speaker_role, contact, photo_path
from private.talk_proposals
where status = 'aceptada'
order by created_at desc;
```

2. Si ya tiene perfil en la red, no creés otro. Solo ligalo a sus charlas y listo:

```sql
update public.builders set speaker_key = 'SPEAKER_KEY' where handle = 'HANDLE';
```

`SPEAKER_KEY` es el nombre **como aparece en Luma**, en minúsculas, sin tildes y con guiones: «Rocio Magaña» → `rocio-magana` (de 3 a 40 caracteres).

3. Si no tiene, descargá su foto del bucket `talk-proposal-photos` y subila a `builder-avatars`, carpeta `speakers/`, como `SPEAKER_KEY.jpg` (JPG, hasta 2 MB).
4. Creá el perfil y cargá su correo. `HANDLE` normalmente es igual a `SPEAKER_KEY`. Si `contact` no es un correo, pedíselo y mientras tanto corré solo el primer `insert`.

```sql
insert into public.builders (handle, display_name, headline, avatar_path, status, speaker_key)
values ('HANDLE', 'NOMBRE', 'Speaker de Builders en Vivo', 'speakers/SPEAKER_KEY.jpg', 'published', 'SPEAKER_KEY')
returning id, handle;

insert into private.builder_claims (builder_id, email)
select id, lower(trim('CORREO')) from public.builders where handle = 'HANDLE'
on conflict do nothing
returning builder_id, email;
```

Cada `insert` tiene que devolver 1 fila. Si el segundo no devuelve ninguna, el handle está mal escrito o ese correo ya estaba.

Si esa persona borra su cuenta, borrá a mano su foto de `speakers/`.

## Otra base (pruebas o proyecto nuevo)

Aplicá, una vez cada una y en este orden: `20261203120000`, `20261205120000`, `20261210120000`, `20261210120100`, después desplegá el código, y por último `20261212120000`, `20261213120000` y `20261214120000` (en una base sin sitio en producción podés correr todo seguido, en orden de nombre). `20261214120000` puede ir antes o después del deploy y se puede volver a correr; las demás, una sola vez.

**Antes de la carga inicial (`20261210120100`)** revisá si alguno de sus handles ya existe. La carga sobrescribe las filas sin cuenta que coincidan:

```sql
select handle, status, auth_user_id is not null as con_cuenta
from public.builders
where handle in (
  'yeffri-salazar', 'giovanni-castillo', 'diego-rosales', 'cristina-coutino', 'ludwing-ixcayau',
  'victor-marroquin', 'marvin-mazariegos', 'jossemar-cordero', 'kenneth-martinez', 'oscar-barajas',
  'julio-morales', 'rocio-magana', 'cristian-lavarreda'
);
```

Si sale alguna que no es de esa persona, cambiale el handle antes de seguir.
