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

select 'admin_test: OK';
rollback;
