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

-- ---------------------------------------------------------------- objetos retirados
-- El formulario anónimo y las categorías ya no existen (20261212120000).
do $$
begin
  assert not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                     where p.proname = 'submit_project' and n.nspname in ('public', 'private')), 'submit_project borrada';
  assert not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'projects' and column_name = 'categories'), 'sin columna categories';
  assert not exists (select 1 from pg_trigger where tgname = 'projects_topics_from_categories'), 'sin trigger de categorías';
  assert not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                     where p.proname in ('categories_to_topics', 'projects_topics_from_categories') and n.nspname = 'private'), 'sin funciones de categorías';
  assert (select convalidated from pg_constraint where conname = 'projects_topics_valid' and conrelid = 'public.projects'::regclass),
    'projects_topics_valid validada';
end $$;

-- ---------------------------------------------------------------- datos de prueba
-- Dos proyectos pending, cada uno con su builder pending (como los dejaba el envío anónimo).
-- El primero tiene foto: desde 20261214120000 solo se publica con el proyecto quien la tiene
-- (sin foto, ver red_ajustes_test).
insert into public.builders (id, handle, display_name, headline, links, avatar_path, status) values
  ('a0000000-0000-0000-0000-000000000001', 'yeffri-salazar', 'Yeffri Salazar', 'Builder',
   '{"linkedin": "https://www.linkedin.com/in/ejemplo"}', '/home/builders/yeffri-salazar.jpg', 'pending'),
  ('a0000000-0000-0000-0000-000000000002', 'yeffri-salazar-2', 'Yeffri Salazar', 'Builder', '{}', null, 'pending');

insert into public.projects (id, slug, title, one_liner, problem, stage, topics, models, stack, repo_url, status) values
  ('b0000000-0000-0000-0000-000000000001', 'hermes', 'Hermes', 'Una línea que explica el proyecto',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'prototipo', '{salud,educacion}',
   '{Claude,Whisper}', '{Python}', 'https://github.com/ejemplo/repo', 'pending'),
  ('b0000000-0000-0000-0000-000000000002', 'hermes-2', 'Hermes', 'Una línea que explica el proyecto',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'prototipo', '{agro}',
   '{Claude}', '{Python}', 'https://github.com/ejemplo/repo', 'pending');

insert into public.project_builders (project_id, builder_id, position, status) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 0, 'accepted'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 0, 'accepted');

-- Un proyecto no se guarda con temas fuera de la lista.
select pg_temp.expect_error(
  $q$insert into public.projects (slug, title, one_liner, problem, stage, topics, repo_url)
     values ('malo', 'Malo', 'x', 'un problema de prueba suficientemente largo', 'idea', '{deportes}', 'https://x.co')$q$,
  'projects_topics_valid');

-- ---------------------------------------------------------------- lectura pública
set local role anon;

do $$
begin
  assert (select count(*) from public.projects) = 0, 'anon no ve pending';
  assert (select count(*) from public.builders) = 0, 'anon no ve builders pending';
end $$;

select pg_temp.expect_error(
  $q$insert into public.projects (slug, title, one_liner, problem, stage, topics, repo_url)
     values ('x', 'xx', 'x', 'un problema de prueba suficientemente largo', 'idea', '{agro}', 'https://x.co')$q$,
  'permission denied');
select pg_temp.expect_error($q$select count(*) from private.project_submissions$q$, 'permission denied');
select pg_temp.expect_error($q$select auth_user_id from public.builders$q$, 'permission denied');

reset role;

-- ---------------------------------------------------------------- publicar
update public.projects set status = 'published' where slug = 'hermes';

do $$
begin
  assert (select published_at from public.projects where slug = 'hermes') is not null, 'published_at al publicar';
  assert (select status from public.builders where handle = 'yeffri-salazar') = 'published', 'builder pending con foto se publica con el proyecto';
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
