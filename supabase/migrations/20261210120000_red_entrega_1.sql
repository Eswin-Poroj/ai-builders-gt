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
    ]::text[];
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
    constraint project_builders_status_valid check (status in ('invited', 'accepted'));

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
