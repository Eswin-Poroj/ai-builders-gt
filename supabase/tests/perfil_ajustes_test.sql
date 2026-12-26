-- Pruebas de 20261226120000_perfil_ajustes.sql. Corre dentro de una transacción
-- y la revierte. Se corre con `bash supabase/tests/run.sh`.
-- Termina con "perfil_ajustes_test: OK"; cualquier fallo aborta con el motivo.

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
-- Ana y Beto publicados con cuenta. Dani tiene cuenta pero todavía no perfil.
insert into auth.users (id, email, email_confirmed_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ana@example.com', now()),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'beto@example.com', now()),
  ('dddddddd-0000-0000-0000-000000000004', 'dani@example.com', now());

insert into public.builders (id, handle, display_name, status, auth_user_id, avatar_path, links) values
  ('70000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'published', 'aaaaaaaa-0000-0000-0000-000000000001',
   'aaaaaaaa-0000-0000-0000-000000000001/a.jpg', '{}'::jsonb),
  ('70000000-0000-0000-0000-000000000002', 'beto', 'Beto', 'published', 'bbbbbbbb-0000-0000-0000-000000000002',
   'bbbbbbbb-0000-0000-0000-000000000002/b.jpg', '{"github": "https://github.com/beto"}'::jsonb);

-- ---------------------------------------------------------------- my_avatar_path
set local role authenticated;

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
do $$
begin
  assert public.my_avatar_path() = 'aaaaaaaa-0000-0000-0000-000000000001/a.jpg', 'my_avatar_path devuelve la foto de Ana';
end $$;

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
begin
  assert public.my_avatar_path() = 'bbbbbbbb-0000-0000-0000-000000000002/b.jpg', 'my_avatar_path devuelve la foto de Beto, no la de otra';
end $$;

select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
do $$
begin
  assert public.my_avatar_path() is null, 'sin perfil: my_avatar_path es null';
end $$;

reset role;
set local role anon;
select pg_temp.as_user(null);
select pg_temp.expect_error($q$select public.my_avatar_path()$q$, 'permission denied', '42501');
reset role;

-- ---------------------------------------------------------------- LinkedIn del contacto
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

-- Ana pone su LinkedIn en el perfil: el contacto lo toma.
do $$
declare
  r jsonb;
begin
  perform public.update_my_profile('{"links": {"linkedin": "https://linkedin.com/in/ana"}}');
  r := public.get_my_settings();
  assert r ->> 'linkedin_url' = 'https://linkedin.com/in/ana', 'el contacto sigue al perfil: ' || r::text;
  assert not (r ->> 'share_linkedin')::boolean, 'poner el LinkedIn no lo comparte solo: ' || r::text;

  perform public.update_my_settings('{"share_linkedin": true}');
  r := public.get_my_settings();
  assert (r ->> 'share_linkedin')::boolean and r ->> 'linkedin_url' = 'https://linkedin.com/in/ana',
    'compartir sin mandar linkedin_url usa el del perfil: ' || r::text;
end $$;

-- Lo cambia: el contacto cambia y se sigue compartiendo.
do $$
declare
  r jsonb;
begin
  perform public.update_my_profile('{"links": {"linkedin": "https://linkedin.com/in/ana-r"}}');
  r := public.get_my_settings();
  assert r ->> 'linkedin_url' = 'https://linkedin.com/in/ana-r' and (r ->> 'share_linkedin')::boolean,
    'cambiar el LinkedIn del perfil cambia el del contacto: ' || r::text;
end $$;

-- Guardar el perfil sin tocar el LinkedIn no toca el contacto.
do $$
declare
  r jsonb;
begin
  perform public.update_my_settings('{"linkedin_url": "https://linkedin.com/in/viejo"}');
  perform public.update_my_profile('{"bio": "Hola", "links": {"linkedin": "https://linkedin.com/in/ana-r"}}');
  r := public.get_my_settings();
  assert r ->> 'linkedin_url' = 'https://linkedin.com/in/viejo', 'sin cambio de LinkedIn el contacto queda: ' || r::text;
  perform public.update_my_settings('{"linkedin_url": "https://linkedin.com/in/ana-r"}');
end $$;

-- Lo quita con el correo compartido: deja de compartirse.
do $$
declare
  r jsonb;
begin
  perform public.update_my_profile('{"links": {}}');
  r := public.get_my_settings();
  assert r ->> 'linkedin_url' is null and not (r ->> 'share_linkedin')::boolean and (r ->> 'share_email')::boolean,
    'quitar el LinkedIn del perfil lo quita del contacto: ' || r::text;
end $$;

-- Si el LinkedIn era lo único compartido, quitarlo falla y nada cambia.
do $$
declare
  r jsonb;
begin
  perform public.update_my_profile('{"links": {"linkedin": "https://linkedin.com/in/ana"}}');
  perform public.update_my_settings('{"share_linkedin": true, "share_email": false}');
end $$;
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {}}')$q$, 'VALIDATION', '22023');

reset role;
do $$
begin
  assert (select links ->> 'linkedin' = 'https://linkedin.com/in/ana' from public.builders where handle = 'ana'),
    'el perfil conserva el LinkedIn si quitarlo falla';
  assert (select linkedin_url = 'https://linkedin.com/in/ana' and share_linkedin and not share_email
          from private.builder_contacts where builder_id = '70000000-0000-0000-0000-000000000001'),
    'el contacto no cambia si quitarlo falla';
end $$;

-- Un cambio de otra persona no toca los contactos de Ana; sin fila de contactos no falla.
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
begin
  perform public.update_my_profile('{"links": {"github": "https://github.com/beto", "linkedin": "https://linkedin.com/in/beto"}}');
end $$;
reset role;
do $$
begin
  assert (select links ->> 'linkedin' = 'https://linkedin.com/in/beto' from public.builders where handle = 'beto'),
    'Beto guarda su LinkedIn aunque no tenga fila de contactos';
  assert (select linkedin_url = 'https://linkedin.com/in/ana' from private.builder_contacts
          where builder_id = '70000000-0000-0000-0000-000000000001'),
    'el LinkedIn de Beto no toca el contacto de Ana';
end $$;

select 'perfil_ajustes_test: OK' as result;

rollback;
