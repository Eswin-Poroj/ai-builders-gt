-- Pruebas de 20261229120000_admin.sql (panel /admin). Corre dentro de una
-- transacción y la revierte. Termina con "admin_test: OK"; cualquier fallo
-- aborta con el motivo.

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

grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- ---------------------------------------------------------------- datos
-- Ana es dueña de roya (pending) y de hermes (published). Dora está invitada
-- a roya; Fito es miembro aceptado pero su perfil está oculto. Eva es admin.
-- Beto no tiene permisos.
insert into auth.users (id, email, email_confirmed_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ana@example.com', now()),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'beto@example.com', now()),
  ('dddddddd-0000-0000-0000-000000000004', 'dora@example.com', now()),
  ('eeeeeeee-0000-0000-0000-000000000005', 'eva@example.com', now()),
  ('ffffffff-0000-0000-0000-000000000006', 'fito@example.com', now());

insert into private.admins (user_id) values ('eeeeeeee-0000-0000-0000-000000000005');

insert into public.builders (id, handle, display_name, status, auth_user_id, avatar_path) values
  ('a0000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'published', 'aaaaaaaa-0000-0000-0000-000000000001', 'x/a.jpg'),
  ('a0000000-0000-0000-0000-000000000002', 'beto', 'Beto', 'published', 'bbbbbbbb-0000-0000-0000-000000000002', 'x/b.jpg'),
  ('a0000000-0000-0000-0000-000000000004', 'dora', 'Dora', 'published', 'dddddddd-0000-0000-0000-000000000004', 'x/d.jpg'),
  ('a0000000-0000-0000-0000-000000000006', 'fito', 'Fito', 'hidden', 'ffffffff-0000-0000-0000-000000000006', 'x/f.jpg');

insert into public.projects (id, slug, title, one_liner, problem, stage, topics, repo_url, status, created_by, submitted_at) values
  ('b0000000-0000-0000-0000-000000000001', 'roya', 'Ojo de Roya', 'Detecta la roya del café',
   'Los caficultores se enteran de la roya cuando ya perdieron la cosecha.', 'prototipo', '{agentes}', 'https://github.com/x/roya', 'pending',
   'a0000000-0000-0000-0000-000000000001', now() - interval '2 days'),
  ('b0000000-0000-0000-0000-000000000002', 'hermes', 'Hermes', 'Robot para enseñar robótica',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'prototipo', '{robots}', 'https://github.com/x/hermes', 'published',
   'a0000000-0000-0000-0000-000000000001', now() - interval '30 days'),
  ('b0000000-0000-0000-0000-000000000003', 'tutor', 'Tutor', 'Tutor de matemática por WhatsApp',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'idea', '{agentes}', 'https://github.com/x/tutor', 'pending',
   'a0000000-0000-0000-0000-000000000002', now() - interval '5 hours');

insert into public.project_builders (project_id, builder_id, role, position, status) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Dueña', 0, 'accepted'),
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000004', null, 1, 'invited'),
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000006', null, 2, 'accepted'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Dueña', 0, 'accepted'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000002', 'Dueño', 0, 'accepted');

insert into public.project_needs (project_id, title, status, position) values
  ('b0000000-0000-0000-0000-000000000001', 'Alguien que lo pruebe en una finca', 'open', 0);

-- ---------------------------------------------------------------- permisos
do $$
declare
  v_fn regprocedure;
  v_admin_fns regprocedure[] := array[
    'public.am_i_admin()', 'public.admin_overview()', 'public.admin_projects_queue()',
    'public.admin_review_project(text, text, text)', 'public.my_rejection_notes()'
  ]::regprocedure[];
begin
  foreach v_fn in array v_admin_fns loop
    assert (select prosecdef from pg_proc where oid = v_fn), v_fn || ' es security definer';
    assert (select proconfig = array['search_path=""'] from pg_proc where oid = v_fn), v_fn || ' con search_path vacío';
    assert has_function_privilege('authenticated', v_fn, 'execute'), 'authenticated ejecuta ' || v_fn;
    assert not has_function_privilege('anon', v_fn, 'execute'), 'anon no ejecuta ' || v_fn;
  end loop;
  v_fn := 'public.rejection_notification(uuid)'::regprocedure;
  assert (select prosecdef from pg_proc where oid = v_fn), 'rejection_notification es security definer';
  assert has_function_privilege('service_role', v_fn, 'execute'), 'service_role ejecuta rejection_notification';
  assert not has_function_privilege('authenticated', v_fn, 'execute'), 'authenticated no ejecuta rejection_notification';
  assert not has_function_privilege('anon', v_fn, 'execute'), 'anon no ejecuta rejection_notification';

  assert not has_table_privilege('authenticated', 'private.admin_actions', 'select'), 'admin_actions es privada';
  assert not has_table_privilege('authenticated', 'private.project_reviews', 'select'), 'project_reviews es privada';
end $$;

-- ---------------------------------------------------------------- sin permisos
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$ begin assert public.am_i_admin() = false, 'Beto no es admin'; end $$;
select pg_temp.expect_error($q$select public.admin_overview()$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.admin_projects_queue()$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.admin_review_project('roya', 'publish', null)$q$, 'FORBIDDEN');
select pg_temp.as_user(null);
do $$ begin assert public.am_i_admin() = false, 'sin sesión no es admin'; end $$;
select pg_temp.expect_error($q$select public.admin_overview()$q$, 'FORBIDDEN');
reset role;

-- ---------------------------------------------------------------- admin: lectura
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
do $$
declare
  v jsonb;
  q jsonb;
begin
  assert public.am_i_admin() = true, 'Eva es admin';
  v := public.admin_overview();
  assert (v ->> 'projects_pending')::int = 2, 'dos en revisión: ' || v;
  assert (v ->> 'email_cap')::int = 80, 'tope 80: ' || v;
  assert v ? 'talks_new' and v ? 'reports_open' and v ? 'emails_today' and v ? 'last_decision_at', 'claves del inicio: ' || v;
  assert v -> 'last_decision_at' = 'null'::jsonb, 'sin decisiones todavía: ' || v;

  q := public.admin_projects_queue();
  assert jsonb_array_length(q) = 2, 'solo los pending: ' || q;
  assert q -> 0 ->> 'slug' = 'roya', 'el más viejo primero: ' || q;
  assert q -> 0 -> 'needs' -> 0 ->> 'title' = 'Alguien que lo pruebe en una finca', 'trae lo que busca: ' || q;
  assert jsonb_array_length(q -> 0 -> 'team') = 2, 'el equipo son los aceptados: ' || (q -> 0 -> 'team');
  assert (q -> 0 ->> 'first_project')::boolean = false, 'Ana ya tiene hermes publicado';
  assert (q -> 1 ->> 'first_project')::boolean = true, 'el primero de Beto';
  assert q -> 0 ->> 'repo_url' = 'https://github.com/x/roya', 'trae los links';
  -- 20261230120000_admin_temporada.sql: el nombre de quien lo creó.
  assert q -> 0 ->> 'creator_name' = 'Ana' and q -> 1 ->> 'creator_name' = 'Beto', 'quien lo creó: ' || q::text;
end $$;
reset role;

-- ---------------------------------------------------------------- admin: decisiones
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.admin_review_project('roya', 'reject', null)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_review_project('roya', 'reject', '   corto  ')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_review_project('roya', 'reject', repeat('a', 501))$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_review_project('roya', 'borrar', null)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_review_project('no-existe', 'publish', null)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_review_project('hermes', 'publish', null)$q$, 'CONFLICT');
select pg_temp.expect_error($q$select public.admin_review_project('roya', 'undo', null)$q$, 'CONFLICT');

create temp table rejected_action (id uuid);
grant all on rejected_action to authenticated, service_role;

do $$
declare
  v jsonb;
begin
  v := public.admin_review_project('roya', 'reject', '  Falta un link a un demo que funcione.  ');
  assert v ->> 'status' = 'rejected', 'rechazado: ' || v;
  assert v ->> 'action_id' is not null, 'devuelve la acción: ' || v;
  insert into rejected_action values ((v ->> 'action_id')::uuid);

  v := public.admin_review_project('tutor', 'publish', null);
  assert v ->> 'status' = 'published', 'publicado: ' || v;
end $$;
select pg_temp.expect_error($q$select public.admin_review_project('roya', 'publish', null)$q$, 'CONFLICT');
reset role;

do $$
declare
  r record;
begin
  select status, reviewed_at, published_at into r from public.projects where slug = 'roya';
  assert r.status = 'rejected' and r.reviewed_at is not null, 'roya rechazado con fecha';
  assert (select note from private.project_reviews where project_id = 'b0000000-0000-0000-0000-000000000001')
    = 'Falta un link a un demo que funcione.', 'el motivo recortado';
  select status, reviewed_at, published_at into r from public.projects where slug = 'tutor';
  assert r.status = 'published' and r.published_at is not null, 'tutor publicado con published_at';
  assert (select count(*) from private.admin_actions) = 2, 'dos decisiones registradas';
  assert (select action from private.admin_actions a where a.target_id = 'b0000000-0000-0000-0000-000000000003') = 'project.publish', 'acción project.publish';
  assert (select admin_user_id from private.admin_actions a join rejected_action ra on ra.id = a.id)
    = 'eeeeeeee-0000-0000-0000-000000000005', 'quién decidió';
  assert (select action from private.admin_actions a join rejected_action ra on ra.id = a.id) = 'project.reject', 'acción project.reject';
end $$;

-- ---------------------------------------------------------------- correo de rechazo
set local role service_role;
do $$
declare
  v jsonb;
begin
  v := public.rejection_notification((select id from rejected_action));
  assert v -> 'project' ->> 'slug' = 'roya', 'el proyecto: ' || v;
  assert v ->> 'note' = 'Falta un link a un demo que funcione.', 'el motivo: ' || v;
  assert jsonb_array_length(v -> 'recipients') = 1, 'solo Ana (no la invitada ni el oculto): ' || v;
  assert v -> 'recipients' -> 0 ->> 'email' = 'ana@example.com' and v -> 'recipients' -> 0 ->> 'name' = 'Ana', 'Ana: ' || v;
  assert public.rejection_notification(gen_random_uuid()) is null, 'una acción que no existe da null';
end $$;
reset role;

-- ---------------------------------------------------------------- motivo para el equipo
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
do $$
declare
  v jsonb := public.my_rejection_notes();
begin
  assert v ->> 'roya' = 'Falta un link a un demo que funcione.', 'Ana ve su motivo: ' || v;
  assert not v ? 'hermes', 'solo los rechazados: ' || v;
end $$;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$ begin assert public.my_rejection_notes() = '{}'::jsonb, 'Beto no ve motivos ajenos'; end $$;
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
do $$ begin assert public.my_rejection_notes() = '{}'::jsonb, 'una invitada no ve el motivo'; end $$;
reset role;

-- ---------------------------------------------------------------- deshacer
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
do $$
declare
  v jsonb;
begin
  v := public.admin_review_project('roya', 'undo', null);
  assert v ->> 'status' = 'pending', 'deshacer el rechazo: ' || v;
  v := public.admin_review_project('tutor', 'undo', null);
  assert v ->> 'status' = 'pending', 'deshacer la publicación: ' || v;
  v := public.admin_overview();
  assert (v ->> 'projects_pending')::int = 2, 'de nuevo dos en revisión: ' || v;
  assert v -> 'last_decision_at' <> 'null'::jsonb, 'ya hay una última decisión: ' || v;
end $$;
reset role;

do $$
begin
  assert (select published_at from public.projects where slug = 'tutor') is null, 'deshacer la publicación borra published_at';
  assert (select count(*) from private.admin_actions where action = 'project.undo') = 2, 'deshacer queda registrado';
end $$;
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
do $$ begin assert public.my_rejection_notes() = '{}'::jsonb, 'en revisión de nuevo: sin motivo visible'; end $$;
reset role;

-- ================================================================ parte B
-- Propuestas, reportes, moderación, búsqueda e historial.
insert into private.talk_proposals (id, title, takeaways, level, format, speaker_name, bio, photo_path, preferred_dates, contact, recording_consent, created_at) values
  ('d0000000-0000-0000-0000-000000000001', 'Agentes que leen facturas', '{Cómo medir}', 'construye', 'charla', 'Andrea Tzoc',
   'Data engineer en Xela, arma extractores de facturas.', 'p/andrea.jpg', '{2027-01-26,2027-02-02}', 'andrea@example.com', true, now() - interval '3 days'),
  ('d0000000-0000-0000-0000-000000000002', 'Otra charla nueva', '{Algo}', 'empieza', 'demo', 'Luis',
   'Una bio con suficiente texto para pasar el mínimo.', 'p/luis.jpg', '{2027-01-05}', 'luis@example.com', true, now() - interval '1 day');

insert into public.comments (id, project_id, builder_id, body, client_key) values
  ('c1000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002',
   'Mi agencia hace landing pages desde Q499', gen_random_uuid()),
  ('c1000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000004',
   'Qué buen proyecto', gen_random_uuid());

insert into private.reports (id, comment_id, project_id, reporter_id, reason) values
  ('e0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', null, 'a0000000-0000-0000-0000-000000000004', 'spam'),
  ('e0000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000001', null, 'a0000000-0000-0000-0000-000000000001', null),
  ('e0000000-0000-0000-0000-000000000003', null, 'b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 'no es suyo');

do $$
declare
  v_fn regprocedure;
  v_admin_fns regprocedure[] := array[
    'public.admin_talk_proposals(text)', 'public.admin_decide_talk(uuid, text, text)',
    'public.admin_reports(boolean)', 'public.admin_resolve_report(uuid, text)',
    'public.admin_search(text)', 'public.admin_moderate(text, uuid, boolean)', 'public.admin_history(integer)'
  ]::regprocedure[];
begin
  foreach v_fn in array v_admin_fns loop
    assert (select prosecdef from pg_proc where oid = v_fn), v_fn || ' es security definer';
    assert (select proconfig = array['search_path=""'] from pg_proc where oid = v_fn), v_fn || ' con search_path vacío';
    assert has_function_privilege('authenticated', v_fn, 'execute'), 'authenticated ejecuta ' || v_fn;
    assert not has_function_privilege('anon', v_fn, 'execute'), 'anon no ejecuta ' || v_fn;
  end loop;
end $$;

set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.expect_error($q$select public.admin_talk_proposals('nueva')$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.admin_decide_talk('d0000000-0000-0000-0000-000000000001', 'accept', null)$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.admin_reports(true)$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.admin_resolve_report('e0000000-0000-0000-0000-000000000001', 'hide')$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.admin_search('hermes')$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.admin_moderate('comment', 'c1000000-0000-0000-0000-000000000002', false)$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.admin_history(10)$q$, 'FORBIDDEN');
reset role;

-- ---------------------------------------------------------------- charlas
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.admin_talk_proposals('otra')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_decide_talk('d0000000-0000-0000-0000-000000000001', 'borrar', null)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_decide_talk('d0000000-0000-0000-0000-000000000001', 'accept', repeat('a', 501))$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_decide_talk(gen_random_uuid(), 'accept', null)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_decide_talk('d0000000-0000-0000-0000-000000000001', 'undo', null)$q$, 'CONFLICT');
do $$
declare
  v jsonb;
begin
  v := public.admin_talk_proposals('nueva');
  assert jsonb_array_length(v) = 2, 'dos nuevas: ' || v;
  assert v -> 0 ->> 'speaker_name' = 'Andrea Tzoc', 'trae el speaker';
  assert v -> 0 -> 'preferred_dates' -> 0 #>> '{}' = '2027-01-26', 'trae las fechas: ' || (v -> 0 -> 'preferred_dates');
  assert v -> 0 ->> 'photo_path' = 'p/andrea.jpg' and v -> 0 ->> 'contact' = 'andrea@example.com', 'foto y contacto';

  v := public.admin_decide_talk('d0000000-0000-0000-0000-000000000001', 'accept', '  Fijar el 26  ');
  assert v ->> 'status' = 'aceptada' and v ->> 'action_id' is not null, 'aceptada: ' || v;
  assert jsonb_array_length(public.admin_talk_proposals('nueva')) = 1, 'queda una nueva';
  assert jsonb_array_length(public.admin_talk_proposals('aceptada')) = 1, 'una aceptada';
  v := public.admin_decide_talk('d0000000-0000-0000-0000-000000000002', 'discard', null);
  assert v ->> 'status' = 'descartada', 'descartada: ' || v;
end $$;
select pg_temp.expect_error($q$select public.admin_decide_talk('d0000000-0000-0000-0000-000000000001', 'discard', null)$q$, 'CONFLICT');
do $$
declare
  v jsonb := public.admin_decide_talk('d0000000-0000-0000-0000-000000000002', 'undo', null);
begin
  assert v ->> 'status' = 'nueva', 'deshacer el descarte: ' || v;
end $$;
reset role;
do $$
begin
  assert (select notes from private.talk_proposals where id = 'd0000000-0000-0000-0000-000000000001') = 'Fijar el 26', 'la nota interna';
  assert (select count(*) from private.admin_actions where action like 'talk.%') = 3, 'tres decisiones de charlas';
end $$;

-- ---------------------------------------------------------------- reportes
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.admin_resolve_report('e0000000-0000-0000-0000-000000000001', 'borrar')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_resolve_report(gen_random_uuid(), 'hide')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_resolve_report('e0000000-0000-0000-0000-000000000001', 'undo')$q$, 'CONFLICT');
do $$
declare
  v jsonb;
  r jsonb;
begin
  v := public.admin_reports(true);
  assert jsonb_array_length(v) = 3, 'tres abiertos: ' || v;
  select x into r from jsonb_array_elements(v) x where x ->> 'id' = 'e0000000-0000-0000-0000-000000000001';
  assert r -> 'comment' ->> 'body' = 'Mi agencia hace landing pages desde Q499', 'el comentario: ' || r;
  assert r -> 'comment' ->> 'author_name' = 'Beto', 'quién lo escribió: ' || r;
  assert (r -> 'comment' ->> 'author_first_comment')::boolean = true, 'su primer comentario: ' || r;
  assert r -> 'project' ->> 'slug' = 'hermes', 'en qué proyecto: ' || r;
  assert r ->> 'reporter_name' = 'Dora' and r ->> 'reason' = 'spam', 'quién y por qué: ' || r;
  assert (r ->> 'same_target_count')::int = 2, 'dos reportes del mismo comentario: ' || r;
  select x into r from jsonb_array_elements(v) x where x ->> 'id' = 'e0000000-0000-0000-0000-000000000003';
  assert r -> 'comment' = 'null'::jsonb and r -> 'project' ->> 'slug' = 'hermes', 'reporte de un proyecto: ' || r;

  v := public.admin_resolve_report('e0000000-0000-0000-0000-000000000001', 'hide');
  assert v ->> 'resolution' = 'hidden', 'ocultado: ' || v;
  assert jsonb_array_length(public.admin_reports(true)) = 2, 'quedan dos abiertos';
  assert jsonb_array_length(public.admin_reports(false)) = 1, 'uno resuelto';

  v := public.admin_resolve_report('e0000000-0000-0000-0000-000000000003', 'dismiss');
  assert v ->> 'resolution' = 'dismissed', 'descartado: ' || v;
  assert (select status from public.projects where slug = 'hermes') = 'published', 'descartar no toca el proyecto';
end $$;
reset role;
do $$ begin
  assert (select status from public.comments where id = 'c1000000-0000-0000-0000-000000000001') = 'hidden', 'el comentario queda oculto';
end $$;
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.admin_resolve_report('e0000000-0000-0000-0000-000000000001', 'dismiss')$q$, 'CONFLICT');
do $$
declare
  v jsonb := public.admin_resolve_report('e0000000-0000-0000-0000-000000000001', 'undo');
begin
  assert v -> 'resolution' = 'null'::jsonb, 'reabierto: ' || v;
end $$;
reset role;
do $$
begin
  assert (select resolved_at from private.reports where id = 'e0000000-0000-0000-0000-000000000001') is null, 'abierto de nuevo';
  assert (select status from public.comments where id = 'c1000000-0000-0000-0000-000000000001') = 'visible', 'deshacer lo vuelve a mostrar';
  assert (select resolved_by from private.reports where id = 'e0000000-0000-0000-0000-000000000003') = 'eeeeeeee-0000-0000-0000-000000000005', 'quién resolvió';
end $$;

-- ---------------------------------------------------------------- moderar
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.admin_moderate('otra', 'c1000000-0000-0000-0000-000000000002', false)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_moderate('comment', gen_random_uuid(), false)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_moderate('comment', 'c1000000-0000-0000-0000-000000000002', true)$q$, 'CONFLICT');
select pg_temp.expect_error($q$select public.admin_moderate('project', 'b0000000-0000-0000-0000-000000000001', false)$q$, 'CONFLICT');
do $$
declare
  v jsonb;
begin
  v := public.admin_moderate('comment', 'c1000000-0000-0000-0000-000000000002', false);
  assert v ->> 'status' = 'hidden', 'comentario oculto: ' || v;
  v := public.admin_moderate('comment', 'c1000000-0000-0000-0000-000000000002', true);
  assert v ->> 'status' = 'visible', 'comentario visible: ' || v;
  v := public.admin_moderate('project', 'b0000000-0000-0000-0000-000000000002', false);
  assert v ->> 'status' = 'hidden', 'proyecto oculto: ' || v;
  v := public.admin_moderate('project', 'b0000000-0000-0000-0000-000000000002', true);
  assert v ->> 'status' = 'published', 'proyecto visible: ' || v;
  v := public.admin_moderate('builder', 'a0000000-0000-0000-0000-000000000002', false);
  assert v ->> 'status' = 'hidden', 'perfil oculto: ' || v;
  v := public.admin_moderate('builder', 'a0000000-0000-0000-0000-000000000002', true);
  assert v ->> 'status' = 'published', 'perfil visible: ' || v;
end $$;
reset role;
-- Un perfil pending (sin terminar) no se oculta ni se muestra desde el panel.
update public.builders set status = 'pending' where handle = 'fito';
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.admin_moderate('builder', 'a0000000-0000-0000-0000-000000000006', false)$q$, 'CONFLICT');
select pg_temp.expect_error($q$select public.admin_moderate('builder', 'a0000000-0000-0000-0000-000000000006', true)$q$, 'CONFLICT');
reset role;

-- ---------------------------------------------------------------- buscar e historial
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.admin_search('a')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_search('  b  ')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_history(0)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_history(101)$q$, 'VALIDATION');
do $$
declare
  v jsonb;
  h jsonb;
begin
  v := public.admin_search('herm');
  assert jsonb_array_length(v -> 'projects') = 1 and v -> 'projects' -> 0 ->> 'slug' = 'hermes', 'proyecto: ' || v;
  v := public.admin_search('Beto');
  assert v -> 'builders' -> 0 ->> 'handle' = 'beto', 'perfil por nombre: ' || v;
  v := public.admin_search('landing');
  assert v -> 'comments' -> 0 ->> 'project_slug' = 'hermes', 'comentario: ' || v;
  v := public.admin_search('100%_x');
  assert jsonb_array_length(v -> 'projects') = 0 and jsonb_array_length(v -> 'builders') = 0, 'los comodines se escapan: ' || v;

  h := public.admin_history(5);
  assert jsonb_array_length(h) = 5, 'respeta el límite: ' || h;
  assert (h -> 0 ->> 'created_at')::timestamptz >= (h -> 4 ->> 'created_at')::timestamptz, 'de la más nueva a la más vieja';
  assert h -> 0 ->> 'admin_name' is not null and h -> 0 ->> 'target_label' is not null, 'quién y sobre qué: ' || (h -> 0)::text;
  assert h -> 0 ->> 'action' = 'moderate.show', 'la última fue mostrar el perfil: ' || (h -> 0)::text;
end $$;
reset role;

select 'admin_test: OK';
rollback;
