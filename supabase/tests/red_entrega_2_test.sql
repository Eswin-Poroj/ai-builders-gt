-- Pruebas de 20261228120000_red_entrega_2.sql (reacciones, comentarios,
-- reportes y tope de correos). Corre dentro de una transacción y la revierte.
-- Termina con "red_entrega_2_test: OK"; cualquier fallo aborta con el motivo.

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
-- Ana es dueña de hermes. Beto y Dora tienen perfil publicado. Ceci, pending.
insert into auth.users (id, email, email_confirmed_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ana@example.com', now()),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'beto@example.com', now()),
  ('cccccccc-0000-0000-0000-000000000003', 'ceci@example.com', now()),
  ('dddddddd-0000-0000-0000-000000000004', 'dora@example.com', now());

insert into public.builders (id, handle, display_name, status, auth_user_id, avatar_path) values
  ('a0000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'published', 'aaaaaaaa-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001/a.jpg'),
  ('a0000000-0000-0000-0000-000000000002', 'beto', 'Beto', 'published', 'bbbbbbbb-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000002/b.jpg'),
  ('a0000000-0000-0000-0000-000000000003', 'ceci', 'Ceci', 'pending', 'cccccccc-0000-0000-0000-000000000003', null),
  ('a0000000-0000-0000-0000-000000000004', 'dora', 'Dora', 'published', 'dddddddd-0000-0000-0000-000000000004', 'dddddddd-0000-0000-0000-000000000004/d.jpg');

insert into private.builder_contacts (builder_id, email, whatsapp, linkedin_url, share_email, share_whatsapp, share_linkedin, notify_offers, notify_comments) values
  ('a0000000-0000-0000-0000-000000000001', 'ana@example.com', null, null, true, false, false, true, true),
  ('a0000000-0000-0000-0000-000000000002', 'beto@example.com', '+50255550000', 'https://www.linkedin.com/in/beto', false, true, true, true, true);

insert into public.projects (id, slug, title, one_liner, problem, stage, topics, repo_url, status, created_by) values
  ('b0000000-0000-0000-0000-000000000001', 'hermes', 'Hermes', 'Robot para enseñar robótica',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'prototipo', '{robots}', 'https://github.com/x/hermes', 'published',
   'a0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000002', 'oculto', 'Oculto', 'Un proyecto oculto',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'idea', '{agentes}', 'https://github.com/x/oculto', 'hidden',
   'a0000000-0000-0000-0000-000000000001'),
  ('b0000000-0000-0000-0000-000000000003', 'otro', 'Otro', 'Otro proyecto publicado',
   'Un problema real con suficiente detalle para pasar el mínimo.', 'idea', '{agentes}', 'https://github.com/x/otro', 'published',
   'a0000000-0000-0000-0000-000000000004');

insert into public.project_builders (project_id, builder_id, role, position, status) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Dueña', 0, 'accepted'),
  ('b0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'Dueña', 0, 'accepted'),
  ('b0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004', 'Dueña', 0, 'accepted');

insert into public.project_needs (id, project_id, title, status, position) values
  ('c0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'Alguien que lo pruebe en un aula', 'open', 0),
  ('c0000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000003', 'Ayuda con el diseño', 'open', 0);

-- ---------------------------------------------------------------- permisos
do $$
declare
  v_fn regprocedure;
  v_user_fns regprocedure[] := array[
    'public.react_to_project(text, text, boolean)', 'public.add_comment(text, jsonb)',
    'public.edit_comment(uuid, text)', 'public.hide_comment(uuid)', 'public.report_content(jsonb)'
  ]::regprocedure[];
  v_service_fns regprocedure[] := array[
    'public.claim_email(text, uuid)', 'public.offer_notification(uuid)',
    'public.comment_digest()', 'public.mark_comments_digested(uuid[])'
  ]::regprocedure[];
begin
  foreach v_fn in array v_user_fns loop
    assert (select prosecdef from pg_proc where oid = v_fn), v_fn || ' es security definer';
    assert (select proconfig = array['search_path=""'] from pg_proc where oid = v_fn), v_fn || ' con search_path vacío';
    assert has_function_privilege('authenticated', v_fn, 'execute'), 'authenticated ejecuta ' || v_fn;
    assert not has_function_privilege('anon', v_fn, 'execute'), 'anon no ejecuta ' || v_fn;
  end loop;
  foreach v_fn in array v_service_fns loop
    assert (select prosecdef from pg_proc where oid = v_fn), v_fn || ' es security definer';
    assert has_function_privilege('service_role', v_fn, 'execute'), 'service_role ejecuta ' || v_fn;
    assert not has_function_privilege('authenticated', v_fn, 'execute'), 'authenticated no ejecuta ' || v_fn;
    assert not has_function_privilege('anon', v_fn, 'execute'), 'anon no ejecuta ' || v_fn;
  end loop;
end $$;

-- anon no puede insertar en comments ni project_reactions
set local role anon;
select pg_temp.expect_error(
  $q$insert into public.comments (project_id, builder_id, body, client_key)
     values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'hola', gen_random_uuid())$q$,
  'permission denied', '42501');
select pg_temp.expect_error(
  $q$insert into public.project_reactions (project_id, builder_id, kind)
     values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'probe')$q$,
  'permission denied', '42501');
reset role;

-- authenticated tampoco escribe directo: todo por RPC.
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.expect_error(
  $q$insert into public.comments (project_id, builder_id, body, client_key)
     values ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 'hola', gen_random_uuid())$q$,
  'permission denied', '42501');
reset role;

-- ---------------------------------------------------------------- reacciones
set local role authenticated;

-- reaccionar a lo propio da FORBIDDEN
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.expect_error($q$select public.react_to_project('hermes', 'probe', true)$q$, 'FORBIDDEN');

-- perfil pending no reacciona ni comenta
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
select pg_temp.expect_error($q$select public.react_to_project('hermes', 'probe', true)$q$, 'FORBIDDEN');
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', 'hola', 'client_key', gen_random_uuid()))$q$, 'FORBIDDEN');

-- sin sesión
select pg_temp.as_user(null);
select pg_temp.expect_error($q$select public.react_to_project('hermes', 'probe', true)$q$, 'FORBIDDEN');

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.expect_error($q$select public.react_to_project('hermes', 'me-gusta', true)$q$, 'VALIDATION');
-- proyecto hidden no acepta reacciones (y no se distingue de uno que no existe)
select pg_temp.expect_error($q$select public.react_to_project('oculto', 'probe', true)$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.react_to_project('no-existe', 'probe', true)$q$, 'FORBIDDEN');

do $$
declare
  v jsonb;
begin
  v := public.react_to_project('hermes', 'probe', true);
  assert (v ->> 'probe_count')::int = 1, 'una reacción probe: ' || v;
  assert v -> 'mine' = '["probe"]'::jsonb, 'mine = probe: ' || v;
  -- repetir no duplica
  v := public.react_to_project('hermes', 'probe', true);
  assert (v ->> 'probe_count')::int = 1, 'probe sigue en 1: ' || v;
  v := public.react_to_project('hermes', 'usaria', true);
  assert (v ->> 'usaria_count')::int = 1 and v -> 'mine' = '["probe", "usaria"]'::jsonb, 'las dos: ' || v;
  v := public.react_to_project('hermes', 'probe', false);
  assert (v ->> 'probe_count')::int = 0 and v -> 'mine' = '["usaria"]'::jsonb, 'quitar probe: ' || v;
  v := public.react_to_project('hermes', 'probe', true);
end $$;
reset role;

-- ---------------------------------------------------------------- comentarios
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');

select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', '   ', 'client_key', gen_random_uuid()))$q$, 'VALIDATION');
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', repeat('a', 1001), 'client_key', gen_random_uuid()))$q$, 'VALIDATION');
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', 'sin llave'))$q$, 'VALIDATION');
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', 'hola', 'kind', 'spam', 'client_key', gen_random_uuid()))$q$, 'VALIDATION');
select pg_temp.expect_error(
  $q$select public.add_comment('oculto', jsonb_build_object('body', 'hola', 'client_key', gen_random_uuid()))$q$, 'FORBIDDEN');

do $$
declare
  v jsonb;
  v_again jsonb;
  v_reply jsonb;
  v_key uuid := gen_random_uuid();
begin
  -- misma client_key devuelve el mismo comentario
  v := public.add_comment('hermes', jsonb_build_object('body', '  ¿Funciona sin internet?  ', 'client_key', v_key));
  assert v ->> 'body' = '¿Funciona sin internet?', 'recorta espacios: ' || v;
  assert v ->> 'kind' = 'comment', 'kind comment: ' || v;
  assert v -> 'builder' ->> 'handle' = 'beto', 'autor: ' || v;
  v_again := public.add_comment('hermes', jsonb_build_object('body', 'otro texto', 'client_key', v_key));
  assert v_again ->> 'id' = v ->> 'id', 'misma client_key, mismo comentario';
  assert (select count(*) from public.comments where builder_id = 'a0000000-0000-0000-0000-000000000002') = 1, 'un solo registro con esa llave';

  -- la dueña responde
  perform pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
  v_reply := public.add_comment('hermes', jsonb_build_object(
    'body', 'Sí, funciona sin internet.', 'parent_id', v ->> 'id', 'client_key', gen_random_uuid()));
  assert v_reply ->> 'parent_id' = v ->> 'id', 'respuesta ligada: ' || v_reply;

  -- respuesta a una respuesta da VALIDATION
  perform pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
  perform pg_temp.expect_error(format(
    $q$select public.add_comment('hermes', jsonb_build_object('body', 'nivel dos', 'parent_id', %L, 'client_key', gen_random_uuid()))$q$,
    v_reply ->> 'id'), 'VALIDATION');

  -- editar lo propio
  v := public.edit_comment((v ->> 'id')::uuid, '¿Funciona sin internet? En mi escuela la señal va y viene.');
  assert v ->> 'edited_at' is not null, 'edited_at puesto: ' || v;

  -- editar lo ajeno no
  perform pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
  perform pg_temp.expect_error(format($q$select public.edit_comment(%L, 'cambio')$q$, v ->> 'id'), 'FORBIDDEN');

  -- hide_comment de alguien ajeno da FORBIDDEN; la dueña del proyecto sí puede
  perform pg_temp.expect_error(format($q$select public.hide_comment(%L)$q$, v ->> 'id'), 'FORBIDDEN');
  perform pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
  perform public.hide_comment((v_reply ->> 'id')::uuid);
  assert not exists (select 1 from public.comments where id = (v_reply ->> 'id')::uuid), 'oculto por la dueña: ya no se lee';
end $$;

-- ofertas
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
-- ofrecer mano a lo propio da FORBIDDEN
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', 'yo misma', 'kind', 'offer', 'client_key', gen_random_uuid()))$q$, 'FORBIDDEN');

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
-- oferta con need_id de otro proyecto da VALIDATION
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', 'te ayudo', 'kind', 'offer',
     'need_id', 'c0000000-0000-0000-0000-000000000002', 'client_key', gen_random_uuid()))$q$, 'VALIDATION');
-- need_id solo en ofertas
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', 'comento', 'kind', 'comment',
     'need_id', 'c0000000-0000-0000-0000-000000000001', 'client_key', gen_random_uuid()))$q$, 'VALIDATION');

do $$
declare
  v jsonb;
  n jsonb;
begin
  v := public.add_comment('hermes', jsonb_build_object(
    'body', 'Doy un taller los sábados en Xela, lo puedo probar con mi grupo.', 'kind', 'offer',
    'need_id', 'c0000000-0000-0000-0000-000000000001', 'client_key', gen_random_uuid()));
  assert v ->> 'kind' = 'offer' and v -> 'need' ->> 'title' = 'Alguien que lo pruebe en un aula', 'oferta con búsqueda: ' || v;

  -- offer_notification: a quién y qué contacto comparte Beto (WhatsApp y LinkedIn, no correo)
  reset role;
  set local role service_role;
  n := public.offer_notification((v ->> 'id')::uuid);
  assert n -> 'project' ->> 'slug' = 'hermes', 'proyecto: ' || n;
  assert n -> 'recipients' = '["ana@example.com"]'::jsonb, 'le llega a Ana: ' || n;
  assert n -> 'shared' ->> 'whatsapp' = '+50255550000' and n -> 'shared' ->> 'linkedin' = 'https://www.linkedin.com/in/beto',
    'comparte WhatsApp y LinkedIn: ' || n;
  assert not (n -> 'shared' ? 'email'), 'no comparte el correo: ' || n;
  assert n -> 'offerer' ->> 'name' = 'Beto' and n ->> 'need_title' = 'Alguien que lo pruebe en un aula', 'datos: ' || n;
  reset role;
  set local role authenticated;
end $$;

-- el comentario número 21 en una hora da RATE_LIMIT
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
do $$
begin
  for i in 1..20 loop
    perform public.add_comment('hermes', jsonb_build_object('body', 'comentario ' || i, 'client_key', gen_random_uuid()));
  end loop;
end $$;
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', 'uno más', 'client_key', gen_random_uuid()))$q$, 'RATE_LIMIT');

-- la oferta número 6 en una hora da RATE_LIMIT
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
begin
  for i in 1..4 loop
    perform public.add_comment('hermes', jsonb_build_object('body', 'oferta ' || i, 'kind', 'offer', 'client_key', gen_random_uuid()));
  end loop;
end $$;
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', 'oferta seis', 'kind', 'offer', 'client_key', gen_random_uuid()))$q$,
  'RATE_LIMIT');
reset role;

-- ---------------------------------------------------------------- lectura pública
set local role anon;
do $$
begin
  assert (select count(*) from public.comments where status = 'hidden') = 0, 'anon no ve ocultos';
  assert (select count(*) from public.comments c where c.project_id = 'b0000000-0000-0000-0000-000000000002') = 0, 'nada de proyectos ocultos';
  assert (select count(*) from public.project_reactions) = 2, 'anon ve las reacciones de Beto';
  perform 1 from public.comments limit 1;
end $$;
select pg_temp.expect_error($q$select client_key from public.comments$q$, 'permission denied', '42501');

-- project_stats cuenta personas distintas en offer_people (Beto hizo 5 ofertas)
do $$
declare
  s record;
begin
  select * into s from public.project_stats where project_id = 'b0000000-0000-0000-0000-000000000001';
  assert s.probe_count = 1 and s.usaria_count = 1, 'reacciones: ' || row_to_json(s);
  assert s.offer_people = 1, 'una persona ofreció: ' || row_to_json(s);
  assert not exists (select 1 from public.project_stats where project_id = 'b0000000-0000-0000-0000-000000000002'), 'sin stats del oculto';
end $$;
reset role;

-- Un proyecto que se oculta deja de leerse y de aceptar comentarios.
update public.projects set status = 'hidden' where slug = 'hermes';
set local role anon;
do $$ begin
  assert (select count(*) from public.comments) = 0, 'conversación de proyecto oculto no se lee';
end $$;
reset role;
set local role authenticated;
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select pg_temp.expect_error(
  $q$select public.add_comment('hermes', jsonb_build_object('body', 'hola', 'client_key', gen_random_uuid()))$q$, 'FORBIDDEN');
reset role;
update public.projects set status = 'published' where slug = 'hermes';

-- ---------------------------------------------------------------- reportes
set local role authenticated;
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
do $$
declare
  v_comment uuid := (select id from public.comments where builder_id = 'a0000000-0000-0000-0000-000000000002' limit 1);
  r1 uuid;
  r2 uuid;
begin
  r1 := public.report_content(jsonb_build_object('comment_id', v_comment, 'reason', 'spam'));
  assert r1 is not null, 'reporte creado';
  r2 := public.report_content(jsonb_build_object('comment_id', v_comment, 'reason', 'otra vez'));
  assert r2 is null, 'el mismo reporte no se repite';
  perform pg_temp.expect_error($q$select public.report_content('{}'::jsonb)$q$, 'VALIDATION');
end $$;
reset role;

-- ---------------------------------------------------------------- correos
set local role service_role;
do $$
declare
  v_ref uuid := gen_random_uuid();
begin
  -- claim_email con la misma ref da true una sola vez
  assert public.claim_email('offer', v_ref), 'primera vez sí';
  assert not public.claim_email('offer', v_ref), 'segunda vez no';
end $$;
reset role;

-- llenar el día hasta 59: el digest 61 da false; el 81 del día da false
insert into private.email_log (kind) select 'invite' from generate_series(1, 58);
do $$ begin
  assert (select count(*) from private.email_log where sent_on = (now() at time zone 'America/Guatemala')::date) = 59, 'van 59';
end $$;
set local role service_role;
do $$
begin
  assert public.claim_email('digest', null), 'el digest 60 sí';
  assert not public.claim_email('digest', null), 'el digest 61 no';
end $$;
reset role;
insert into private.email_log (kind) select 'invite' from generate_series(1, 19);
set local role service_role;
do $$
begin
  assert public.claim_email('offer', gen_random_uuid()), 'el 80 sí';
  assert not public.claim_email('offer', gen_random_uuid()), 'el 81 no';
end $$;
reset role;

-- comment_digest: a Ana le llegan los comentarios visibles de otras personas, sin ofertas.
set local role service_role;
do $$
declare
  d jsonb;
  v_ids uuid[];
begin
  d := public.comment_digest();
  assert jsonb_array_length(d -> 'recipients') = 1, 'una persona recibe resumen: ' || (d -> 'recipients');
  assert d -> 'recipients' -> 0 ->> 'email' = 'ana@example.com', 'es Ana';
  assert not exists (
    select 1 from jsonb_array_elements(d -> 'recipients' -> 0 -> 'projects' -> 0 -> 'comments') c where c ->> 'author' = 'Ana'
  ), 'sin sus propios comentarios';
  assert d -> 'recipients' -> 0 -> 'projects' -> 0 -> 'comments' -> 0 ? 'id', 'cada comentario trae su id';
  select array_agg(value::uuid) into v_ids from jsonb_array_elements_text(d -> 'comment_ids');
  assert cardinality(v_ids) > 0, 'hay ids para marcar';
  perform public.mark_comments_digested(v_ids);
  d := public.comment_digest();
  assert jsonb_array_length(d -> 'recipients') = 0, 'ya no hay nada después de marcar: ' || d;
end $$;
reset role;

-- ---------------------------------------------------------------- cuenta borrada
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select public.delete_my_profile();
reset role;
do $$
begin
  assert exists (select 1 from public.comments where builder_id is null and body = '¿Funciona sin internet? En mi escuela la señal va y viene.'),
    'al borrar la cuenta, el comentario queda con builder_id null';
  assert not exists (select 1 from public.project_reactions where builder_id = 'a0000000-0000-0000-0000-000000000002'),
    'sus reacciones se borran';
end $$;
set local role anon;
do $$ begin
  assert exists (select 1 from public.comments where builder_id is null), 'los comentarios de una cuenta borrada se siguen viendo';
end $$;
reset role;

select 'red_entrega_2_test: OK';
rollback;
