-- Pruebas de 20261213120000_red_email_caps.sql. Corre dentro de una
-- transacción y la revierte. Se corre con `bash supabase/tests/run.sh`.
-- Termina con "red_email_caps_test: OK"; cualquier fallo aborta con el motivo.

begin;

delete from public.builders;

insert into auth.users (id, email, email_confirmed_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ana@example.com', now()),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'beto@example.com', now());

insert into public.builders (id, handle, display_name, status, auth_user_id) values
  ('30000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'published', 'aaaaaaaa-0000-0000-0000-000000000001'),
  ('30000000-0000-0000-0000-000000000002', 'beto', 'Beto', 'published', 'bbbbbbbb-0000-0000-0000-000000000002'),
  ('30000000-0000-0000-0000-000000000003', 'sin-cuenta', 'Sin Cuenta', 'published', null);

insert into public.projects (id, slug, title, one_liner, problem, stage, status, repo_url) values
  ('40000000-0000-0000-0000-000000000001', 'tope', 'Tope', 'Para probar el tope', 'Un problema real con suficiente detalle.', 'idea', 'pending', 'https://github.com/ana/tope');

insert into public.project_builders (project_id, builder_id, position, status) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001', 0, 'accepted'),
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002', 1, 'invited'),
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000003', 2, 'invited');

-- Permisos: solo service_role; RLS sin políticas.
do $$
begin
  assert has_function_privilege('service_role', 'public.claim_invite_email(uuid, uuid)', 'execute'), 'service_role ejecuta';
  assert not has_function_privilege('anon', 'public.claim_invite_email(uuid, uuid)', 'execute'), 'anon no ejecuta';
  assert not has_function_privilege('authenticated', 'public.claim_invite_email(uuid, uuid)', 'execute'), 'authenticated no ejecuta';
  assert not has_table_privilege('anon', 'private.invite_email_log', 'select, insert, update, delete'), 'anon sin tabla';
  assert not has_table_privilege('authenticated', 'private.invite_email_log', 'select, insert, update, delete'), 'authenticated sin tabla';
  assert (select relrowsecurity from pg_class where oid = 'private.invite_email_log'::regclass), 'RLS activo';
  assert not exists (select 1 from pg_policies where schemaname = 'private' and tablename = 'invite_email_log'), 'sin políticas';
end $$;

set local role service_role;
do $$
declare
  p constant uuid := '40000000-0000-0000-0000-000000000001';
  beto constant uuid := '30000000-0000-0000-0000-000000000002';
begin
  assert public.claim_invite_email(p, beto), 'primer correo del día';
  assert not public.claim_invite_email(p, beto), 'segundo correo del día no';
  assert not public.claim_invite_email(p, '30000000-0000-0000-0000-000000000001'), 'miembro aceptado no';
  assert not public.claim_invite_email(p, '30000000-0000-0000-0000-000000000003'), 'sin cuenta no';
  assert not public.claim_invite_email(p, gen_random_uuid()), 'sin invitación no';
end $$;
reset role;

-- Al otro día vuelve a salir; con el aviso apagado no, y no se anota.
update private.invite_email_log set sent_on = sent_on - 1;
insert into private.builder_contacts (builder_id, email, notify_invites)
values ('30000000-0000-0000-0000-000000000002', 'beto@example.com', false);
do $$
declare
  p constant uuid := '40000000-0000-0000-0000-000000000001';
  beto constant uuid := '30000000-0000-0000-0000-000000000002';
begin
  assert not public.claim_invite_email(p, beto), 'aviso apagado';
  assert (select count(*) from private.invite_email_log) = 1, 'apagado no anota';
  update private.builder_contacts set notify_invites = true where builder_id = beto;
  assert public.claim_invite_email(p, beto), 'otro día sí';
end $$;

-- En un proyecto oculto o rechazado no sale correo ni se anota.
delete from private.invite_email_log where sent_on = (now() at time zone 'America/Guatemala')::date;
do $$
declare
  p constant uuid := '40000000-0000-0000-0000-000000000001';
  beto constant uuid := '30000000-0000-0000-0000-000000000002';
  s text;
begin
  foreach s in array array['hidden', 'rejected'] loop
    update public.projects set status = s::public.project_status where id = p;
    assert not public.claim_invite_email(p, beto), 'proyecto ' || s;
    assert (select count(*) from private.invite_email_log) = 1, s || ' no anota';
  end loop;
  update public.projects set status = 'pending' where id = p;
  assert public.claim_invite_email(p, beto), 'de vuelta en revisión sí';
end $$;

-- Volver a aplicar la migración no falla ni borra el registro.
\ir ../migrations/20261213120000_red_email_caps.sql
do $$
begin
  assert (select count(*) from private.invite_email_log) = 2, 're-aplicar conserva el registro';
end $$;

select 'red_email_caps_test: OK' as result;

rollback;
