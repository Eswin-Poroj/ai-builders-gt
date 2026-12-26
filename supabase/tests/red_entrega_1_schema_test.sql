-- Pruebas del esquema de 20261210120000_red_entrega_1.sql (tablas, columnas,
-- constraints, lecturas y Storage). Corre dentro de una transacción y la
-- revierte: no deja datos. Se corre con `bash supabase/tests/run.sh`.
-- Termina con "red_entrega_1_schema_test: OK"; cualquier fallo aborta con el motivo.

begin;

-- Esta prueba vuelve a aplicar migraciones de antes de 20261227120000_perfil_jsonb,
-- que esperan books como text[]. Mientras dura (se revierte al final), books
-- vuelve a ser text[] con su check de entonces.
create function pg_temp.book_titles(p jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg(x ->> 'title' order by i), '{}') from jsonb_array_elements(p) with ordinality as e(x, i);
$$;
alter table public.builders drop constraint if exists builders_books_valid;
alter table public.builders alter column books drop default;
alter table public.builders alter column books type text[] using pg_temp.book_titles(books);
alter table public.builders alter column books set default '{}';
alter table public.builders add constraint builders_books_valid check (cardinality(books) <= 5 and private.text_items_fit(books, 80));
drop function private.clean_books(jsonb);

-- Reinicia las filas de la carga inicial (red_seed): estas pruebas asumen pinned_rank libres y conteos desde cero
-- (todo se revierte al final).
delete from public.builders;
delete from public.talk_recordings;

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

create function pg_temp.as_user(p_user uuid) returns void
language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), true);
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- ---------------------------------------------------------------- datos
-- Persona A: perfil pending, miembro de un proyecto pending.
-- Persona B: perfil published, miembro de un proyecto published.
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com');

insert into public.builders (id, handle, display_name, status, auth_user_id, topics, books, pinned_rank, speaker_key) values
  ('10000000-0000-0000-0000-000000000001', 'ana-pendiente', 'Ana Pendiente', 'pending', '00000000-0000-0000-0000-00000000000a', '{agro}', '{}', null, null),
  ('10000000-0000-0000-0000-000000000002', 'beto-publico', 'Beto Público', 'published', '00000000-0000-0000-0000-00000000000b', '{agentes,salud}', '{"Sapiens"}', 1, 'beto-publico'),
  ('10000000-0000-0000-0000-000000000003', 'luis-invitado', 'Luis Invitado', 'published', null, '{}', '{}', 2, null),
  ('10000000-0000-0000-0000-000000000004', 'otra-pendiente', 'Otra Pendiente', 'pending', null, '{}', '{}', null, null);

insert into public.projects (id, slug, title, one_liner, problem, stage, topics, repo_url, status) values
  ('20000000-0000-0000-0000-000000000001', 'proyecto-publico', 'Proyecto público', 'Una línea',
   'Un problema real con suficiente detalle.', 'prototipo', '{agentes}', 'https://github.com/x/y', 'published'),
  ('20000000-0000-0000-0000-000000000002', 'proyecto-pendiente', 'Proyecto pendiente', 'Una línea',
   'Un problema real con suficiente detalle.', 'idea', '{pymes}', 'https://github.com/x/z', 'pending');

insert into public.project_builders (project_id, builder_id, position, status) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 0, 'accepted'),
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 1, 'invited'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 0, 'accepted');

insert into public.project_needs (project_id, title, detail, position) values
  ('20000000-0000-0000-0000-000000000001', 'Alguien de diseño', 'Para la landing', 0),
  ('20000000-0000-0000-0000-000000000002', 'Datos de prueba', null, 0);

insert into public.builder_milestones (builder_id, happened_on, label, url, source) values
  ('10000000-0000-0000-0000-000000000002', '2026-09-19', 'Speaker en el Building with AI Summit, en Xela', 'https://aibuildersgt.com', 'event'),
  ('10000000-0000-0000-0000-000000000001', '2026-09-19', 'Asistió al hackathon', null, 'event');

insert into public.talk_recordings (date_key, youtube_url) values
  ('2026-11-03', 'https://www.youtube.com/watch?v=abc123');

insert into private.builder_contacts (builder_id, email) values
  ('10000000-0000-0000-0000-000000000002', 'b@example.com');
insert into private.builder_claims (builder_id, email) values
  ('10000000-0000-0000-0000-000000000003', 'luis@example.com');
insert into private.admins (user_id) values ('00000000-0000-0000-0000-00000000000b');

-- ---------------------------------------------------------------- defaults
do $$
begin
  assert (select status from public.project_needs where title = 'Alguien de diseño') = 'open', 'búsqueda nace open';
  assert (select last_active_at from public.builders where handle = 'luis-invitado') is not null, 'last_active_at con default';
  assert (select share_email and not share_whatsapp and not share_linkedin
            and notify_offers and notify_comments and notify_invites
          from private.builder_contacts where email = 'b@example.com'), 'defaults de contactos y avisos';
end $$;

-- ---------------------------------------------------------------- constraints
select pg_temp.expect_error($q$update public.builders set topics = '{hardware}' where handle = 'luis-invitado'$q$, 'builders_topics_valid');
select pg_temp.expect_error($q$update public.builders set topics = '{robots,agentes,producto,salud}' where handle = 'luis-invitado'$q$, 'builders_topics_valid');
select pg_temp.expect_error($q$update public.builders set topics = '{salud,salud}' where handle = 'luis-invitado'$q$, 'builders_topics_valid');
select pg_temp.expect_error($q$update public.builders set pinned_rank = 1 where handle = 'luis-invitado'$q$, 'builders_pinned_rank_key');
select pg_temp.expect_error($q$update public.builders set pinned_rank = 25 where handle = 'luis-invitado'$q$, 'builders_pinned_rank_range');
select pg_temp.expect_error($q$update public.builders set books = '{a,b,c,d,e,f}' where handle = 'luis-invitado'$q$, 'builders_books_valid');
select pg_temp.expect_error($q$update public.builders set books = array[repeat('x', 81)] where handle = 'luis-invitado'$q$, 'builders_books_valid');
select pg_temp.expect_error($q$update public.builders set speaker_key = 'Luis Invitado' where handle = 'luis-invitado'$q$, 'builders_speaker_key_format');
select pg_temp.expect_error($q$update public.builders set speaker_key = 'beto-publico' where handle = 'luis-invitado'$q$, 'builders_speaker_key_key');

select pg_temp.expect_error($q$update public.projects set topics = '{}' where slug = 'proyecto-publico'$q$, 'projects_topics_valid');
select pg_temp.expect_error($q$update public.projects set topics = '{robots,agentes,producto,salud}' where slug = 'proyecto-pendiente'$q$, 'projects_topics_valid');
select pg_temp.expect_error($q$update public.projects set topics = '{hardware}' where slug = 'proyecto-pendiente'$q$, 'projects_topics_valid');
select pg_temp.expect_error($q$update public.projects set created_by = gen_random_uuid() where slug = 'proyecto-pendiente'$q$, 'projects_created_by_fkey');

select pg_temp.expect_error($q$update public.project_builders set status = 'maybe' where position = 1$q$, 'project_builders_status_valid');

select pg_temp.expect_error($q$update public.project_needs set title = 'ab' where title = 'Datos de prueba'$q$, 'project_needs_title_len');
select pg_temp.expect_error($q$update public.project_needs set detail = repeat('x', 201) where title = 'Datos de prueba'$q$, 'project_needs_detail_len');
select pg_temp.expect_error($q$update public.project_needs set status = 'closed' where title = 'Datos de prueba'$q$, 'project_needs_status_valid');

select pg_temp.expect_error($q$update public.builder_milestones set source = 'otro' where label = 'Asistió al hackathon'$q$, 'builder_milestones_source_valid');
select pg_temp.expect_error($q$update public.builder_milestones set label = 'ab' where label = 'Asistió al hackathon'$q$, 'builder_milestones_label_len');
select pg_temp.expect_error($q$update public.builder_milestones set url = 'http://x.co' where label = 'Asistió al hackathon'$q$, 'builder_milestones_url_https');

select pg_temp.expect_error($q$insert into public.talk_recordings values ('2026-1-3', 'https://youtu.be/abc')$q$, 'talk_recordings_date_key_format');
select pg_temp.expect_error($q$insert into public.talk_recordings values ('2026-11-10', 'https://vimeo.com/1')$q$, 'talk_recordings_youtube_url');

select pg_temp.expect_error(
  $q$insert into private.builder_contacts (builder_id, email, share_email) values ('10000000-0000-0000-0000-000000000003', 'l@x.co', false)$q$,
  'builder_contacts_share_one');
select pg_temp.expect_error(
  $q$insert into private.builder_claims (builder_id, email) values ('10000000-0000-0000-0000-000000000003', 'Luis@Example.com')$q$,
  'builder_claims_email_lower');

-- Borrar un builder borra sus hitos, contactos y claims; el proyecto queda sin created_by.
do $$
begin
  update public.projects set created_by = '10000000-0000-0000-0000-000000000003' where slug = 'proyecto-publico';
  delete from public.builders where handle = 'luis-invitado';
  assert (select created_by from public.projects where slug = 'proyecto-publico') is null, 'created_by on delete set null';
  assert not exists (select 1 from private.builder_claims where email = 'luis@example.com'), 'claims en cascada';
  -- se vuelve a crear para lo que sigue
  insert into public.builders (id, handle, display_name, status, pinned_rank)
    values ('10000000-0000-0000-0000-000000000003', 'luis-invitado', 'Luis Invitado', 'published', 2);
  insert into public.project_builders (project_id, builder_id, position, status)
    values ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003', 1, 'invited');
end $$;

-- ---------------------------------------------------------------- base anterior (con categories)
-- Datos de antes de la migración: proyecto con categories y sin topics, un
-- proyecto publicado que solo tenía `otro`, y envíos anónimos con contacto.
-- Se vuelve al esquema de antes de 20261212120000_red_retire_anon_submit.sql: la
-- columna `categories` (con su constraint) existe y el trigger no.
alter table public.projects add column categories text[] not null default '{}';
alter table public.projects drop constraint projects_topics_valid;

insert into public.builders (id, handle, display_name) values
  ('10000000-0000-0000-0000-000000000005', 'vieja-uno', 'Vieja Uno'),
  ('10000000-0000-0000-0000-000000000006', 'vieja-dos', 'Vieja Dos'),
  ('10000000-0000-0000-0000-000000000007', 'vieja-tres', 'Vieja Tres');

insert into public.projects (id, slug, title, one_liner, problem, stage, categories, repo_url, status) values
  ('20000000-0000-0000-0000-000000000003', 'viejo-salud', 'Viejo salud', 'Una línea',
   'Un problema real con suficiente detalle.', 'idea', '{salud-educacion}', 'https://x.co', 'pending'),
  ('20000000-0000-0000-0000-000000000004', 'viejo-otro', 'Viejo otro', 'Una línea',
   'Un problema real con suficiente detalle.', 'idea', '{otro}', 'https://x.co', 'published');

insert into public.project_builders (project_id, builder_id, position) values
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000005', 0),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000006', 1),
  ('20000000-0000-0000-0000-000000000004', '10000000-0000-0000-0000-000000000007', 0);

insert into private.project_submissions (project_id, contact, consent_publish, consent_team, ip_hash) values
  ('20000000-0000-0000-0000-000000000003', ' Vieja@Example.com ', true, true, 'ip-hash-aaaaaaaaaaaaaaaa'),
  ('20000000-0000-0000-0000-000000000004', '+502 5555-1234', true, true, 'ip-hash-bbbbbbbbbbbbbbbb');

-- Aplicar la migración sobre esos datos (y una segunda vez: es idempotente).
\ir ../migrations/20261210120000_red_entrega_1.sql
\ir ../migrations/20261210120000_red_entrega_1.sql

do $$
begin
  assert (select topics from public.projects where slug = 'viejo-salud') = '{salud,educacion}', 'salud-educacion → salud, educacion';
  assert (select topics from public.projects where slug = 'viejo-otro') = '{}', 'otro → sin temas';
  assert (select created_by from public.projects where slug = 'viejo-salud') = '10000000-0000-0000-0000-000000000005',
    'created_by = builder en position 0';
  assert (select status from public.project_builders where builder_id = '10000000-0000-0000-0000-000000000006') = 'accepted',
    'vínculos existentes quedan accepted';
  -- Solo quien envió (position 0) recibe el claim, con el correo en minúsculas.
  assert (select array_agg(email) from private.builder_claims where builder_id = '10000000-0000-0000-0000-000000000005')
         = array['vieja@example.com'], 'un claim para quien envió, con el correo en minúsculas';
  assert not exists (select 1 from private.builder_claims where builder_id = '10000000-0000-0000-0000-000000000006'),
    'el resto del equipo no recibe claim';
  assert not exists (select 1 from private.builder_claims where builder_id = '10000000-0000-0000-0000-000000000007'),
    'contacto que no es correo (WhatsApp) no crea claim';
  assert (select count(*) from private.builder_claims where lower(email) = 'vieja@example.com') = 1,
    'el correo del envío reclama un solo perfil';
  assert (select status from public.builders where handle = 'vieja-uno') = 'pending', 'builders del formulario siguen pending';
  -- El publicado sin temas no rompe la migración: la constraint queda sin validar.
  assert (select not convalidated from pg_constraint where conname = 'projects_topics_valid'), 'constraint not valid con datos viejos';
  assert exists (select 1 from pg_trigger where tgname = 'projects_topics_from_categories'), 'trigger de categorías creado por la migración vieja';
end $$;

-- La constraint sigue aplicando a escrituras nuevas.
select pg_temp.expect_error($q$update public.projects set title = 'Viejo otro 2' where slug = 'viejo-otro'$q$, 'projects_topics_valid');

-- Sin filas que la violen, la siguiente aplicación la valida.
update public.projects set status = 'hidden' where slug = 'viejo-otro';
\ir ../migrations/20261210120000_red_entrega_1.sql
do $$
begin
  assert (select convalidated from pg_constraint where conname = 'projects_topics_valid'), 'constraint validada';
  assert (select count(*) from private.builder_claims where builder_id in (
            '10000000-0000-0000-0000-000000000005', '10000000-0000-0000-0000-000000000006',
            '10000000-0000-0000-0000-000000000007')) = 1,
    'volver a aplicar la migración no agrega claims';
end $$;

-- ---------------------------------------------------------------- retiro del formulario anónimo
-- 20261212120000 sobre esa base: borra categories, el trigger y submit_project; valida la constraint.
\ir ../migrations/20261212120000_red_retire_anon_submit.sql
\ir ../migrations/20261212120000_red_retire_anon_submit.sql

do $$
begin
  assert not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'projects' and column_name = 'categories'), 'categories borrada';
  assert not exists (select 1 from pg_trigger where tgname = 'projects_topics_from_categories'), 'trigger borrado';
  assert to_regprocedure('private.categories_to_topics(text[])') is null, 'categories_to_topics borrada';
  assert to_regprocedure('public.submit_project(text, jsonb, jsonb, text)') is null, 'submit_project borrada';
  assert (select convalidated from pg_constraint where conname = 'projects_topics_valid'), 'constraint validada al retirar';
  assert (select topics from public.projects where slug = 'viejo-salud') = '{salud,educacion}', 'los temas se conservan';
  assert exists (select 1 from private.project_submissions), 'el historial de envíos se conserva';
end $$;

-- ---------------------------------------------------------------- helpers
do $$
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  assert private.current_builder_id() = '10000000-0000-0000-0000-000000000001', 'current_builder_id de A';
  assert not private.is_admin(), 'A no es admin';
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
  assert private.is_admin(), 'B es admin';
  perform pg_temp.as_user(null);
  assert private.current_builder_id() is null, 'sin sesión no hay builder';
  assert not private.is_admin(), 'sin sesión no es admin';
end $$;

-- ---------------------------------------------------------------- lectura pública (anon)
set local role anon;

do $$
begin
  assert not exists (select 1 from public.builders where handle = 'ana-pendiente'), 'anon no ve builder pending';
  assert (select topics from public.builders where handle = 'beto-publico') = '{agentes,salud}', 'anon ve published con topics';
  assert (select books from public.builders where handle = 'beto-publico') = '{Sapiens}', 'anon ve books';
  assert (select pinned_rank from public.builders where handle = 'beto-publico') = 1, 'anon ve pinned_rank';
  assert (select speaker_key from public.builders where handle = 'beto-publico') = 'beto-publico', 'anon ve speaker_key';
  assert exists (select last_active_at from public.builders where handle = 'beto-publico'), 'anon ve last_active_at';

  assert (select count(*) from public.project_builders where project_id = '20000000-0000-0000-0000-000000000001') = 1,
    'anon no ve el vínculo invited';
  assert not exists (select 1 from public.projects where slug = 'proyecto-pendiente'), 'anon no ve proyecto pending';
  assert (select topics from public.projects where slug = 'proyecto-publico') = '{agentes}', 'anon ve topics del proyecto';
  assert (select count(*) from public.project_needs where project_id = '20000000-0000-0000-0000-000000000001') = 1,
    'anon ve búsquedas del publicado';
  assert not exists (select 1 from public.project_needs where project_id = '20000000-0000-0000-0000-000000000002'),
    'anon no ve búsquedas del pending';
  assert exists (select 1 from public.builder_milestones where builder_id = '10000000-0000-0000-0000-000000000002'),
    'anon ve hitos del published';
  assert not exists (select 1 from public.builder_milestones where builder_id = '10000000-0000-0000-0000-000000000001'),
    'anon no ve hitos del pending';
  assert (select youtube_url from public.talk_recordings where date_key = '2026-11-03') = 'https://www.youtube.com/watch?v=abc123',
    'anon ve grabaciones';
end $$;

select pg_temp.expect_error($q$select auth_user_id from public.builders$q$, 'permission denied');
select pg_temp.expect_error($q$insert into public.builders (handle, display_name) values ('nuevo-x', 'Nuevo')$q$, 'permission denied');
select pg_temp.expect_error(
  $q$insert into public.projects (slug, title, one_liner, problem, stage, topics, repo_url)
     values ('xx', 'xx', 'x', 'un problema de prueba suficientemente largo', 'idea', '{agro}', 'https://x.co')$q$,
  'permission denied');
select pg_temp.expect_error($q$insert into public.project_needs (project_id, title) values ('20000000-0000-0000-0000-000000000001', 'Algo')$q$, 'permission denied');
select pg_temp.expect_error($q$insert into public.builder_milestones (builder_id, happened_on, label, source) values ('10000000-0000-0000-0000-000000000002', current_date, 'Algo más', 'event')$q$, 'permission denied');
select pg_temp.expect_error($q$insert into public.talk_recordings values ('2026-11-10', 'https://youtu.be/abc')$q$, 'permission denied');
select pg_temp.expect_error($q$update public.project_builders set status = 'accepted'$q$, 'permission denied');
select pg_temp.expect_error($q$select * from private.builder_contacts$q$, 'permission denied');
select pg_temp.expect_error($q$select * from private.builder_claims$q$, 'permission denied');
select pg_temp.expect_error($q$select * from private.admins$q$, 'permission denied');
select pg_temp.expect_error($q$select private.current_builder_id()$q$, 'permission denied');
select pg_temp.expect_error($q$insert into storage.objects (bucket_id, name) values ('builder-avatars', 'x/y.jpg')$q$, 'row-level security');

reset role;

-- ---------------------------------------------------------------- persona A (pending, miembro de un proyecto pending)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
set local role authenticated;

do $$
begin
  assert exists (select 1 from public.builders where handle = 'ana-pendiente'), 'A ve su propio builder pending';
  assert not exists (select 1 from public.builders where handle = 'otra-pendiente'), 'A no ve otro builder pending';
  assert exists (select 1 from public.projects where slug = 'proyecto-pendiente'), 'A ve su proyecto pending';
  assert not exists (select 1 from public.projects where slug = 'viejo-salud'), 'A no ve un proyecto pending ajeno';
  assert (select count(*) from public.project_builders where project_id = '20000000-0000-0000-0000-000000000002') = 1,
    'A ve el equipo de su proyecto pending';
  assert (select count(*) from public.project_needs where project_id = '20000000-0000-0000-0000-000000000002') = 1,
    'A ve las búsquedas de su proyecto pending';
  assert (select count(*) from public.project_builders where project_id = '20000000-0000-0000-0000-000000000001') = 1,
    'A (no miembro) no ve el invited del proyecto publicado';
end $$;

select pg_temp.expect_error($q$select auth_user_id from public.builders$q$, 'permission denied');
select pg_temp.expect_error($q$update public.builders set display_name = 'Otra cosa'$q$, 'permission denied');
select pg_temp.expect_error($q$update public.projects set title = 'Otra cosa'$q$, 'permission denied');
select pg_temp.expect_error($q$delete from public.project_needs$q$, 'permission denied');
select pg_temp.expect_error($q$select * from private.builder_contacts$q$, 'permission denied');
select pg_temp.expect_error($q$select * from private.builder_claims$q$, 'permission denied');
select pg_temp.expect_error($q$select * from private.admins$q$, 'permission denied');

-- Storage: solo en su carpeta y en los buckets de la red.
insert into storage.objects (bucket_id, name) values ('builder-avatars', '00000000-0000-0000-0000-00000000000a/x.jpg');
insert into storage.objects (bucket_id, name) values ('project-covers', '00000000-0000-0000-0000-00000000000a/c.jpg');
select pg_temp.expect_error(
  $q$insert into storage.objects (bucket_id, name) values ('builder-avatars', '00000000-0000-0000-0000-00000000000b/x.jpg')$q$,
  'row-level security');
select pg_temp.expect_error(
  $q$insert into storage.objects (bucket_id, name) values ('builder-avatars', 'x.jpg')$q$,
  'row-level security');
select pg_temp.expect_error(
  $q$insert into storage.objects (bucket_id, name) values ('speaker-photos', '00000000-0000-0000-0000-00000000000a/x.jpg')$q$,
  'row-level security');
select pg_temp.expect_error(
  $q$update storage.objects set name = '00000000-0000-0000-0000-00000000000b/x.jpg' where name = '00000000-0000-0000-0000-00000000000a/x.jpg'$q$,
  'row-level security');
update storage.objects set name = '00000000-0000-0000-0000-00000000000a/y.jpg' where name = '00000000-0000-0000-0000-00000000000a/x.jpg';

reset role;

-- Un objeto de B en su carpeta: A no lo ve, no lo cambia ni lo borra.
insert into storage.objects (bucket_id, name) values ('builder-avatars', '00000000-0000-0000-0000-00000000000b/b.jpg');
set local role authenticated;
do $$
declare
  n integer;
begin
  update storage.objects set name = '00000000-0000-0000-0000-00000000000a/robada.jpg' where name = '00000000-0000-0000-0000-00000000000b/b.jpg';
  get diagnostics n = row_count;
  assert n = 0, 'A no cambia el objeto de B';
  delete from storage.objects where name = '00000000-0000-0000-0000-00000000000b/b.jpg';
  get diagnostics n = row_count;
  assert n = 0, 'A no borra el objeto de B';
  delete from storage.objects where name = '00000000-0000-0000-0000-00000000000a/y.jpg';
  get diagnostics n = row_count;
  assert n = 1, 'A borra su objeto';
end $$;
reset role;

do $$
begin
  assert exists (select 1 from storage.objects where name = '00000000-0000-0000-0000-00000000000b/b.jpg'), 'el objeto de B sigue';
  assert (select public and file_size_limit = 2097152 and allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
          from storage.buckets where id = 'builder-avatars'), 'bucket builder-avatars público, 2 MB, imágenes';
end $$;

-- ---------------------------------------------------------------- persona B (published, miembro del proyecto publicado)
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
set local role authenticated;

do $$
begin
  assert (select count(*) from public.project_builders where project_id = '20000000-0000-0000-0000-000000000001') = 2,
    'B (miembro) ve el invited de su proyecto';
  assert not exists (select 1 from public.projects where slug = 'proyecto-pendiente'), 'B no ve el pending de A';
  assert not exists (select 1 from public.builders where handle = 'ana-pendiente'), 'B no ve el builder pending de A';
end $$;

reset role;

-- Un solo FK project_builders -> builders (si no, los embeds de PostgREST dan PGRST201).
do $$
begin
  assert (select count(*) from pg_constraint
          where contype = 'f'
            and conrelid = 'public.project_builders'::regclass
            and confrelid = 'public.builders'::regclass) = 1,
    'exactamente una FK de project_builders a builders';
end $$;

select 'red_entrega_1_schema_test: OK' as result;

rollback;
