-- Pruebas de la migración 20261203120000_projects_builders.sql.
-- Corre todo dentro de una transacción y la revierte: no deja datos.
--
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/projects_builders_test.sql
--
-- Usar contra una base local o un branch de Supabase, nunca contra producción.
-- Termina con "projects_builders_test: OK"; cualquier fallo aborta con el motivo.

begin;

-- Reinicia las filas de la carga inicial (red_seed): estas pruebas asumen pinned_rank libres y conteos desde cero
-- (todo se revierte al final).
delete from public.builders;

create function pg_temp.payload(p_title text, p_extra jsonb default '{}'::jsonb)
returns jsonb language sql as $$
  select jsonb_build_object(
    'title', p_title,
    'one_liner', 'Una línea que explica el proyecto',
    'problem', 'Un problema real con suficiente detalle para pasar el mínimo.',
    'stage', 'prototipo',
    'categories', jsonb_build_array('salud-educacion'),
    'models', jsonb_build_array('Claude', ' claude ', 'Whisper'),
    'stack', jsonb_build_array('Python'),
    'repo_url', 'https://github.com/ejemplo/repo'
  ) || p_extra;
$$;

create function pg_temp.team(p_name text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'name', p_name, 'role', 'Todo', 'headline', 'Builder',
    'links', jsonb_build_object('linkedin', 'https://www.linkedin.com/in/ejemplo')
  ));
$$;

-- El error de "no hubo error" se lanza fuera del bloque que atrapa, para que
-- no cuente como el error esperado.
create function pg_temp.expect_error(p_sql text, p_message text) returns void
language plpgsql as $$
declare
  v_failed boolean := false;
begin
  begin
    execute p_sql;
  exception
    when others then
      v_failed := true;
      if sqlerrm not like '%' || p_message || '%' then
        raise exception 'esperaba % pero fue: %', p_message, sqlerrm;
      end if;
  end;
  if not v_failed then
    raise exception 'esperaba % pero no hubo error: %', p_message, p_sql;
  end if;
end;
$$;

grant execute on all functions in schema pg_temp to anon, service_role;

-- ---------------------------------------------------------------- envío
set local role service_role;

do $$
declare
  r jsonb;
begin
  r := public.submit_project('ip-hash-aaaaaaaaaaaaaaaa', pg_temp.payload('Hermes'), pg_temp.team('Yeffri Salazar'), 'a@b.co');
  assert r ->> 'slug' = 'hermes', 'slug esperado hermes, fue ' || (r ->> 'slug');

  r := public.submit_project('ip-hash-bbbbbbbbbbbbbbbb', pg_temp.payload('Hermes'), pg_temp.team('Yeffri Salazar'), 'a@b.co');
  assert r ->> 'slug' = 'hermes-2', 'slug repetido debería ser hermes-2, fue ' || (r ->> 'slug');
  assert (select count(*) from public.builders where display_name = 'Yeffri Salazar') = 2, 'dos builders pending';
  assert exists (select 1 from public.builders where handle = 'yeffri-salazar-2'), 'handle repetido con sufijo';

  r := public.submit_project('ip-hash-cccccccccccccccc', pg_temp.payload('Enviar'), pg_temp.team('Ana Ejemplo'), 'a@b.co');
  assert r ->> 'slug' = 'enviar-2', 'slug reservado: ' || (r ->> 'slug');

  r := public.submit_project('ip-hash-dddddddddddddddd', pg_temp.payload('Voz K''iche'''), pg_temp.team('Ana Ejemplo'), 'a@b.co');
  assert r ->> 'slug' = 'voz-kiche', 'slug con apóstrofo: ' || (r ->> 'slug');

  assert (select models from public.projects where slug = 'hermes') = array['Claude', 'Whisper'],
    'modelos deduplicados sin distinguir mayúsculas';
  assert (select status from public.projects where slug = 'hermes') = 'pending', 'entra como pending';
  assert (select links ->> 'linkedin' from public.builders where handle = 'yeffri-salazar') = 'https://www.linkedin.com/in/ejemplo',
    'links del builder';
end $$;

-- Rate limit: el 4.º envío de la misma IP en una hora falla.
do $$
begin
  perform public.submit_project('ip-hash-limit-000000000', pg_temp.payload('Uno'), pg_temp.team('Luis Ejemplo'), 'a@b.co');
  perform public.submit_project('ip-hash-limit-000000000', pg_temp.payload('Dos'), pg_temp.team('Luis Ejemplo'), 'a@b.co');
  perform public.submit_project('ip-hash-limit-000000000', pg_temp.payload('Tres'), pg_temp.team('Luis Ejemplo'), 'a@b.co');
end $$;
select pg_temp.expect_error(
  $q$select public.submit_project('ip-hash-limit-000000000', pg_temp.payload('Cuatro'), pg_temp.team('Luis Ejemplo'), 'a@b.co')$q$,
  'RATE_LIMIT');

-- Validación
select pg_temp.expect_error(
  $q$select public.submit_project('ip-hash-eeeeeeeeeeeeeeee', pg_temp.payload('Malo', '{"repo_url":"javascript:alert(1)"}'), pg_temp.team('Ana Ejemplo'), 'a@b.co')$q$,
  'VALIDATION');
select pg_temp.expect_error(
  $q$select public.submit_project('ip-hash-eeeeeeeeeeeeeeee', pg_temp.payload('Malo', '{"video_url":"https://vimeo.com/1"}'), pg_temp.team('Ana Ejemplo'), 'a@b.co')$q$,
  'VALIDATION');
select pg_temp.expect_error(
  $q$select public.submit_project('ip-hash-eeeeeeeeeeeeeeee', pg_temp.payload('Malo', '{"repo_url":null}'), pg_temp.team('Ana Ejemplo'), 'a@b.co')$q$,
  'VALIDATION');
select pg_temp.expect_error(
  $q$select public.submit_project('ip-hash-eeeeeeeeeeeeeeee', pg_temp.payload('Malo', '{"categories":["deportes"]}'), pg_temp.team('Ana Ejemplo'), 'a@b.co')$q$,
  'VALIDATION');
select pg_temp.expect_error(
  $q$select public.submit_project('ip-hash-eeeeeeeeeeeeeeee', pg_temp.payload('Malo', '{"stage":"listo"}'), pg_temp.team('Ana Ejemplo'), 'a@b.co')$q$,
  'VALIDATION');
select pg_temp.expect_error(
  $q$select public.submit_project('ip-hash-eeeeeeeeeeeeeeee', pg_temp.payload('Malo'), '[]'::jsonb, 'a@b.co')$q$,
  'VALIDATION');
select pg_temp.expect_error(
  $q$select public.submit_project('ip-hash-eeeeeeeeeeeeeeee', pg_temp.payload('Malo'),
       jsonb_build_array(jsonb_build_object('name','Ana Ejemplo','links',jsonb_build_object('linkedin','http://linkedin.com/in/x'))), 'a@b.co')$q$,
  'VALIDATION');

reset role;

-- ---------------------------------------------------------------- lectura pública
set local role anon;

do $$
begin
  assert (select count(*) from public.projects) = 0, 'anon no ve pending';
  assert (select count(*) from public.builders) = 0, 'anon no ve builders pending';
end $$;

select pg_temp.expect_error(
  $q$insert into public.projects (slug, title, one_liner, problem, stage, categories, repo_url)
     values ('x', 'xx', 'x', 'un problema de prueba suficientemente largo', 'idea', '{otro}', 'https://x.co')$q$,
  'permission denied');
select pg_temp.expect_error(
  $q$select public.submit_project('ip-hash-ffffffffffffffff', pg_temp.payload('Anon'), pg_temp.team('Ana Ejemplo'), 'a@b.co')$q$,
  'permission denied');
select pg_temp.expect_error($q$select count(*) from private.project_submissions$q$, 'permission denied');
select pg_temp.expect_error($q$select auth_user_id from public.builders$q$, 'permission denied');

reset role;

-- ---------------------------------------------------------------- publicar
update public.projects set status = 'published' where slug = 'hermes';

do $$
begin
  assert (select published_at from public.projects where slug = 'hermes') is not null, 'published_at al publicar';
  assert (select status from public.builders where handle = 'yeffri-salazar') = 'published', 'builder pending se publica con el proyecto';
  assert (select status from public.builders where handle = 'yeffri-salazar-2') = 'pending', 'builder de otro proyecto sigue pending';
end $$;

set local role anon;
do $$
begin
  assert (select count(*) from public.projects) = 1, 'anon ve el publicado';
  assert (select count(*) from public.builders) = 1, 'anon ve su builder';
  assert (select count(*) from public.project_builders) = 1, 'anon ve el vínculo';
end $$;
reset role;

-- Un builder oculto desaparece del proyecto publicado.
update public.builders set status = 'hidden' where handle = 'yeffri-salazar';
set local role anon;
do $$
begin
  assert (select count(*) from public.project_builders) = 0, 'vínculo a builder hidden no visible';
  assert (select count(*) from public.builders) = 0, 'builder hidden no visible';
  assert (select count(*) from public.projects) = 1, 'el proyecto sigue visible';
end $$;
reset role;

-- Republicar el proyecto no vuelve a publicar al builder oculto.
update public.projects set status = 'hidden' where slug = 'hermes';
update public.projects set status = 'published' where slug = 'hermes';
do $$
begin
  assert (select status from public.builders where handle = 'yeffri-salazar') = 'hidden', 'hidden se respeta';
end $$;

select 'projects_builders_test: OK' as result;

rollback;
