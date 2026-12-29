-- Pruebas de 20261230120000_admin_temporada.sql: fecha y perfil del speaker
-- desde /admin/charlas. Corre en una transacción y la revierte. Termina con
-- "admin_temporada_test: OK".

begin;

delete from public.builders;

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
        raise exception 'esperaba % pero fue: % (%)', p_message, sqlerrm, sqlstate;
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

-- El martes número n desde hoy (Guatemala): 1 = el próximo.
create function pg_temp.tuesday(n int) returns date
language sql as $$
  select (d + (((2 - extract(isodow from d)::int) + 7) % 7) + case when extract(isodow from d) = 2 then 7 else 0 end
          + (n - 1) * 7)::date
  from (select (now() at time zone 'America/Guatemala')::date as d) t;
$$;

grant execute on all functions in schema pg_temp to anon, authenticated, service_role;

-- ---------------------------------------------------------------- datos
insert into auth.users (id, email, email_confirmed_at) values
  ('bbbbbbbb-0000-0000-0000-000000000002', 'beto@example.com', now()),
  ('eeeeeeee-0000-0000-0000-000000000005', 'eva@example.com', now());
insert into private.admins (user_id) values ('eeeeeeee-0000-0000-0000-000000000005');

insert into public.builders (id, handle, display_name, status, speaker_key) values
  ('a0000000-0000-0000-0000-000000000010', 'rocio-magana', 'Rocío Magaña', 'published', null),
  ('a0000000-0000-0000-0000-000000000011', 'marvin', 'Marvin', 'published', 'marvin-lopez');

insert into private.talk_proposals (id, title, takeaways, level, format, speaker_name, speaker_role, bio, photo_path, preferred_dates, contact, recording_consent, status) values
  ('d0000000-0000-0000-0000-000000000001', 'Agentes que leen facturas', '{Cómo medir}', 'construye', 'charla', 'Andrea Tzoc',
   repeat('Data engineer ', 8), 'Data engineer en Xela, arma extractores de facturas.', 'p/andrea.jpg', '{2027-01-26}', '  Andrea@Example.com ', true, 'nueva'),
  ('d0000000-0000-0000-0000-000000000002', 'Otra charla aceptada', '{Algo}', 'empieza', 'demo', 'Luis Pérez',
   null, 'Una bio con suficiente texto para pasar el mínimo.', 'p/luis.jpg', '{2027-01-05}', '+502 5555 5555', true, 'aceptada'),
  ('d0000000-0000-0000-0000-000000000003', 'Charla de Rocío', '{Algo}', 'empieza', 'charla', 'Rocío Magaña',
   'Founder', 'Una bio con suficiente texto para pasar el mínimo.', 'p/rocio.jpg', '{2027-01-05}', 'rocio@example.com', true, 'aceptada');

-- ---------------------------------------------------------------- permisos
do $$
declare
  v_fn regprocedure;
begin
  foreach v_fn in array array['public.admin_schedule_talk(uuid, date)', 'public.admin_speaker_profile(uuid, text, text, text, text)']::regprocedure[] loop
    assert (select prosecdef from pg_proc where oid = v_fn), v_fn || ' es security definer';
    assert (select proconfig = array['search_path=""'] from pg_proc where oid = v_fn), v_fn || ' con search_path vacío';
    assert has_function_privilege('authenticated', v_fn, 'execute'), 'authenticated ejecuta ' || v_fn;
    assert not has_function_privilege('anon', v_fn, 'execute'), 'anon no ejecuta ' || v_fn;
  end loop;
  v_fn := 'public.scheduled_talk_dates()'::regprocedure;
  assert (select prosecdef from pg_proc where oid = v_fn), 'scheduled_talk_dates es security definer';
  assert has_function_privilege('anon', v_fn, 'execute'), 'anon ve los martes asignados';
end $$;

set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.expect_error($q$select public.admin_schedule_talk('d0000000-0000-0000-0000-000000000002', pg_temp.tuesday(2))$q$, 'FORBIDDEN');
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000002', 'luis-perez', 'create', null, 'luis-perez')$q$, 'FORBIDDEN');
reset role;

-- ---------------------------------------------------------------- fecha
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.admin_schedule_talk('d0000000-0000-0000-0000-000000000001', pg_temp.tuesday(2))$q$, 'CONFLICT');
select pg_temp.expect_error($q$select public.admin_schedule_talk('d0000000-0000-0000-0000-000000000002', pg_temp.tuesday(2) + 1)$q$, 'VALIDATION');
-- Un martes que ya pasó: -14 y no -7, porque si hoy es martes, tuesday(1) es
-- el de la otra semana y tuesday(1) - 7 es hoy, que sí se puede.
select pg_temp.expect_error($q$select public.admin_schedule_talk('d0000000-0000-0000-0000-000000000002', pg_temp.tuesday(1) - 14)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_schedule_talk('d0000000-0000-0000-0000-000000000002', pg_temp.tuesday(60))$q$, 'VALIDATION');

select pg_temp.expect_error($q$select public.admin_schedule_talk(gen_random_uuid(), pg_temp.tuesday(2))$q$, 'VALIDATION');
do $$
declare
  v jsonb;
begin
  v := public.admin_schedule_talk('d0000000-0000-0000-0000-000000000002', pg_temp.tuesday(2));
  assert (v ->> 'scheduled_on')::date = pg_temp.tuesday(2) and v ->> 'action_id' is not null, 'con fecha: ' || v;
  v := public.admin_schedule_talk('d0000000-0000-0000-0000-000000000002', pg_temp.tuesday(3));
  assert (v ->> 'scheduled_on')::date = pg_temp.tuesday(3), 'cambia la fecha: ' || v;
end $$;
select pg_temp.expect_error($q$select public.admin_schedule_talk('d0000000-0000-0000-0000-000000000003', pg_temp.tuesday(3))$q$, 'CONFLICT');
do $$
declare
  v jsonb;
  r jsonb;
begin
  v := public.admin_schedule_talk('d0000000-0000-0000-0000-000000000003', pg_temp.tuesday(4));
  assert (v ->> 'scheduled_on')::date = pg_temp.tuesday(4), 'otra en otro martes';
  select x into r from jsonb_array_elements(public.admin_talk_proposals('aceptada')) x
    where x ->> 'id' = 'd0000000-0000-0000-0000-000000000002';
  assert (r ->> 'scheduled_on')::date = pg_temp.tuesday(3), 'la lista trae la fecha: ' || r;
  assert r -> 'builder_handle' = 'null'::jsonb, 'sin perfil todavía: ' || r;
end $$;
reset role;

-- Los martes asignados son públicos, sin nombres.
set local role anon;
do $$
declare
  v jsonb := public.scheduled_talk_dates();
begin
  assert v @> to_jsonb(array[pg_temp.tuesday(3)::text, pg_temp.tuesday(4)::text]), 'los dos martes: ' || v;
  assert jsonb_array_length(v) = 2, 'solo fechas: ' || v;
end $$;
reset role;

set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
do $$
declare
  v jsonb;
begin
  v := public.admin_schedule_talk('d0000000-0000-0000-0000-000000000003', null);
  assert v -> 'scheduled_on' = 'null'::jsonb, 'quitar la fecha: ' || v;
  -- Deshacer la aceptación quita la fecha.
  v := public.admin_decide_talk('d0000000-0000-0000-0000-000000000002', 'undo', null);
  assert v ->> 'status' = 'nueva';
end $$;
reset role;
do $$
begin
  assert (select scheduled_on from private.talk_proposals where id = 'd0000000-0000-0000-0000-000000000002') is null, 'deshacer quita la fecha';
  assert (select count(*) from private.admin_actions where action = 'talk.schedule') = 3, 'tres fechas registradas';
  assert (select count(*) from private.admin_actions where action = 'talk.unschedule') = 1, 'una fecha quitada';
end $$;
set local role anon;
do $$ begin assert public.scheduled_talk_dates() = '[]'::jsonb, 'ya no quedan martes asignados'; end $$;
reset role;

-- ---------------------------------------------------------------- perfil
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'andrea-tzoc', 'create', null, 'andrea-tzoc')$q$, 'CONFLICT');
select public.admin_decide_talk('d0000000-0000-0000-0000-000000000001', 'accept', null);
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'andrea-tzoc', 'borrar', null, 'andrea-tzoc')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'Andrea Tzoc', 'create', null, 'andrea-tzoc')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'andrea-t', 'create', null, 'Andrea Tzoc')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'andrea-t', 'create', 'otra/andrea.jpg', 'andrea-tzoc')$q$, 'VALIDATION');
-- El usuario está tomado, o ya hay un perfil ligado a ese nombre de Luma.
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'rocio-magana', 'create', null, 'andrea-tzoc')$q$, 'CONFLICT');
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'andrea-t', 'create', null, 'marvin-lopez')$q$, 'CONFLICT');
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'nadie-aqui', 'link', null, 'andrea-tzoc')$q$, 'VALIDATION');
do $$
declare
  v jsonb;
begin
  -- El usuario puede ser distinto del nombre en Luma.
  v := public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'andrea', 'create', 'speakers/andrea.jpg', 'andrea-tzoc');
  assert v ->> 'handle' = 'andrea' and (v ->> 'created')::boolean and (v ->> 'claimed')::boolean, 'creado con claim: ' || v;
end $$;
select pg_temp.expect_error($q$select public.admin_speaker_profile('d0000000-0000-0000-0000-000000000001', 'andrea', 'link', null, 'andrea-tzoc')$q$, 'CONFLICT');
do $$
declare
  v jsonb;
begin
  -- Ligar a un perfil sin speaker_key le pone el nombre de Luma.
  v := public.admin_speaker_profile('d0000000-0000-0000-0000-000000000003', 'rocio-magana', 'link', null, 'rocio-magana');
  assert v ->> 'handle' = 'rocio-magana' and not (v ->> 'created')::boolean and not (v ->> 'claimed')::boolean, 'ligado: ' || v;
end $$;
reset role;

do $$
declare
  b record;
begin
  select * into b from public.builders where handle = 'andrea';
  assert b.display_name = 'Andrea Tzoc' and b.status = 'published', 'nombre y publicado';
  assert char_length(b.headline) = 80, 'rol recortado a 80';
  assert b.bio = 'Data engineer en Xela, arma extractores de facturas.', 'la bio';
  assert b.avatar_path = 'speakers/andrea.jpg', 'la foto';
  assert b.speaker_key = 'andrea-tzoc', 'speaker_key es el nombre de Luma, no el usuario';
  assert (select email from private.builder_claims where builder_id = b.id) = 'andrea@example.com', 'claim en minúsculas y sin espacios';
  assert (select builder_id from private.talk_proposals where id = 'd0000000-0000-0000-0000-000000000001') = b.id, 'propuesta ligada';
  assert (select speaker_key from public.builders where handle = 'rocio-magana') = 'rocio-magana', 'ligar pone speaker_key';
  assert (select count(*) from private.builder_claims c join public.builders x on x.id = c.builder_id where x.handle = 'rocio-magana') = 0, 'ligar no carga claim';
  assert (select count(*) from private.admin_actions where action = 'talk.profile') = 2, 'dos perfiles registrados';
end $$;

-- Sin correo ni nombre de Luma: perfil sin claim ni speaker_key, con el rol por defecto.
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select public.admin_decide_talk('d0000000-0000-0000-0000-000000000002', 'accept', null);
do $$
declare
  v jsonb := public.admin_speaker_profile('d0000000-0000-0000-0000-000000000002', 'luis-perez', 'create', null, null);
  r jsonb;
begin
  assert (v ->> 'created')::boolean and not (v ->> 'claimed')::boolean, 'sin claim: ' || v;
  select x into r from jsonb_array_elements(public.admin_talk_proposals('aceptada')) x
    where x ->> 'id' = 'd0000000-0000-0000-0000-000000000002';
  assert r ->> 'builder_handle' = 'luis-perez', 'la lista trae el perfil: ' || r;
end $$;
reset role;
do $$ begin
  assert (select headline from public.builders where handle = 'luis-perez') = 'Speaker de Builders en Vivo', 'rol por defecto';
  assert (select avatar_path from public.builders where handle = 'luis-perez') is null, 'sin foto';
  assert (select speaker_key from public.builders where handle = 'luis-perez') is null, 'sin speaker_key';
end $$;

-- Si hoy es martes, hoy se puede asignar (va al final para no mover los conteos).
set local role authenticated;
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
do $$
declare
  v_today date := (now() at time zone 'America/Guatemala')::date;
  v jsonb;
begin
  if extract(isodow from v_today) = 2 then
    v := public.admin_schedule_talk('d0000000-0000-0000-0000-000000000002', v_today);
    assert (v ->> 'scheduled_on')::date = v_today, 'hoy martes se puede: ' || v;
    perform public.admin_schedule_talk('d0000000-0000-0000-0000-000000000002', null);
  end if;
end $$;
reset role;

select 'admin_temporada_test: OK';
rollback;
