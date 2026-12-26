-- Registro de migraciones aplicadas. Idempotente; se puede aplicar en cualquier
-- momento.
--
-- Las migraciones se corren a mano en el SQL Editor, así que hasta ahora no
-- quedaba registro de cuáles estaban aplicadas. Desde esta, cada migración
-- termina con:
--
--   insert into private.schema_log (name) values ('<archivo>.sql') on conflict do nothing;
--
-- Para ver qué está aplicado:
--
--   select name, applied_at from private.schema_log order by name;
--
-- Las anteriores se registran solas si lo que crean ya existe. La fecha es la
-- de este registro, no la de cuando se aplicaron.

create schema if not exists private;

create table if not exists private.schema_log (
  name text primary key,
  applied_at timestamptz not null default now()
);

alter table private.schema_log enable row level security;
alter table private.schema_log force row level security;
revoke all on table private.schema_log from public, anon, authenticated;

do $$
declare
  v_found text[] := '{}';
begin
  if to_regclass('public.hackathon_teams') is not null then
    v_found := array_append(v_found, '20260919120000_hackathon_teams.sql');
  end if;
  if to_regclass('private.hackathon_judges') is not null then
    v_found := array_append(v_found, '20260920140000_hackathon_judges.sql');
  end if;
  if to_regclass('public.projects') is not null then
    v_found := array_append(v_found, '20261203120000_projects_builders.sql');
  end if;
  if to_regclass('private.talk_proposals') is not null then
    v_found := array_append(v_found, '20261205120000_talk_proposals.sql');
  end if;
  if to_regclass('private.builder_contacts') is not null then
    v_found := array_append(v_found, '20261210120000_red_entrega_1.sql');
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'builders' and column_name = 'pinned_rank'
  ) and exists (select 1 from public.builders where pinned_rank is not null) then
    v_found := array_append(v_found, '20261210120100_red_seed.sql');
  end if;
  if to_regclass('public.projects') is not null and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'projects' and column_name = 'categories'
  ) then
    v_found := array_append(v_found, '20261212120000_red_retire_anon_submit.sql');
  end if;
  if to_regclass('private.invite_email_log') is not null then
    v_found := array_append(v_found, '20261213120000_red_email_caps.sql');
  end if;
  if to_regprocedure('public.my_invites()') is not null
    and pg_get_functiondef('public.my_invites()'::regprocedure) like '%''status''%' then
    v_found := array_append(v_found, '20261214120000_red_ajustes.sql');
  end if;
  if to_regprocedure('public.my_avatar_path()') is not null then
    v_found := array_append(v_found, '20261226120000_perfil_ajustes.sql');
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'builders' and column_name = 'books' and data_type = 'jsonb'
  ) then
    v_found := array_append(v_found, '20261227120000_perfil_jsonb.sql');
  end if;

  insert into private.schema_log (name)
  select unnest(v_found)
  on conflict do nothing;
end $$;

insert into private.schema_log (name) values ('20261228110000_schema_log.sql') on conflict do nothing;
