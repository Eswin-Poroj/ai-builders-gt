-- Proyectos y perfiles de builders (ADR-0001).
-- Vitrina curada: el público solo lee filas `published`; todo envío pasa por
-- public.submit_project (solo service_role), que deja el proyecto `pending`.
-- Un organizador publica cambiando `status` en Supabase Studio.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to postgres, service_role;

do $$
begin
  create type public.project_status as enum ('pending', 'published', 'rejected', 'hidden');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.builder_status as enum ('pending', 'published', 'hidden');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.project_stage as enum ('idea', 'prototipo', 'en-uso', 'negocio');
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Tablas públicas (lectura solo de filas publicadas)
-- ---------------------------------------------------------------------------

create table if not exists public.builders (
  id uuid primary key default gen_random_uuid(),
  handle text not null,
  display_name text not null,
  headline text,
  location text,
  bio text,
  avatar_path text,
  links jsonb not null default '{}'::jsonb,
  status public.builder_status not null default 'pending',
  -- Fase 3: el builder reclama su perfil con magic link (auth.users.id).
  auth_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint builders_handle_key unique (handle),
  constraint builders_auth_user_id_key unique (auth_user_id),
  constraint builders_handle_format check (handle ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'),
  constraint builders_display_name_len check (char_length(display_name) between 2 and 80),
  constraint builders_headline_len check (headline is null or char_length(headline) <= 80),
  constraint builders_location_len check (location is null or char_length(location) <= 60),
  constraint builders_bio_len check (bio is null or char_length(bio) <= 280),
  constraint builders_links_object check (jsonb_typeof(links) = 'object')
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  slug text not null,
  title text not null,
  one_liner text not null,
  problem text not null,
  stage public.project_stage not null,
  categories text[] not null default '{}',
  models text[] not null default '{}',
  stack text[] not null default '{}',
  repo_url text,
  demo_url text,
  video_url text,
  press_url text,
  cover_path text,
  edition_slug text,
  featured boolean not null default false,
  status public.project_status not null default 'pending',
  submitted_at timestamptz not null default now(),
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint projects_slug_key unique (slug),
  constraint projects_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 70),
  constraint projects_slug_reserved check (slug <> 'enviar'),
  constraint projects_title_len check (char_length(title) between 2 and 80),
  constraint projects_one_liner_len check (char_length(one_liner) between 1 and 120),
  constraint projects_problem_len check (char_length(problem) between 20 and 800),
  constraint projects_categories_valid check (
    cardinality(categories) between 1 and 5
    and categories <@ array['lenguas-mayas', 'rural-agricola', 'pymes', 'salud-educacion', 'otro']::text[]
  ),
  constraint projects_models_len check (cardinality(models) <= 8),
  constraint projects_stack_len check (cardinality(stack) <= 8),
  constraint projects_repo_https check (repo_url is null or (repo_url ~ '^https://[^[:space:]]+$' and char_length(repo_url) <= 300)),
  constraint projects_demo_https check (demo_url is null or (demo_url ~ '^https://[^[:space:]]+$' and char_length(demo_url) <= 300)),
  constraint projects_press_https check (press_url is null or (press_url ~ '^https://[^[:space:]]+$' and char_length(press_url) <= 300)),
  constraint projects_video_youtube check (
    video_url is null
    or (video_url ~ '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/[^[:space:]]+$' and char_length(video_url) <= 300)
  ),
  constraint projects_has_link check (
    coalesce(repo_url, demo_url, video_url, press_url) is not null
  )
);

create table if not exists public.project_builders (
  project_id uuid not null references public.projects (id) on delete cascade,
  builder_id uuid not null references public.builders (id) on delete cascade,
  role text,
  position smallint not null default 0,
  primary key (project_id, builder_id),
  constraint project_builders_role_len check (role is null or char_length(role) <= 40)
);

create index if not exists project_builders_builder_idx
  on public.project_builders (builder_id);

create index if not exists projects_published_idx
  on public.projects (published_at desc)
  where status = 'published';

-- ---------------------------------------------------------------------------
-- Tablas privadas (nunca expuestas)
-- ---------------------------------------------------------------------------

create table if not exists private.project_submissions (
  project_id uuid primary key references public.projects (id) on delete cascade,
  contact text not null,
  consent_publish boolean not null,
  consent_team boolean not null,
  review_note text,
  ip_hash text not null,
  created_at timestamptz not null default now(),
  constraint project_submissions_contact_len check (char_length(contact) between 5 and 120),
  constraint project_submissions_consent check (consent_publish and consent_team)
);

create table if not exists private.project_submission_attempts (
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists project_submission_attempts_idx
  on private.project_submission_attempts (ip_hash, attempted_at);

-- ---------------------------------------------------------------------------
-- RLS y permisos
-- ---------------------------------------------------------------------------

alter table public.builders enable row level security;
alter table public.builders force row level security;
alter table public.projects enable row level security;
alter table public.projects force row level security;
alter table public.project_builders enable row level security;
alter table public.project_builders force row level security;
alter table private.project_submissions enable row level security;
alter table private.project_submissions force row level security;
alter table private.project_submission_attempts enable row level security;
alter table private.project_submission_attempts force row level security;

revoke all on table public.builders from public, anon, authenticated;
revoke all on table public.projects from public, anon, authenticated;
revoke all on table public.project_builders from public, anon, authenticated;
revoke all on table private.project_submissions from public, anon, authenticated;
revoke all on table private.project_submission_attempts from public, anon, authenticated;

-- auth_user_id no se expone: lectura pública por columnas. `status` sí, porque
-- la política de project_builders lo consulta con los permisos de quien lee
-- (y para anon siempre vale 'published').
grant select (id, handle, display_name, headline, location, bio, avatar_path, links, status, created_at)
  on table public.builders to anon, authenticated;
grant select on table public.projects to anon, authenticated;
grant select on table public.project_builders to anon, authenticated;

drop policy if exists builders_public_read on public.builders;
create policy builders_public_read
  on public.builders
  for select
  to anon, authenticated
  using (status = 'published');

drop policy if exists projects_public_read on public.projects;
create policy projects_public_read
  on public.projects
  for select
  to anon, authenticated
  using (status = 'published');

-- Un vínculo es visible solo si el proyecto y el builder están publicados,
-- para que una página nunca enlace a un perfil que da 404.
drop policy if exists project_builders_public_read on public.project_builders;
create policy project_builders_public_read
  on public.project_builders
  for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.projects p
      where p.id = project_builders.project_id and p.status = 'published'
    )
    and exists (
      select 1 from public.builders b
      where b.id = project_builders.builder_id and b.status = 'published'
    )
  );

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists builders_touch on public.builders;
create trigger builders_touch
  before update on public.builders
  for each row execute function private.touch_updated_at();

create or replace function private.project_on_status_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  if new.status = 'published' and new.published_at is null then
    new.published_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists projects_status_change on public.projects;
create trigger projects_status_change
  before update on public.projects
  for each row execute function private.project_on_status_change();

-- Al publicar un proyecto se publican sus builders `pending` (el equipo dio
-- consentimiento al enviar). Un builder `hidden` sigue oculto.
create or replace function private.publish_project_builders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    update public.builders b
      set status = 'published'
      from public.project_builders pb
      where pb.project_id = new.id
        and pb.builder_id = b.id
        and b.status = 'pending';
  end if;
  return null;
end;
$$;

drop trigger if exists projects_publish_builders on public.projects;
create trigger projects_publish_builders
  after update of status on public.projects
  for each row execute function private.publish_project_builders();

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function private.slugify(p_value text, p_max integer)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(
    left(
      trim(both '-' from regexp_replace(
        translate(lower(coalesce(p_value, '')), 'áàäâãéèëêíìïîóòöôõúùüûñç''’', 'aaaaaeeeeiiiiooooouuuunc'),
        '[^a-z0-9]+', '-', 'g'
      )),
      p_max
    ),
    ''
  );
$$;

create or replace function private.clean_text(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(regexp_replace(trim(coalesce(p_value, '')), '[[:space:]]+', ' ', 'g'), '');
$$;

create or replace function private.clean_url(p_value text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := nullif(trim(coalesce(p_value, '')), '');
begin
  if v is null then
    return null;
  end if;
  if v !~ '^https://[^[:space:]]+$' or char_length(v) > 300 then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;
  return v;
end;
$$;

create or replace function private.clean_list(p_value jsonb)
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
  if jsonb_typeof(p_value) <> 'array' then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;
  for v_item in select private.clean_text(value) from jsonb_array_elements_text(p_value) as t(value)
  loop
    continue when v_item is null;
    if char_length(v_item) > 30 then
      raise exception 'VALIDATION' using errcode = '22023';
    end if;
    if not exists (select 1 from unnest(v_out) as o(x) where lower(o.x) = lower(v_item)) then
      v_out := v_out || v_item;
    end if;
  end loop;
  if cardinality(v_out) > 8 then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;
  return v_out;
end;
$$;

-- ---------------------------------------------------------------------------
-- Envío
-- ---------------------------------------------------------------------------

create or replace function private.submit_project(
  p_ip_hash text,
  p_project jsonb,
  p_team jsonb,
  p_contact text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_one_liner text;
  v_problem text;
  v_stage public.project_stage;
  v_categories text[];
  v_models text[];
  v_stack text[];
  v_repo text;
  v_demo text;
  v_video text;
  v_press text;
  v_contact text;
  v_base text;
  v_slug text;
  v_n integer;
  v_project_id uuid;
  v_member jsonb;
  v_name text;
  v_role text;
  v_headline text;
  v_links jsonb;
  v_key text;
  v_url text;
  v_handle_base text;
  v_handle text;
  v_builder_id uuid;
  v_position smallint := 0;
  v_recent integer;
begin
  if p_ip_hash is null or char_length(p_ip_hash) < 16 then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;
  if jsonb_typeof(p_project) is distinct from 'object' then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  -- Proyecto
  v_title := private.clean_text(p_project ->> 'title');
  v_one_liner := private.clean_text(p_project ->> 'one_liner');
  v_problem := trim(coalesce(p_project ->> 'problem', ''));
  if v_title is null or char_length(v_title) not between 2 and 80
     or v_one_liner is null or char_length(v_one_liner) > 120
     or char_length(v_problem) not between 20 and 800 then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  begin
    v_stage := (p_project ->> 'stage')::public.project_stage;
  exception when invalid_text_representation then
    raise exception 'VALIDATION' using errcode = '22023';
  end;
  if v_stage is null then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  v_categories := private.clean_list(p_project -> 'categories');
  if cardinality(v_categories) = 0
     or not (v_categories <@ array['lenguas-mayas', 'rural-agricola', 'pymes', 'salud-educacion', 'otro']::text[]) then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  v_models := private.clean_list(p_project -> 'models');
  v_stack := private.clean_list(p_project -> 'stack');

  v_repo := private.clean_url(p_project ->> 'repo_url');
  v_demo := private.clean_url(p_project ->> 'demo_url');
  v_video := private.clean_url(p_project ->> 'video_url');
  v_press := private.clean_url(p_project ->> 'press_url');
  if v_video is not null and v_video !~ '^https://(www\.|m\.)?(youtube\.com|youtu\.be)/' then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;
  if coalesce(v_repo, v_demo, v_video, v_press) is null then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  -- Equipo
  if jsonb_typeof(p_team) is distinct from 'array' or jsonb_array_length(p_team) not between 1 and 5 then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  -- Contacto
  v_contact := trim(coalesce(p_contact, ''));
  if char_length(v_contact) not between 5 and 120 then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  -- Rate limit: 3 envíos válidos por IP-hash por hora.
  perform pg_advisory_xact_lock(hashtext('submit_project:' || p_ip_hash));
  delete from private.project_submission_attempts where attempted_at < now() - interval '1 day';
  select count(*)::integer into v_recent
    from private.project_submission_attempts
    where ip_hash = p_ip_hash and attempted_at > now() - interval '1 hour';
  if v_recent >= 3 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;

  -- Slug único
  perform pg_advisory_xact_lock(hashtext('submit_project:slug'));
  v_base := coalesce(private.slugify(v_title, 60), 'proyecto');
  v_slug := v_base;
  v_n := 1;
  while v_slug = 'enviar' or exists (select 1 from public.projects where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  insert into public.projects (
    slug, title, one_liner, problem, stage, categories, models, stack,
    repo_url, demo_url, video_url, press_url
  ) values (
    v_slug, v_title, v_one_liner, v_problem, v_stage, v_categories, v_models, v_stack,
    v_repo, v_demo, v_video, v_press
  )
  returning id into v_project_id;

  for v_member in select value from jsonb_array_elements(p_team) as t(value)
  loop
    if jsonb_typeof(v_member) is distinct from 'object' then
      raise exception 'VALIDATION' using errcode = '22023';
    end if;
    v_name := private.clean_text(v_member ->> 'name');
    v_role := private.clean_text(v_member ->> 'role');
    v_headline := private.clean_text(v_member ->> 'headline');
    if v_name is null or char_length(v_name) not between 2 and 80
       or (v_role is not null and char_length(v_role) > 40)
       or (v_headline is not null and char_length(v_headline) > 80) then
      raise exception 'VALIDATION' using errcode = '22023';
    end if;

    v_links := '{}'::jsonb;
    if v_member ? 'links' and jsonb_typeof(v_member -> 'links') = 'object' then
      for v_key, v_url in select key, value from jsonb_each_text(v_member -> 'links')
      loop
        if v_key not in ('github', 'linkedin', 'website', 'x', 'instagram') then
          raise exception 'VALIDATION' using errcode = '22023';
        end if;
        v_url := private.clean_url(v_url);
        if v_url is not null then
          v_links := v_links || jsonb_build_object(v_key, v_url);
        end if;
      end loop;
    end if;

    v_handle_base := coalesce(private.slugify(v_name, 34), 'builder');
    if char_length(v_handle_base) < 3 then
      v_handle_base := 'builder-' || v_handle_base;
    end if;
    v_handle := v_handle_base;
    v_n := 1;
    while exists (select 1 from public.builders where handle = v_handle) loop
      v_n := v_n + 1;
      v_handle := v_handle_base || '-' || v_n;
    end loop;

    insert into public.builders (handle, display_name, headline, links)
    values (v_handle, v_name, v_headline, v_links)
    returning id into v_builder_id;

    insert into public.project_builders (project_id, builder_id, role, position)
    values (v_project_id, v_builder_id, v_role, v_position);
    v_position := v_position + 1;
  end loop;

  insert into private.project_submissions (project_id, contact, consent_publish, consent_team, ip_hash)
  values (v_project_id, v_contact, true, true, p_ip_hash);

  insert into private.project_submission_attempts (ip_hash) values (p_ip_hash);

  return jsonb_build_object('slug', v_slug);
end;
$$;

revoke all on function private.submit_project(text, jsonb, jsonb, text) from public, anon, authenticated;

create or replace function public.submit_project(
  p_ip_hash text,
  p_project jsonb,
  p_team jsonb,
  p_contact text
)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.submit_project(p_ip_hash, p_project, p_team, p_contact);
$$;

revoke all on function public.submit_project(text, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.submit_project(text, jsonb, jsonb, text) to service_role;

-- ---------------------------------------------------------------------------
-- Storage: portadas y avatares (los sube un organizador desde Studio)
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('project-covers', 'project-covers', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
