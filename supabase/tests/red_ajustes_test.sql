-- Pruebas de 20261214120000_red_ajustes.sql. Corre dentro de una transacción
-- y la revierte. Se corre con `bash supabase/tests/run.sh`.
-- Termina con "red_ajustes_test: OK"; cualquier fallo aborta con el motivo.

begin;

delete from public.builders;

create function pg_temp.expect_error(p_sql text, p_message text, p_code text default null) returns void
language plpgsql as $$
declare
  v_failed boolean := false;
begin
  begin
    execute p_sql;
  exception
    when others then
      v_failed := true;
      if sqlerrm not like '%' || p_message || '%' or (p_code is not null and sqlstate <> p_code) then
        raise exception 'esperaba % (%) pero fue: % (%)', p_message, coalesce(p_code, '-'), sqlerrm, sqlstate;
      end if;
  end;
  if not v_failed then
    raise exception 'esperaba % pero no hubo error: %', p_message, p_sql;
  end if;
end;
$$;

create function pg_temp.as_user(p_user uuid) returns void
language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- ---------------------------------------------------------------- datos
-- Ana y Beto publicados con cuenta; Oli con cuenta pero oculto.
-- Sin cuenta y pending (como los dejaba el envío anónimo): con foto, sin foto,
-- y uno con foto que solo está invitado.
insert into auth.users (id, email, email_confirmed_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ana@example.com', now()),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'beto@example.com', now()),
  ('cccccccc-0000-0000-0000-000000000003', 'oli@example.com', now());

insert into public.builders (id, handle, display_name, status, auth_user_id, avatar_path) values
  ('50000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'published', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001/a.jpg'),
  ('50000000-0000-0000-0000-000000000002', 'beto', 'Beto', 'published', 'bbbbbbbb-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002/b.jpg'),
  ('50000000-0000-0000-0000-000000000003', 'oli', 'Oli', 'hidden', 'cccccccc-0000-0000-0000-000000000003', 'cccccccc-0000-0000-0000-000000000003/o.jpg'),
  ('50000000-0000-0000-0000-000000000004', 'con-foto', 'Con Foto', 'pending', null, '/home/builders/con-foto.jpg'),
  ('50000000-0000-0000-0000-000000000005', 'sin-foto', 'Sin Foto', 'pending', null, null),
  ('50000000-0000-0000-0000-000000000006', 'invitado', 'Invitado', 'pending', null, '/home/builders/invitado.jpg');

insert into public.projects (id, slug, title, one_liner, problem, stage, topics, status, repo_url, created_by, submitted_at) values
  ('60000000-0000-0000-0000-000000000001', 'para-publicar', 'Para publicar', 'Una línea que explica el proyecto',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'idea', '{agro}', 'pending', 'https://github.com/x/a', null, now() - interval '3 days'),
  ('60000000-0000-0000-0000-000000000002', 'de-ana', 'De Ana', 'Una línea que explica el proyecto',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'idea', '{agro}', 'pending', 'https://github.com/x/b',
   '50000000-0000-0000-0000-000000000001', now() - interval '2 days'),
  ('60000000-0000-0000-0000-000000000003', 'publico-de-ana', 'Público de Ana', 'Una línea que explica el proyecto',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'idea', '{agro}', 'published', 'https://github.com/x/c',
   '50000000-0000-0000-0000-000000000001', now() - interval '1 day'),
  ('60000000-0000-0000-0000-000000000004', 'de-beto', 'De Beto', 'Una línea que explica el proyecto',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'idea', '{agro}', 'pending', 'https://github.com/x/d',
   '50000000-0000-0000-0000-000000000002', now());

insert into public.project_builders (project_id, builder_id, position, status) values
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000004', 0, 'accepted'),
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000005', 1, 'accepted'),
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000006', 2, 'invited'),
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000003', 3, 'accepted'),
  -- De Ana: Ana y Oli aceptados, Beto invitado.
  ('60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', 0, 'accepted'),
  ('60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000003', 1, 'accepted'),
  ('60000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000002', 2, 'invited'),
  -- Público de Ana: Ana aceptada, Oli y Beto invitados.
  ('60000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000001', 0, 'accepted'),
  ('60000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000003', 1, 'invited'),
  ('60000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000002', 2, 'invited'),
  -- De Beto: solo Beto.
  ('60000000-0000-0000-0000-000000000004', '50000000-0000-0000-0000-000000000002', 0, 'accepted');

-- ---------------------------------------------------------------- 1. trigger de publicación
create function pg_temp.check_publish() returns void
language plpgsql as $$
begin
  assert (select status from public.builders where handle = 'con-foto') = 'published', 'integrante pending con foto se publica';
  assert (select status from public.builders where handle = 'sin-foto') = 'pending', 'integrante sin foto sigue pending';
  assert (select status from public.builders where handle = 'invitado') = 'pending', 'invitado con foto sigue pending';
  assert (select status from public.builders where handle = 'oli') = 'hidden', 'oculto sigue oculto';
end;
$$;

update public.projects set status = 'published' where slug = 'para-publicar';
select pg_temp.check_publish();

-- ---------------------------------------------------------------- 2. un perfil oculto no escribe
set local role authenticated;

select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
select pg_temp.expect_error($q$select public.update_project('de-ana', '{"title": "Lo cambia Oli"}')$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.set_project_needs('de-ana', '[]')$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.invite_to_project('de-ana', 'beto')$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.update_my_profile('{"display_name": "Oli Nuevo"}')$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.respond_to_invite('publico-de-ana', true)$q$, 'FORBIDDEN', '42501');

-- Ana (publicada) sí, en el mismo proyecto.
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select public.update_project('de-ana', '{"title": "De Ana v2"}');
select public.update_my_profile('{"headline": "Hace cosas"}');
reset role;

do $$
begin
  assert (select title from public.projects where slug = 'de-ana') = 'De Ana v2', 'Ana edita su proyecto';
  assert (select display_name from public.builders where handle = 'oli') = 'Oli', 'Oli no cambió su perfil';
  assert (select status from public.project_builders
          where project_id = '60000000-0000-0000-0000-000000000003' and builder_id = '50000000-0000-0000-0000-000000000003') = 'invited',
    'Oli no aceptó la invitación';
end $$;

-- ---------------------------------------------------------------- 3. my_invites con el estado
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
declare
  r jsonb := public.my_invites();
begin
  assert r = '[
    {"slug": "publico-de-ana", "title": "Público de Ana", "invited_by": "Ana", "status": "published"},
    {"slug": "de-ana", "title": "De Ana v2", "invited_by": "Ana", "status": "pending"}
  ]'::jsonb, 'my_invites de Beto con status: ' || r::text;
end $$;

-- ---------------------------------------------------------------- 4. "Tus proyectos" de /perfil por RLS
-- La misma lectura que hace la página: project_builders de la persona,
-- aceptados, con su proyecto (también los pending).
create function pg_temp.my_projects(p_builder uuid) returns text[]
language sql as $$
  select coalesce(array_agg(p.slug || ':' || p.status order by p.slug), '{}')
  from public.project_builders pb
  join public.projects p on p.id = pb.project_id
  where pb.builder_id = p_builder and pb.status = 'accepted';
$$;
grant execute on all functions in schema pg_temp to authenticated;

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
do $$
begin
  assert pg_temp.my_projects('50000000-0000-0000-0000-000000000001') = array['de-ana:pending', 'publico-de-ana:published'],
    'Ana ve sus dos proyectos: ' || pg_temp.my_projects('50000000-0000-0000-0000-000000000001')::text;
  assert pg_temp.my_projects('50000000-0000-0000-0000-000000000002') = '{}', 'Ana no ve el proyecto pending de Beto';
  assert not exists (select 1 from public.projects where slug = 'de-beto'), 'Ana no lee de-beto';
end $$;

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
begin
  assert pg_temp.my_projects('50000000-0000-0000-0000-000000000002') = array['de-beto:pending'],
    'Beto ve solo el suyo (las invitaciones no cuentan): ' || pg_temp.my_projects('50000000-0000-0000-0000-000000000002')::text;
end $$;
reset role;

-- ---------------------------------------------------------------- volver a aplicar
\ir ../migrations/20261214120000_red_ajustes.sql

update public.builders set status = 'pending' where handle = 'con-foto';
update public.projects set status = 'hidden' where slug = 'para-publicar';
update public.projects set status = 'published' where slug = 'para-publicar';
select pg_temp.check_publish();

set local role authenticated;
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
select pg_temp.expect_error($q$select public.update_project('de-ana', '{"title": "Lo cambia Oli"}')$q$, 'FORBIDDEN', '42501');
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
begin
  assert jsonb_array_length(public.my_invites()) = 2, 're-aplicar conserva my_invites';
end $$;
reset role;

do $$
begin
  assert has_function_privilege('authenticated', 'public.my_invites()', 'execute'), 'authenticated ejecuta my_invites';
  assert not has_function_privilege('anon', 'public.my_invites()', 'execute'), 'anon no ejecuta my_invites';
  assert not has_function_privilege('anon', 'public.update_my_profile(jsonb)', 'execute'), 'anon no ejecuta update_my_profile';
  assert not has_function_privilege('anon', 'public.respond_to_invite(text, boolean)', 'execute'), 'anon no ejecuta respond_to_invite';
end $$;

select 'red_ajustes_test: OK' as result;

rollback;
