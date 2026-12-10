-- Red de builders, entrega 1: cuentas, perfiles y proyectos propios.
-- Se construye sobre 20261203120000_projects_builders.sql. Idempotente: se
-- puede aplicar dos veces seguidas sin error.
--
-- Esta parte agrega el esquema y las lecturas. Las escrituras de la persona
-- con sesión pasan por funciones `security definer` (más abajo, entrega 1,
-- tarea 3); anon y authenticated no tienen permisos de escritura en ninguna
-- tabla.
--
-- `projects.categories`, su constraint y `public.submit_project` se quedan
-- mientras el formulario anónimo siga vivo; los retira una migración posterior.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to postgres, service_role;

-- ---------------------------------------------------------------------------
-- Helpers puros (los usan las constraints)
-- ---------------------------------------------------------------------------

-- La lista de temas (igual que src/lib/topics.ts) vive solo aquí en SQL.
-- Sin repetidos ni nulos.
create or replace function private.topics_valid(p_topics text[], p_min integer, p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select cardinality(p_topics) between p_min and p_max
    and p_topics <@ array[
      'robots', 'agentes', 'producto', 'infraestructura', 'educacion',
      'startups', 'lenguas-mayas', 'agro', 'salud', 'pymes'
    ]::text[]
    and cardinality(p_topics) = (select count(distinct t) from unnest(p_topics) as u(t));
$$;

create or replace function private.text_items_fit(p_items text[], p_max integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(x is not null and char_length(x) between 1 and p_max), true)
  from unnest(p_items) as t(x);
$$;

-- Mapeo de las categorías viejas a temas, en orden, sin repetir, máximo 3
-- (igual que categoriesToTopics en src/lib/topics.ts).
create or replace function private.categories_to_topics(p_categories text[])
returns text[]
language sql
immutable
set search_path = ''
as $$
  select coalesce((array_agg(topic order by first_seen))[1:3], '{}'::text[])
  from (
    select m.topic, min(c.ord * 10 + m.sub) as first_seen
    from unnest(p_categories) with ordinality as c(category, ord)
    cross join lateral unnest(
      case c.category
        when 'lenguas-mayas' then array['lenguas-mayas']
        when 'rural-agricola' then array['agro']
        when 'pymes' then array['pymes']
        when 'salud-educacion' then array['salud', 'educacion']
        else array[]::text[]
      end
    ) with ordinality as m(topic, sub)
    group by m.topic
  ) as t;
$$;

-- ---------------------------------------------------------------------------
-- builders: temas, libros, lugar fijo en la constelación, actividad, speaker
-- ---------------------------------------------------------------------------

alter table public.builders
  add column if not exists topics text[] not null default '{}'
    constraint builders_topics_valid check (private.topics_valid(topics, 0, 3)),
  add column if not exists books text[] not null default '{}'
    constraint builders_books_valid check (cardinality(books) <= 5 and private.text_items_fit(books, 80)),
  -- null = no fijo; 1–24 = lugar fijo en la constelación. Solo un organizador lo cambia.
  add column if not exists pinned_rank smallint
    constraint builders_pinned_rank_range check (pinned_rank between 1 and 24)
    constraint builders_pinned_rank_key unique,
  add column if not exists last_active_at timestamptz not null default now(),
  -- speakerSlug del nombre como aparece en Luma. Lo pone un organizador.
  add column if not exists speaker_key text
    constraint builders_speaker_key_key unique
    constraint builders_speaker_key_format check (speaker_key ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$');

-- ---------------------------------------------------------------------------
-- projects: temas y autor
-- ---------------------------------------------------------------------------

alter table public.projects
  add column if not exists topics text[] not null default '{}',
  add column if not exists created_by uuid
    constraint projects_created_by_fkey references public.builders (id) on delete set null;

create index if not exists projects_created_by_idx on public.projects (created_by);

-- Temas desde las categorías viejas (solo filas que cambian).
update public.projects
  set topics = private.categories_to_topics(categories)
  where cardinality(topics) = 0
    and cardinality(private.categories_to_topics(categories)) > 0;

-- Autor = el builder en position 0.
update public.projects p
  set created_by = pb.builder_id
  from public.project_builders pb
  where pb.project_id = p.id
    and pb.position = 0
    and p.created_by is null;

-- 0–3 temas de la lista; al menos 1 si está publicado. Se agrega NOT VALID
-- para que la migración nunca falle por un proyecto publicado que solo tenía
-- `otro` (queda sin temas): la constraint aplica a toda escritura nueva y se
-- valida en cuanto no queden filas que la violen (al volver a aplicar).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'projects_topics_valid' and conrelid = 'public.projects'::regclass
  ) then
    alter table public.projects
      add constraint projects_topics_valid
      check (private.topics_valid(topics, case when status = 'published' then 1 else 0 end, 3))
      not valid;
  end if;

  if exists (
    select 1 from pg_constraint
    where conname = 'projects_topics_valid' and conrelid = 'public.projects'::regclass and not convalidated
  ) and not exists (
    select 1 from public.projects
    where not private.topics_valid(topics, case when status = 'published' then 1 else 0 end, 3)
  ) then
    alter table public.projects validate constraint projects_topics_valid;
  end if;
end $$;

-- Mientras public.submit_project (formulario anónimo) siga escribiendo solo
-- `categories`, cada proyecto nuevo sin temas los recibe del mapeo. Se retira
-- junto con `categories`.
create or replace function private.projects_topics_from_categories()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if cardinality(new.topics) = 0 and cardinality(new.categories) > 0 then
    new.topics := private.categories_to_topics(new.categories);
  end if;
  return new;
end;
$$;

drop trigger if exists projects_topics_from_categories on public.projects;
create trigger projects_topics_from_categories
  before insert on public.projects
  for each row execute function private.projects_topics_from_categories();

-- ---------------------------------------------------------------------------
-- project_builders: invitación
-- ---------------------------------------------------------------------------

alter table public.project_builders
  add column if not exists status text not null default 'accepted'
    constraint project_builders_status_valid check (status in ('invited', 'accepted')),
  -- Quién mandó la invitación (lo muestra my_invites). null en los vínculos
  -- viejos y si esa persona borró su cuenta.
  -- Sin llave foránea a propósito: dos FK entre project_builders y builders
  -- vuelven ambiguos los embeds de PostgREST (PGRST201). La integridad la
  -- mantiene delete_my_profile, que pone invited_by en null al borrar la cuenta.
  add column if not exists invited_by uuid;

-- Corrige las bases que ya corrieron la versión anterior con la FK.
alter table public.project_builders drop constraint if exists project_builders_invited_by_fkey;

-- ---------------------------------------------------------------------------
-- Tablas públicas nuevas
-- ---------------------------------------------------------------------------

-- "¿Qué buscás?" de un proyecto.
create table if not exists public.project_needs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  title text not null,
  detail text,
  status text not null default 'open',
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  constraint project_needs_title_len check (char_length(title) between 3 and 80),
  constraint project_needs_detail_len check (detail is null or char_length(detail) <= 200),
  constraint project_needs_status_valid check (status in ('open', 'resolved'))
);

create index if not exists project_needs_project_idx
  on public.project_needs (project_id, position);

-- Paso por la comunidad. `event` lo carga un organizador; `project` lo crea
-- un trigger al publicar un proyecto. La unicidad deja que la carga y el
-- trigger usen `on conflict do nothing` sin duplicar.
create table if not exists public.builder_milestones (
  id uuid primary key default gen_random_uuid(),
  builder_id uuid not null references public.builders (id) on delete cascade,
  happened_on date not null,
  label text not null,
  url text,
  source text not null,
  constraint builder_milestones_label_len check (char_length(label) between 3 and 120),
  constraint builder_milestones_url_https check (url is null or (url ~ '^https://[^[:space:]]+$' and char_length(url) <= 300)),
  constraint builder_milestones_source_valid check (source in ('event', 'project')),
  constraint builder_milestones_unique unique (builder_id, happened_on, label)
);

-- Grabaciones de Builders en vivo, por fecha de la charla (YYYY-MM-DD).
create table if not exists public.talk_recordings (
  date_key text primary key,
  youtube_url text not null,
  constraint talk_recordings_date_key_format check (date_key ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  constraint talk_recordings_youtube_url check (
    youtube_url ~ '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/[^[:space:]]+$' and char_length(youtube_url) <= 300
  )
);

-- ---------------------------------------------------------------------------
-- Tablas privadas nuevas (nunca expuestas)
-- ---------------------------------------------------------------------------

create table if not exists private.builder_contacts (
  builder_id uuid primary key references public.builders (id) on delete cascade,
  email text not null,
  whatsapp text,
  linkedin_url text,
  share_email boolean not null default true,
  share_whatsapp boolean not null default false,
  share_linkedin boolean not null default false,
  notify_offers boolean not null default true,
  notify_comments boolean not null default true,
  notify_invites boolean not null default true,
  constraint builder_contacts_email_len check (char_length(email) between 3 and 254),
  constraint builder_contacts_whatsapp_len check (whatsapp is null or char_length(whatsapp) between 6 and 30),
  constraint builder_contacts_linkedin_https check (
    linkedin_url is null or (linkedin_url ~ '^https://[^[:space:]]+$' and char_length(linkedin_url) <= 300)
  ),
  constraint builder_contacts_share_one check (share_email or share_whatsapp or share_linkedin)
);

-- Correos que pueden reclamar un perfil sin cuenta. Se comparan sin
-- distinguir mayúsculas.
create table if not exists private.builder_claims (
  builder_id uuid not null references public.builders (id) on delete cascade,
  email text not null,
  primary key (builder_id, email),
  constraint builder_claims_email_len check (char_length(email) between 3 and 254)
);

create index if not exists builder_claims_email_idx
  on private.builder_claims (lower(email));

-- Los correos de claims se guardan en minúsculas (se comparan con el de la
-- cuenta en minúsculas). NOT VALID + validar cuando no haya filas que la
-- violen, para que la migración nunca falle por datos cargados a mano.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'builder_claims_email_lower' and conrelid = 'private.builder_claims'::regclass
  ) then
    alter table private.builder_claims
      add constraint builder_claims_email_lower check (email = lower(email)) not valid;
  end if;

  if exists (
    select 1 from pg_constraint
    where conname = 'builder_claims_email_lower' and conrelid = 'private.builder_claims'::regclass and not convalidated
  ) and not exists (
    select 1 from private.builder_claims where email <> lower(email)
  ) then
    alter table private.builder_claims validate constraint builder_claims_email_lower;
  end if;
end $$;

create table if not exists private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- RLS y permisos
-- ---------------------------------------------------------------------------

alter table public.project_needs enable row level security;
alter table public.project_needs force row level security;
alter table public.builder_milestones enable row level security;
alter table public.builder_milestones force row level security;
alter table public.talk_recordings enable row level security;
alter table public.talk_recordings force row level security;
alter table private.builder_contacts enable row level security;
alter table private.builder_contacts force row level security;
alter table private.builder_claims enable row level security;
alter table private.builder_claims force row level security;
alter table private.admins enable row level security;
alter table private.admins force row level security;

revoke all on table public.project_needs from public, anon, authenticated;
revoke all on table public.builder_milestones from public, anon, authenticated;
revoke all on table public.talk_recordings from public, anon, authenticated;
revoke all on table private.builder_contacts from public, anon, authenticated;
revoke all on table private.builder_claims from public, anon, authenticated;
revoke all on table private.admins from public, anon, authenticated;

-- auth_user_id sigue sin exponerse: lectura por columnas.
grant select (
  id, handle, display_name, headline, location, bio, avatar_path, links, status, created_at,
  topics, books, pinned_rank, last_active_at, speaker_key
) on table public.builders to anon, authenticated;
grant select on table public.project_needs to anon, authenticated;
grant select on table public.builder_milestones to anon, authenticated;
grant select on table public.talk_recordings to anon, authenticated;

-- ---------------------------------------------------------------------------
-- La persona con sesión
-- ---------------------------------------------------------------------------

-- Builder de la cuenta con sesión (null si no tiene o no hay sesión).
create or replace function private.current_builder_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select b.id from public.builders b where b.auth_user_id = (select auth.uid());
$$;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.admins a where a.user_id = (select auth.uid()));
$$;

-- ¿La persona con sesión es miembro `accepted` del proyecto? Es security
-- definer para que las políticas de projects y project_builders no se
-- consulten entre sí (recursión de RLS).
create or replace function private.is_project_member(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_builders pb
    join public.builders b on b.id = pb.builder_id
    where pb.project_id = p_project_id
      and pb.status = 'accepted'
      and b.auth_user_id = (select auth.uid())
  );
$$;

revoke all on function private.current_builder_id() from public, anon, authenticated;
revoke all on function private.is_admin() from public, anon, authenticated;
revoke all on function private.is_project_member(uuid) from public, anon, authenticated;
grant execute on function private.current_builder_id() to authenticated, service_role;
grant execute on function private.is_admin() to authenticated, service_role;
grant execute on function private.is_project_member(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Políticas de lectura
-- ---------------------------------------------------------------------------

-- builders: published para todos (ya existe); la persona lee su propia fila
-- aunque esté pending.
drop policy if exists builders_own_read on public.builders;
create policy builders_own_read
  on public.builders
  for select
  to authenticated
  using (id = (select private.current_builder_id()));

-- projects: published para todos (ya existe); los miembros leen el suyo
-- aunque esté pending.
drop policy if exists projects_member_read on public.projects;
create policy projects_member_read
  on public.projects
  for select
  to authenticated
  using (private.is_project_member(id));

-- project_builders: en público solo los aceptados de proyectos y builders
-- publicados; los miembros ven todo el equipo (invitaciones incluidas).
drop policy if exists project_builders_public_read on public.project_builders;
create policy project_builders_public_read
  on public.project_builders
  for select
  to anon, authenticated
  using (
    status = 'accepted'
    and exists (
      select 1 from public.projects p
      where p.id = project_builders.project_id and p.status = 'published'
    )
    and exists (
      select 1 from public.builders b
      where b.id = project_builders.builder_id and b.status = 'published'
    )
  );

drop policy if exists project_builders_member_read on public.project_builders;
create policy project_builders_member_read
  on public.project_builders
  for select
  to authenticated
  using (private.is_project_member(project_id));

drop policy if exists project_needs_public_read on public.project_needs;
create policy project_needs_public_read
  on public.project_needs
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_needs.project_id and p.status = 'published'
    )
  );

drop policy if exists project_needs_member_read on public.project_needs;
create policy project_needs_member_read
  on public.project_needs
  for select
  to authenticated
  using (private.is_project_member(project_id));

drop policy if exists builder_milestones_public_read on public.builder_milestones;
create policy builder_milestones_public_read
  on public.builder_milestones
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.builders b
      where b.id = builder_milestones.builder_id and b.status = 'published'
    )
  );

drop policy if exists talk_recordings_public_read on public.talk_recordings;
create policy talk_recordings_public_read
  on public.talk_recordings
  for select
  to anon, authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- Storage: cada persona escribe solo en <auth.uid()>/ de los buckets de la red
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('builder-avatars', 'builder-avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists red_media_insert_own on storage.objects;
create policy red_media_insert_own
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id in ('builder-avatars', 'project-covers')
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists red_media_update_own on storage.objects;
create policy red_media_update_own
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id in ('builder-avatars', 'project-covers')
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  )
  with check (
    bucket_id in ('builder-avatars', 'project-covers')
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

drop policy if exists red_media_delete_own on storage.objects;
create policy red_media_delete_own
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id in ('builder-avatars', 'project-covers')
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- La API de Storage necesita leer el objeto para reemplazarlo o borrarlo.
-- Solo los de su carpeta (los buckets son públicos para descargar).
drop policy if exists red_media_select_own on storage.objects;
create policy red_media_select_own
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id in ('builder-avatars', 'project-covers')
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- ---------------------------------------------------------------------------
-- Datos del formulario anónimo
-- ---------------------------------------------------------------------------

-- Los builders sin cuenta que dejó el formulario se quedan con su status.
-- Solo quien envió (el builder en position 0) se puede reclamar con el correo
-- de contacto del envío, y solo si es un correo: el contacto es suyo, y a los
-- demás del equipo los escribió esa persona sin que nadie lo verificara.
insert into private.builder_claims (builder_id, email)
select pb.builder_id, lower(trim(s.contact))
from private.project_submissions s
join public.project_builders pb on pb.project_id = s.project_id and pb.position = 0
join public.builders b on b.id = pb.builder_id
where b.auth_user_id is null
  and trim(s.contact) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
on conflict do nothing;

-- ===========================================================================
-- Escrituras de la persona con sesión (entrega 1, tarea 3)
-- ===========================================================================
--
-- Todas son `security definer` con `search_path = ''`, las ejecuta solo
-- `authenticated` y validan contra auth.uid(). Errores (mensaje y SQLSTATE):
--   VALIDATION 22023 · FORBIDDEN 42501 · RATE_LIMIT P0001 · CONFLICT 23505
-- Nunca devuelven correos ni contactos de otra persona.

-- ---------------------------------------------------------------------------
-- Helpers de validación (privados; los usan las funciones de abajo)
-- ---------------------------------------------------------------------------

create or replace function private.fail(p_code text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  case p_code
    when 'VALIDATION' then raise exception 'VALIDATION' using errcode = '22023';
    when 'FORBIDDEN' then raise exception 'FORBIDDEN' using errcode = '42501';
    when 'RATE_LIMIT' then raise exception 'RATE_LIMIT' using errcode = 'P0001';
    when 'CONFLICT' then raise exception 'CONFLICT' using errcode = '23505';
    else raise exception 'unknown error code %', p_code;
  end case;
end;
$$;

-- Texto opcional de una línea: espacios colapsados, vacío = null, máximo p_max.
create or replace function private.clean_short(p_value text, p_max integer)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := private.clean_text(p_value);
begin
  if v is not null and char_length(v) > p_max then
    perform private.fail('VALIDATION');
  end if;
  return v;
end;
$$;

-- Texto opcional largo (conserva saltos de línea): recortado, vacío = null.
create or replace function private.clean_long(p_value text, p_max integer)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := nullif(trim(coalesce(p_value, '')), '');
begin
  if v is not null and char_length(v) > p_max then
    perform private.fail('VALIDATION');
  end if;
  return v;
end;
$$;

create or replace function private.json_bool(p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(p_value) is distinct from 'boolean' then
    perform private.fail('VALIDATION');
  end if;
  return p_value::boolean;
end;
$$;

-- Lista de temas: arreglo de textos exactos de la lista, sin repetir.
create or replace function private.clean_topics(p_value jsonb, p_min integer, p_max integer)
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text[] := '{}';
begin
  if p_value is not null and jsonb_typeof(p_value) <> 'null' then
    if jsonb_typeof(p_value) <> 'array'
       or exists (select 1 from jsonb_array_elements(p_value) as e(x) where jsonb_typeof(x) <> 'string') then
      perform private.fail('VALIDATION');
    end if;
    v := array(select x from jsonb_array_elements_text(p_value) with ordinality as e(x, i) order by i);
  end if;
  if not private.topics_valid(v, p_min, p_max) then
    perform private.fail('VALIDATION');
  end if;
  return v;
end;
$$;

-- Libros: hasta 5, de 1 a 80 caracteres, sin repetir (sin distinguir mayúsculas).
create or replace function private.clean_books(p_value jsonb)
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_out text[] := '{}';
  v_item text;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return v_out;
  end if;
  if jsonb_typeof(p_value) <> 'array'
     or exists (select 1 from jsonb_array_elements(p_value) as e(x) where jsonb_typeof(x) <> 'string') then
    perform private.fail('VALIDATION');
  end if;
  for v_item in select private.clean_text(x) from jsonb_array_elements_text(p_value) with ordinality as e(x, i) order by i
  loop
    continue when v_item is null;
    if char_length(v_item) > 80 then
      perform private.fail('VALIDATION');
    end if;
    if not exists (select 1 from unnest(v_out) as o(x) where lower(o.x) = lower(v_item)) then
      v_out := v_out || v_item;
    end if;
  end loop;
  if cardinality(v_out) > 5 then
    perform private.fail('VALIDATION');
  end if;
  return v_out;
end;
$$;

-- Links del perfil: las mismas llaves que el formulario anónimo; https.
create or replace function private.clean_links(p_value jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_out jsonb := '{}'::jsonb;
  v_key text;
  v_val jsonb;
  v_url text;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return v_out;
  end if;
  if jsonb_typeof(p_value) <> 'object' then
    perform private.fail('VALIDATION');
  end if;
  for v_key, v_val in select key, value from jsonb_each(p_value)
  loop
    if v_key not in ('github', 'linkedin', 'website', 'x', 'instagram')
       or jsonb_typeof(v_val) not in ('string', 'null') then
      perform private.fail('VALIDATION');
    end if;
    v_url := private.clean_url(v_val #>> '{}');
    if v_url is not null then
      v_out := v_out || jsonb_build_object(v_key, v_url);
    end if;
  end loop;
  return v_out;
end;
$$;

create or replace function private.clean_handle(p_value text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := lower(trim(coalesce(p_value, '')));
begin
  if v !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'
     or v in ('entrar', 'salir', 'perfil', 'bienvenida', 'nuevo', 'editar', 'admin', 'api', 'auth', 'builders', 'proyectos') then
    perform private.fail('VALIDATION');
  end if;
  return v;
end;
$$;

-- Ruta de una foto subida por la persona: <auth.uid()>/<archivo> en su
-- carpeta, o el valor que ya tenía (p. ej. un archivo de public/ cargado por
-- un organizador). Vacío = null.
create or replace function private.clean_media_path(p_value text, p_current text)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v text := nullif(trim(coalesce(p_value, '')), '');
  v_uid uuid := (select auth.uid());
begin
  if v is null or v = p_current then
    return v;
  end if;
  if v_uid is null
     or v !~ ('^' || v_uid::text || '/[A-Za-z0-9][A-Za-z0-9._-]{0,99}$')
     or v ~ '\.\.' then
    perform private.fail('VALIDATION');
  end if;
  return v;
end;
$$;

create or replace function private.clean_whatsapp(p_value text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := private.clean_text(p_value);
begin
  if v is not null and v !~ '^\+?[0-9][0-9 ()-]{4,28}[0-9]$' then
    perform private.fail('VALIDATION');
  end if;
  return v;
end;
$$;

-- Builder de la sesión, bloqueado para escribir. FORBIDDEN si no tiene.
create or replace function private.my_builder()
returns public.builders
language plpgsql
volatile
set search_path = ''
as $$
declare
  v public.builders;
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    perform private.fail('FORBIDDEN');
  end if;
  select * into v from public.builders b where b.auth_user_id = v_uid for update;
  if not found then
    perform private.fail('FORBIDDEN');
  end if;
  return v;
end;
$$;

-- Proyecto por slug donde la sesión es miembro `accepted` (bloqueado).
-- FORBIDDEN si no existe o no es miembro (no se distingue, para no revelar
-- proyectos pending).
create or replace function private.my_project_id(p_slug text)
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select p.id into v_id
  from public.projects p
  where p.slug = p_slug
    and exists (
      select 1 from public.project_builders pb
      join public.builders b on b.id = pb.builder_id
      where pb.project_id = p.id and pb.status = 'accepted' and b.auth_user_id = (select auth.uid())
    )
  for update of p;
  if v_id is null then
    perform private.fail('FORBIDDEN');
  end if;
  return v_id;
end;
$$;

-- Crea la fila de contactos con el correo de la cuenta si no existe.
create or replace function private.ensure_contacts(p_builder_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  insert into private.builder_contacts (builder_id, email)
  select p_builder_id, lower(trim(u.email))
  from auth.users u
  where u.id = (select auth.uid())
    and char_length(trim(coalesce(u.email, ''))) between 3 and 254
  on conflict (builder_id) do nothing;
$$;

-- Aplica a los contactos de la persona las llaves presentes en p. El correo
-- no se cambia (es el de la cuenta).
create or replace function private.apply_contacts(p_builder_id uuid, p jsonb)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  c private.builder_contacts;
begin
  if jsonb_typeof(p) is distinct from 'object' then
    perform private.fail('VALIDATION');
  end if;
  perform private.ensure_contacts(p_builder_id);
  select * into c from private.builder_contacts where builder_id = p_builder_id for update;
  if not found then
    perform private.fail('VALIDATION');
  end if;

  if p ? 'whatsapp' then c.whatsapp := private.clean_whatsapp(p ->> 'whatsapp'); end if;
  if p ? 'linkedin_url' then c.linkedin_url := private.clean_url(p ->> 'linkedin_url'); end if;
  if p ? 'share_email' then c.share_email := private.json_bool(p -> 'share_email'); end if;
  if p ? 'share_whatsapp' then c.share_whatsapp := private.json_bool(p -> 'share_whatsapp'); end if;
  if p ? 'share_linkedin' then c.share_linkedin := private.json_bool(p -> 'share_linkedin'); end if;
  if p ? 'notify_offers' then c.notify_offers := private.json_bool(p -> 'notify_offers'); end if;
  if p ? 'notify_comments' then c.notify_comments := private.json_bool(p -> 'notify_comments'); end if;
  if p ? 'notify_invites' then c.notify_invites := private.json_bool(p -> 'notify_invites'); end if;

  -- Al menos un medio compartido, y solo los que existen.
  if not (c.share_email or c.share_whatsapp or c.share_linkedin)
     or (c.share_whatsapp and c.whatsapp is null)
     or (c.share_linkedin and c.linkedin_url is null) then
    perform private.fail('VALIDATION');
  end if;

  update private.builder_contacts set
    whatsapp = c.whatsapp,
    linkedin_url = c.linkedin_url,
    share_email = c.share_email,
    share_whatsapp = c.share_whatsapp,
    share_linkedin = c.share_linkedin,
    notify_offers = c.notify_offers,
    notify_comments = c.notify_comments,
    notify_invites = c.notify_invites
  where builder_id = p_builder_id;
end;
$$;

-- Aplica a un proyecto las llaves presentes en p y valida el resultado
-- completo. Nunca toca status, featured, slug, created_by ni edition_slug.
create or replace function private.merge_project(p jsonb, p_current public.projects)
returns public.projects
language plpgsql
stable
set search_path = ''
as $$
declare
  v public.projects := p_current;
begin
  if jsonb_typeof(p) is distinct from 'object' then
    perform private.fail('VALIDATION');
  end if;

  if p ? 'title' then v.title := private.clean_text(p ->> 'title'); end if;
  if p ? 'one_liner' then v.one_liner := private.clean_text(p ->> 'one_liner'); end if;
  if p ? 'problem' then v.problem := nullif(trim(coalesce(p ->> 'problem', '')), ''); end if;
  if p ? 'stage' then
    begin
      v.stage := (p ->> 'stage')::public.project_stage;
    exception when invalid_text_representation then
      perform private.fail('VALIDATION');
    end;
  end if;
  if p ? 'topics' then v.topics := private.clean_topics(p -> 'topics', 1, 3); end if;
  if p ? 'models' then v.models := private.clean_list(p -> 'models'); end if;
  if p ? 'stack' then v.stack := private.clean_list(p -> 'stack'); end if;
  if p ? 'repo_url' then v.repo_url := private.clean_url(p ->> 'repo_url'); end if;
  if p ? 'demo_url' then v.demo_url := private.clean_url(p ->> 'demo_url'); end if;
  if p ? 'video_url' then v.video_url := private.clean_url(p ->> 'video_url'); end if;
  if p ? 'press_url' then v.press_url := private.clean_url(p ->> 'press_url'); end if;
  if p ? 'cover_path' then v.cover_path := private.clean_media_path(p ->> 'cover_path', p_current.cover_path); end if;

  if v.title is null or char_length(v.title) not between 2 and 80
     or v.one_liner is null or char_length(v.one_liner) > 120
     or v.problem is null or char_length(v.problem) not between 20 and 800
     or v.stage is null
     or not private.topics_valid(coalesce(v.topics, '{}'), 1, 3)
     or coalesce(v.repo_url, v.demo_url, v.video_url, v.press_url) is null
     or (v.video_url is not null and v.video_url !~ '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/') then
    perform private.fail('VALIDATION');
  end if;
  v.models := coalesce(v.models, '{}');
  v.stack := coalesce(v.stack, '{}');
  return v;
end;
$$;

-- Reemplaza las búsquedas de un proyecto. Cada elemento: {id?, title,
-- detail?, status?}. Con `id` (de este proyecto) se conserva la fila; sin
-- `id` se crea; las que no vienen se borran. Máximo 5 abiertas.
create or replace function private.replace_project_needs(p_project_id uuid, p_needs jsonb)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_item jsonb;
  v_ids uuid[] := '{}';
  v_titles text[] := '{}';
  v_details text[] := '{}';
  v_statuses text[] := '{}';
  v_id uuid;
  v_title text;
  v_status text;
  v_open integer := 0;
  i integer;
begin
  if jsonb_typeof(p_needs) is distinct from 'array' or jsonb_array_length(p_needs) > 20 then
    perform private.fail('VALIDATION');
  end if;

  for v_item in select x from jsonb_array_elements(p_needs) with ordinality as e(x, n) order by n
  loop
    if jsonb_typeof(v_item) <> 'object' then
      perform private.fail('VALIDATION');
    end if;

    v_id := null;
    if jsonb_typeof(v_item -> 'id') = 'string' then
      begin
        v_id := (v_item ->> 'id')::uuid;
      exception when invalid_text_representation then
        perform private.fail('VALIDATION');
      end;
      if v_id = any (v_ids)
         or not exists (select 1 from public.project_needs n where n.id = v_id and n.project_id = p_project_id) then
        perform private.fail('VALIDATION');
      end if;
    elsif v_item ? 'id' and jsonb_typeof(v_item -> 'id') <> 'null' then
      perform private.fail('VALIDATION');
    end if;

    v_title := private.clean_text(v_item ->> 'title');
    if v_title is null or char_length(v_title) not between 3 and 80 then
      perform private.fail('VALIDATION');
    end if;
    v_status := coalesce(v_item ->> 'status', 'open');
    if v_status not in ('open', 'resolved') then
      perform private.fail('VALIDATION');
    end if;
    if v_status = 'open' then
      v_open := v_open + 1;
    end if;

    v_ids := v_ids || v_id;
    v_titles := v_titles || v_title;
    v_details := v_details || private.clean_short(v_item ->> 'detail', 200);
    v_statuses := v_statuses || v_status;
  end loop;

  if v_open > 5 then
    perform private.fail('VALIDATION');
  end if;

  delete from public.project_needs n
  where n.project_id = p_project_id
    and not exists (select 1 from unnest(v_ids) as k(id) where k.id = n.id);

  for i in 1 .. coalesce(cardinality(v_ids), 0)
  loop
    if v_ids[i] is null then
      insert into public.project_needs (project_id, title, detail, status, position)
      values (p_project_id, v_titles[i], v_details[i], v_statuses[i], i - 1);
    else
      update public.project_needs
        set title = v_titles[i], detail = v_details[i], status = v_statuses[i], position = i - 1
        where id = v_ids[i];
    end if;
  end loop;
end;
$$;

revoke all on function private.fail(text) from public, anon, authenticated;
revoke all on function private.clean_short(text, integer) from public, anon, authenticated;
revoke all on function private.clean_long(text, integer) from public, anon, authenticated;
revoke all on function private.json_bool(jsonb) from public, anon, authenticated;
revoke all on function private.clean_topics(jsonb, integer, integer) from public, anon, authenticated;
revoke all on function private.clean_books(jsonb) from public, anon, authenticated;
revoke all on function private.clean_links(jsonb) from public, anon, authenticated;
revoke all on function private.clean_handle(text) from public, anon, authenticated;
revoke all on function private.clean_media_path(text, text) from public, anon, authenticated;
revoke all on function private.clean_whatsapp(text) from public, anon, authenticated;
revoke all on function private.my_builder() from public, anon, authenticated;
revoke all on function private.my_project_id(text) from public, anon, authenticated;
revoke all on function private.ensure_contacts(uuid) from public, anon, authenticated;
revoke all on function private.apply_contacts(uuid, jsonb) from public, anon, authenticated;
revoke all on function private.merge_project(jsonb, public.projects) from public, anon, authenticated;
revoke all on function private.replace_project_needs(uuid, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Perfil
-- ---------------------------------------------------------------------------

-- Al entrar: devuelve el builder de la cuenta; si no tiene y el correo está
-- confirmado, liga el perfil sin cuenta más antiguo cuyo claim coincide con
-- el correo; si no, crea uno `pending` con handle temporal u-xxxxxxxx.
create or replace function public.link_or_create_profile()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_confirmed boolean;
  v_builder public.builders;
  v_name text;
  v_handle text;
begin
  if v_uid is null then
    perform private.fail('FORBIDDEN');
  end if;
  perform pg_advisory_xact_lock(hashtext('link_or_create_profile:' || v_uid::text));

  select * into v_builder from public.builders b where b.auth_user_id = v_uid;
  if found then
    return jsonb_build_object('handle', v_builder.handle, 'status', v_builder.status);
  end if;

  select lower(trim(u.email)), u.email_confirmed_at is not null
    into v_email, v_confirmed
    from auth.users u where u.id = v_uid;
  if v_email is null or char_length(v_email) not between 3 and 254 then
    perform private.fail('VALIDATION');
  end if;

  -- Solo un correo confirmado reclama un perfil; sin confirmar, perfil nuevo.
  select * into v_builder
  from public.builders b
  where v_confirmed
    and b.auth_user_id is null
    and exists (select 1 from private.builder_claims c where c.builder_id = b.id and c.email = v_email)
  order by b.created_at, b.id
  limit 1
  for update;

  if found then
    update public.builders set auth_user_id = v_uid where id = v_builder.id
      returning * into v_builder;
  else
    v_name := left(private.clean_text(split_part(v_email, '@', 1)), 80);
    if v_name is null or char_length(v_name) < 2 then
      v_name := 'Builder';
    end if;
    loop
      v_handle := 'u-' || left(replace(gen_random_uuid()::text, '-', ''), 8);
      exit when not exists (select 1 from public.builders where handle = v_handle);
    end loop;
    insert into public.builders (handle, display_name, status, auth_user_id)
    values (v_handle, v_name, 'pending', v_uid)
    returning * into v_builder;
  end if;

  insert into private.builder_contacts (builder_id, email)
  values (v_builder.id, v_email)
  on conflict (builder_id) do nothing;

  return jsonb_build_object('handle', v_builder.handle, 'status', v_builder.status);
end;
$$;

-- /bienvenida: termina un perfil `pending` (elige handle, foto obligatoria) y
-- lo publica.
create or replace function public.complete_onboarding(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_builder();
  v_name text;
  v_handle text;
  v_avatar text;
begin
  if v_b.status <> 'pending' then
    perform private.fail('FORBIDDEN');
  end if;
  if jsonb_typeof(p) is distinct from 'object' then
    perform private.fail('VALIDATION');
  end if;

  v_name := private.clean_text(p ->> 'display_name');
  if v_name is null or char_length(v_name) not between 2 and 80 then
    perform private.fail('VALIDATION');
  end if;
  v_handle := private.clean_handle(p ->> 'handle');
  v_avatar := private.clean_media_path(p ->> 'avatar_path', v_b.avatar_path);
  if v_avatar is null then
    perform private.fail('VALIDATION');
  end if;

  if p ? 'contacts' then
    perform private.apply_contacts(v_b.id, p -> 'contacts');
  else
    perform private.ensure_contacts(v_b.id);
  end if;

  if exists (select 1 from public.builders where handle = v_handle and id <> v_b.id) then
    perform private.fail('CONFLICT');
  end if;

  begin
    update public.builders set
      display_name = v_name,
      handle = v_handle,
      headline = private.clean_short(p ->> 'headline', 80),
      location = private.clean_short(p ->> 'location', 60),
      topics = private.clean_topics(p -> 'topics', 0, 3),
      avatar_path = v_avatar,
      status = 'published',
      last_active_at = now()
    where id = v_b.id;
  exception when unique_violation then
    perform private.fail('CONFLICT');
  end;

  return jsonb_build_object('handle', v_handle);
end;
$$;

-- /perfil: cambia las llaves presentes. Nunca handle, status, pinned_rank,
-- speaker_key ni auth_user_id.
create or replace function public.update_my_profile(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.builders := private.my_builder();
begin
  if jsonb_typeof(p) is distinct from 'object' then
    perform private.fail('VALIDATION');
  end if;

  if p ? 'display_name' then
    v.display_name := private.clean_text(p ->> 'display_name');
    if v.display_name is null or char_length(v.display_name) not between 2 and 80 then
      perform private.fail('VALIDATION');
    end if;
  end if;
  if p ? 'headline' then v.headline := private.clean_short(p ->> 'headline', 80); end if;
  if p ? 'location' then v.location := private.clean_short(p ->> 'location', 60); end if;
  if p ? 'bio' then v.bio := private.clean_long(p ->> 'bio', 280); end if;
  if p ? 'topics' then v.topics := private.clean_topics(p -> 'topics', 0, 3); end if;
  if p ? 'books' then v.books := private.clean_books(p -> 'books'); end if;
  if p ? 'links' then v.links := private.clean_links(p -> 'links'); end if;
  if p ? 'avatar_path' then
    v.avatar_path := private.clean_media_path(p ->> 'avatar_path', v.avatar_path);
    if v.avatar_path is null then
      perform private.fail('VALIDATION');
    end if;
  end if;

  update public.builders set
    display_name = v.display_name,
    headline = v.headline,
    location = v.location,
    bio = v.bio,
    topics = v.topics,
    books = v.books,
    links = v.links,
    avatar_path = v.avatar_path,
    last_active_at = now()
  where id = v.id;
end;
$$;

-- Contactos y avisos de la propia persona (incluye su correo).
create or replace function public.get_my_settings()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_builder();
  v_out jsonb;
begin
  perform private.ensure_contacts(v_b.id);
  select jsonb_build_object(
    'email', c.email,
    'whatsapp', c.whatsapp,
    'linkedin_url', c.linkedin_url,
    'share_email', c.share_email,
    'share_whatsapp', c.share_whatsapp,
    'share_linkedin', c.share_linkedin,
    'notify_offers', c.notify_offers,
    'notify_comments', c.notify_comments,
    'notify_invites', c.notify_invites
  ) into v_out
  from private.builder_contacts c
  where c.builder_id = v_b.id;
  if v_out is null then
    perform private.fail('VALIDATION');
  end if;
  return v_out;
end;
$$;

create or replace function public.update_my_settings(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_builder();
begin
  perform private.apply_contacts(v_b.id, p);
end;
$$;

-- Borra la cuenta: builder, contactos, claims, hitos y vínculos a proyectos
-- (en cascada). Los proyectos que quedan sin miembros aceptados pasan a
-- `hidden`. El usuario de auth.users y las fotos los borra la app.
create or replace function public.delete_my_profile()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_builder();
  v_projects uuid[];
begin
  v_projects := array(
    select pb.project_id from public.project_builders pb
    where pb.builder_id = v_b.id and pb.status = 'accepted'
  );

  -- invited_by no tiene FK (ver arriba): se limpia a mano antes de borrar.
  update public.project_builders set invited_by = null where invited_by = v_b.id;

  delete from public.builders where id = v_b.id;

  update public.projects p set status = 'hidden'
  where p.id = any (v_projects)
    and p.status <> 'hidden'
    and not exists (
      select 1 from public.project_builders pb where pb.project_id = p.id and pb.status = 'accepted'
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- Proyectos
-- ---------------------------------------------------------------------------

-- Crea un proyecto de la persona (perfil `published`). Queda `published` si
-- ya tiene un proyecto publicado del que es autora; si no, `pending`. Máximo
-- 3 por día.
create or replace function public.create_project(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_builder();
  v_empty public.projects;
  v public.projects;
  v_base text;
  v_slug text;
  v_n integer := 1;
  v_id uuid;
  v_trusted boolean;
  v_status public.project_status := 'pending';
begin
  if v_b.status <> 'published' then
    perform private.fail('FORBIDDEN');
  end if;
  v := private.merge_project(p, v_empty);
  if p ? 'needs' and jsonb_typeof(p -> 'needs') is distinct from 'array' then
    perform private.fail('VALIDATION');
  end if;

  -- 3 proyectos nuevos por persona por día.
  perform pg_advisory_xact_lock(hashtext('create_project:' || v_b.id::text));
  if (select count(*) from public.projects
      where created_by = v_b.id and submitted_at > now() - interval '24 hours') >= 3 then
    perform private.fail('RATE_LIMIT');
  end if;

  -- Slug único (mismo candado que public.submit_project). `nuevo` es la ruta
  -- /proyectos/nuevo.
  perform pg_advisory_xact_lock(hashtext('submit_project:slug'));
  v_base := coalesce(private.slugify(v.title, 60), 'proyecto');
  v_slug := v_base;
  while v_slug in ('enviar', 'nuevo') or exists (select 1 from public.projects where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  v_trusted := exists (
    select 1 from public.projects where created_by = v_b.id and status = 'published'
  );

  -- `categories` sigue siendo obligatoria mientras viva el formulario anónimo.
  insert into public.projects (
    slug, title, one_liner, problem, stage, categories, topics, models, stack,
    repo_url, demo_url, video_url, press_url, cover_path, created_by, status
  ) values (
    v_slug, v.title, v.one_liner, v.problem, v.stage, '{otro}', v.topics, v.models, v.stack,
    v.repo_url, v.demo_url, v.video_url, v.press_url, v.cover_path, v_b.id, 'pending'
  )
  returning id into v_id;

  insert into public.project_builders (project_id, builder_id, position, status)
  values (v_id, v_b.id, 0, 'accepted');

  if p ? 'needs' then
    perform private.replace_project_needs(v_id, p -> 'needs');
  end if;

  update public.builders set last_active_at = now() where id = v_b.id;

  -- Se publica después de tener equipo, para que el trigger de publicación
  -- (hitos, published_at) lo vea igual que cuando publica un organizador.
  if v_trusted then
    update public.projects set status = 'published' where id = v_id;
    v_status := 'published';
  end if;

  return jsonb_build_object('slug', v_slug, 'status', v_status);
end;
$$;

-- Miembros `accepted` editan. No cambia status, featured, slug ni autor.
create or replace function public.update_project(p_slug text, p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := private.my_project_id(p_slug);
  v public.projects;
begin
  select * into v from public.projects where id = v_id;
  v := private.merge_project(p, v);

  update public.projects set
    title = v.title,
    one_liner = v.one_liner,
    problem = v.problem,
    stage = v.stage,
    topics = v.topics,
    models = v.models,
    stack = v.stack,
    repo_url = v.repo_url,
    demo_url = v.demo_url,
    video_url = v.video_url,
    press_url = v.press_url,
    cover_path = v.cover_path
  where id = v_id;

  update public.builders set last_active_at = now() where auth_user_id = (select auth.uid());
end;
$$;

create or replace function public.set_project_needs(p_slug text, p_needs jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := private.my_project_id(p_slug);
begin
  perform private.replace_project_needs(v_id, p_needs);
  update public.builders set last_active_at = now() where auth_user_id = (select auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------
-- Invitaciones
-- ---------------------------------------------------------------------------

-- Un miembro `accepted` invita por handle a un builder `published`. Equipo:
-- máximo 6 entre aceptados e invitados. Devuelve el id del builder invitado.
create or replace function public.invite_to_project(p_slug text, p_handle text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project_id uuid := private.my_project_id(p_slug);
  v_me uuid := private.current_builder_id();
  v_invitee public.builders;
begin
  select * into v_invitee from public.builders where handle = lower(trim(coalesce(p_handle, '')));
  if not found or v_invitee.status <> 'published' then
    perform private.fail('VALIDATION');
  end if;
  if exists (
    select 1 from public.project_builders where project_id = v_project_id and builder_id = v_invitee.id
  ) then
    perform private.fail('CONFLICT');
  end if;
  if (select count(*) from public.project_builders where project_id = v_project_id) >= 6 then
    perform private.fail('VALIDATION');
  end if;

  insert into public.project_builders (project_id, builder_id, position, status, invited_by)
  select v_project_id, v_invitee.id, coalesce(max(position) + 1, 0), 'invited', v_me
  from public.project_builders where project_id = v_project_id;

  return v_invitee.id;
end;
$$;

-- La persona invitada acepta (pasa a `accepted`) o rechaza (se borra la fila).
-- Solo en proyectos `pending` o `published`; en uno oculto o rechazado, FORBIDDEN.
create or replace function public.respond_to_invite(p_slug text, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_builder();
  v_project_id uuid;
begin
  if p_accept is null then
    perform private.fail('VALIDATION');
  end if;

  select pb.project_id into v_project_id
  from public.project_builders pb
  join public.projects p on p.id = pb.project_id
  where p.slug = p_slug and pb.builder_id = v_b.id and pb.status = 'invited'
    and p.status in ('pending', 'published')
  for update of pb;
  if v_project_id is null then
    perform private.fail('FORBIDDEN');
  end if;

  if p_accept then
    update public.project_builders set status = 'accepted'
      where project_id = v_project_id and builder_id = v_b.id;
    update public.builders set last_active_at = now() where id = v_b.id;
  else
    delete from public.project_builders
      where project_id = v_project_id and builder_id = v_b.id;
  end if;
end;
$$;

-- Invitaciones pendientes de la sesión (la persona invitada no las lee por
-- RLS). `invited_by` es el nombre de quien invitó (o del autor si ya no
-- está). Sin proyectos ocultos ni rechazados.
create or replace function public.my_invites()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'slug', p.slug,
        'title', p.title,
        'invited_by', coalesce(inv.display_name, author.display_name)
      )
      order by p.submitted_at desc, p.slug
    ),
    '[]'::jsonb
  )
  from public.project_builders pb
  join public.builders me on me.id = pb.builder_id and me.auth_user_id = (select auth.uid())
  join public.projects p on p.id = pb.project_id
  left join public.builders inv on inv.id = pb.invited_by
  left join public.builders author on author.id = p.created_by
  where pb.status = 'invited'
    and p.status in ('pending', 'published');
$$;

-- ---------------------------------------------------------------------------
-- Permisos de las funciones públicas: solo authenticated
-- ---------------------------------------------------------------------------

revoke all on function public.link_or_create_profile() from public, anon;
revoke all on function public.complete_onboarding(jsonb) from public, anon;
revoke all on function public.update_my_profile(jsonb) from public, anon;
revoke all on function public.get_my_settings() from public, anon;
revoke all on function public.update_my_settings(jsonb) from public, anon;
revoke all on function public.delete_my_profile() from public, anon;
revoke all on function public.create_project(jsonb) from public, anon;
revoke all on function public.update_project(text, jsonb) from public, anon;
revoke all on function public.set_project_needs(text, jsonb) from public, anon;
revoke all on function public.invite_to_project(text, text) from public, anon;
revoke all on function public.respond_to_invite(text, boolean) from public, anon;
revoke all on function public.my_invites() from public, anon;

grant execute on function public.link_or_create_profile() to authenticated;
grant execute on function public.complete_onboarding(jsonb) to authenticated;
grant execute on function public.update_my_profile(jsonb) to authenticated;
grant execute on function public.get_my_settings() to authenticated;
grant execute on function public.update_my_settings(jsonb) to authenticated;
grant execute on function public.delete_my_profile() to authenticated;
grant execute on function public.create_project(jsonb) to authenticated;
grant execute on function public.update_project(text, jsonb) to authenticated;
grant execute on function public.set_project_needs(text, jsonb) to authenticated;
grant execute on function public.invite_to_project(text, text) to authenticated;
grant execute on function public.respond_to_invite(text, boolean) to authenticated;
grant execute on function public.my_invites() to authenticated;

-- ---------------------------------------------------------------------------
-- Al publicar un proyecto: hito "Publicó <título>" y actividad de cada
-- miembro aceptado. La unicidad (builder, día, label) evita duplicados si se
-- vuelve a publicar el mismo día (o dos proyectos con el mismo título).
-- ---------------------------------------------------------------------------

create or replace function private.project_published_side_effects()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_label text := left('Publicó ' || new.title, 120);
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    insert into public.builder_milestones (builder_id, happened_on, label, source)
    select pb.builder_id, (now() at time zone 'America/Guatemala')::date, v_label, 'project'
    from public.project_builders pb
    where pb.project_id = new.id
      and pb.status = 'accepted'
    on conflict on constraint builder_milestones_unique do nothing;

    update public.builders b set last_active_at = now()
    from public.project_builders pb
    where pb.project_id = new.id and pb.status = 'accepted' and pb.builder_id = b.id;
  end if;
  return null;
end;
$$;

revoke all on function private.project_published_side_effects() from public, anon, authenticated;

drop trigger if exists projects_published_side_effects on public.projects;
create trigger projects_published_side_effects
  after update of status on public.projects
  for each row execute function private.project_published_side_effects();
