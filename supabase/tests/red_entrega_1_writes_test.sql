-- Pruebas de las funciones de escritura de 20261210120000_red_entrega_1.sql
-- (perfil, contactos, proyectos, búsquedas, invitaciones, borrar cuenta y el
-- trigger de publicación). Corre dentro de una transacción y la revierte: no
-- deja datos. Se corre con `bash supabase/tests/run.sh`.
-- Termina con "red_entrega_1_writes_test: OK"; cualquier fallo aborta con el motivo.

begin;

-- Reinicia las filas de la carga inicial (red_seed): estas pruebas asumen pinned_rank libres y conteos desde cero
-- (todo se revierte al final).
delete from public.builders;

-- Espera un error con ese mensaje y, si se da, ese SQLSTATE. El error de "no
-- hubo error" se lanza fuera del bloque que atrapa.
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
-- A: su correo (confirmado, con otras mayúsculas) reclama dos perfiles sin cuenta.
-- B, C: sin claim. D: perfil publicado ya ligado. E: cuenta sin perfil.
-- F: su correo coincide con un claim pero no está confirmado.
insert into auth.users (id, email, email_confirmed_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'Ana.Reclamada@Example.COM', now()),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'beto@example.com', now()),
  ('cccccccc-0000-0000-0000-000000000003', 'ceci@example.com', now()),
  ('dddddddd-0000-0000-0000-000000000004', 'dani@example.com', now()),
  ('eeeeeeee-0000-0000-0000-000000000005', 'eli@example.com', now()),
  ('ffffffff-0000-0000-0000-000000000006', 'Fede@Example.com', null);

-- El duplicado se inserta primero pero es más nuevo: gana el más antiguo.
insert into public.builders (id, handle, display_name, status, created_at, pinned_rank, avatar_path, last_active_at, speaker_key) values
  ('30000000-0000-0000-0000-000000000002', 'ana-duplicada', 'Ana Duplicada', 'published', '2026-02-01', null, null, '2026-01-01', null),
  ('30000000-0000-0000-0000-000000000001', 'ana-reclamada', 'Ana Reclamada', 'published', '2026-01-01', 3, '/home/builders/ana.jpg', '2026-01-01', null);

insert into public.builders (id, handle, display_name, status, auth_user_id, avatar_path) values
  ('30000000-0000-0000-0000-000000000004', 'dani', 'Dani', 'published', 'dddddddd-0000-0000-0000-000000000004', 'dddddddd-0000-0000-0000-000000000004/d.jpg'),
  ('30000000-0000-0000-0000-000000000011', 'extra-uno', 'Extra Uno', 'published', null, null),
  ('30000000-0000-0000-0000-000000000012', 'extra-dos', 'Extra Dos', 'published', null, null),
  ('30000000-0000-0000-0000-000000000013', 'extra-tres', 'Extra Tres', 'published', null, null),
  ('30000000-0000-0000-0000-000000000014', 'extra-cuatro', 'Extra Cuatro', 'published', null, null),
  ('30000000-0000-0000-0000-000000000015', 'fede-reclamado', 'Fede Reclamado', 'published', null, null);

insert into private.builder_claims (builder_id, email) values
  ('30000000-0000-0000-0000-000000000001', 'ana.reclamada@example.com'),
  ('30000000-0000-0000-0000-000000000002', 'ana.reclamada@example.com'),
  ('30000000-0000-0000-0000-000000000015', 'fede@example.com');
insert into private.builder_contacts (builder_id, email) values
  ('30000000-0000-0000-0000-000000000004', 'dani@example.com');

-- ---------------------------------------------------------------- permisos de las funciones
do $$
declare
  v_fn regprocedure;
  v_fns regprocedure[] := array[
    'public.link_or_create_profile()', 'public.complete_onboarding(jsonb)', 'public.update_my_profile(jsonb)',
    'public.get_my_settings()', 'public.update_my_settings(jsonb)', 'public.create_project(jsonb)',
    'public.update_project(text, jsonb)', 'public.set_project_needs(text, jsonb)',
    'public.invite_to_project(text, text)', 'public.respond_to_invite(text, boolean)',
    'public.my_invites()', 'public.delete_my_profile()'
  ]::regprocedure[];
begin
  foreach v_fn in array v_fns loop
    assert (select prosecdef from pg_proc where oid = v_fn), v_fn || ' es security definer';
    assert (select proconfig = array['search_path=""'] from pg_proc where oid = v_fn), v_fn || ' con search_path vacío';
    assert has_function_privilege('authenticated', v_fn, 'execute'), 'authenticated ejecuta ' || v_fn;
    assert not has_function_privilege('anon', v_fn, 'execute'), 'anon no ejecuta ' || v_fn;
    assert not exists (select 1 from pg_proc, aclexplode(proacl) a where oid = v_fn and a.grantee = 0),
      'public no ejecuta ' || v_fn;
  end loop;
end $$;

set local role anon;
select pg_temp.expect_error($q$select public.link_or_create_profile()$q$, 'permission denied for function', '42501');
select pg_temp.expect_error($q$select public.create_project('{}')$q$, 'permission denied for function', '42501');
select pg_temp.expect_error($q$select public.my_invites()$q$, 'permission denied for function', '42501');
select pg_temp.expect_error($q$select public.delete_my_profile()$q$, 'permission denied for function', '42501');
reset role;

-- ---------------------------------------------------------------- link_or_create_profile
set local role authenticated;

-- Sin sesión no hay perfil que crear.
select pg_temp.as_user(null);
select pg_temp.expect_error($q$select public.link_or_create_profile()$q$, 'FORBIDDEN', '42501');

-- A: el claim (sin distinguir mayúsculas) liga el perfil más antiguo.
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
do $$
declare
  r jsonb;
begin
  r := public.link_or_create_profile();
  assert r = '{"handle": "ana-reclamada", "status": "published"}'::jsonb, 'A liga su perfil reclamado: ' || r::text;
  r := public.link_or_create_profile();
  assert r = '{"handle": "ana-reclamada", "status": "published"}'::jsonb, 'segunda llamada devuelve el mismo: ' || r::text;
end $$;

-- B y C: sin claim, perfil pending con handle temporal.
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
declare
  r jsonb;
begin
  r := public.link_or_create_profile();
  assert r ->> 'status' = 'pending', 'B queda pending: ' || r::text;
  assert r ->> 'handle' ~ '^u-[0-9a-f]{8}$', 'handle temporal u-…: ' || r::text;
  assert public.link_or_create_profile() = r, 'B: segunda llamada devuelve el mismo';
end $$;

select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
select public.link_or_create_profile();

-- F: correo sin confirmar, aunque coincida con un claim, recibe un perfil nuevo.
select pg_temp.as_user('ffffffff-0000-0000-0000-000000000006');
do $$
declare
  r jsonb;
begin
  r := public.link_or_create_profile();
  assert r ->> 'status' = 'pending' and r ->> 'handle' ~ '^u-[0-9a-f]{8}$', 'correo sin confirmar no liga el claim: ' || r::text;
end $$;

reset role;

do $$
begin
  assert (select auth_user_id from public.builders where handle = 'ana-reclamada') = 'aaaaaaaa-0000-0000-0000-000000000001',
    'ana-reclamada ligada a A';
  assert (select auth_user_id from public.builders where handle = 'ana-duplicada') is null, 'el otro claim queda sin ligar';
  assert (select auth_user_id from public.builders where handle = 'fede-reclamado') is null,
    'el perfil reclamado por un correo sin confirmar queda sin ligar';
  assert (select email from private.builder_contacts where builder_id = '30000000-0000-0000-0000-000000000001') = 'ana.reclamada@example.com',
    'contactos de A con su correo';
  assert (select display_name from public.builders where auth_user_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'beto',
    'nombre de B desde el correo';
  assert (select email from private.builder_contacts c join public.builders b on b.id = c.builder_id
          where b.auth_user_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 'beto@example.com', 'contactos de B';
  assert (select count(*) from public.builders where auth_user_id = 'bbbbbbbb-0000-0000-0000-000000000002') = 1, 'un solo perfil para B';
end $$;

-- ---------------------------------------------------------------- complete_onboarding
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');

select pg_temp.expect_error($q$select public.complete_onboarding('{"display_name": "Beto Builder", "handle": "beto-builder", "topics": ["agentes"]}')$q$,
  'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.complete_onboarding('{"display_name": "Beto Builder", "handle": "entrar", "avatar_path": "bbbbbbbb-0000-0000-0000-000000000002/b.jpg"}')$q$,
  'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.complete_onboarding('{"display_name": "Beto Builder", "handle": "ana-reclamada", "avatar_path": "bbbbbbbb-0000-0000-0000-000000000002/b.jpg"}')$q$,
  'CONFLICT', '23505');
-- La foto tiene que estar en su carpeta.
select pg_temp.expect_error($q$select public.complete_onboarding('{"display_name": "Beto Builder", "handle": "beto-builder", "avatar_path": "aaaaaaaa-0000-0000-0000-000000000001/a.jpg"}')$q$,
  'VALIDATION', '22023');
-- Temas repetidos o fuera de la lista.
select pg_temp.expect_error($q$select public.complete_onboarding('{"display_name": "Beto Builder", "handle": "beto-builder", "avatar_path": "bbbbbbbb-0000-0000-0000-000000000002/b.jpg", "topics": ["salud", "salud"]}')$q$,
  'VALIDATION', '22023');
-- Compartir WhatsApp sin número.
select pg_temp.expect_error($q$select public.complete_onboarding('{"display_name": "Beto Builder", "handle": "beto-builder", "avatar_path": "bbbbbbbb-0000-0000-0000-000000000002/b.jpg", "contacts": {"share_whatsapp": true, "share_email": false}}')$q$,
  'VALIDATION', '22023');

do $$
declare
  r jsonb;
begin
  r := public.complete_onboarding(
    '{"display_name": " Beto  Builder ", "handle": "beto-builder", "headline": "Hago agentes", "location": "Xela",
      "topics": ["agentes", "salud"], "avatar_path": "bbbbbbbb-0000-0000-0000-000000000002/b.jpg",
      "contacts": {"whatsapp": "+502 5555 1234", "share_whatsapp": true, "share_email": false},
      "status": "hidden", "pinned_rank": 5}');
  assert r = '{"handle": "beto-builder"}'::jsonb, 'onboarding devuelve el handle: ' || r::text;
end $$;

select pg_temp.expect_error($q$select public.complete_onboarding('{"display_name": "Beto Otra Vez", "handle": "beto-dos", "avatar_path": "bbbbbbbb-0000-0000-0000-000000000002/b.jpg"}')$q$,
  'FORBIDDEN', '42501');

reset role;

do $$
begin
  assert (select status = 'published' and display_name = 'Beto Builder' and headline = 'Hago agentes' and location = 'Xela'
            and topics = '{agentes,salud}' and avatar_path = 'bbbbbbbb-0000-0000-0000-000000000002/b.jpg' and pinned_rank is null
          from public.builders where handle = 'beto-builder'), 'B publicado con sus datos';
  assert (select whatsapp = '+502 5555 1234' and share_whatsapp and not share_email
          from private.builder_contacts c join public.builders b on b.id = c.builder_id where b.handle = 'beto-builder'),
    'contactos de B guardados';
end $$;

-- ---------------------------------------------------------------- update_my_profile
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

select public.update_my_profile(
  '{"display_name": "Ana R.", "bio": "Construyo cosas.", "topics": ["agro"], "books": ["Sapiens", " sapiens ", "Dune"],
    "links": {"github": "https://github.com/ana", "website": ""}, "avatar_path": "/home/builders/ana.jpg",
    "status": "hidden", "pinned_rank": 1, "handle": "otra-ana", "speaker_key": "ana", "auth_user_id": null}');

select pg_temp.expect_error($q$select public.update_my_profile('{"avatar_path": null}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"display_name": "A"}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"books": ["1", "2", "3", "4", "5", "6"]}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"github": "http://github.com/ana"}}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"myspace": "https://myspace.com/ana"}}')$q$, 'VALIDATION', '22023');

-- E no tiene perfil.
select pg_temp.as_user('eeeeeeee-0000-0000-0000-000000000005');
select pg_temp.expect_error($q$select public.update_my_profile('{"display_name": "Eli"}')$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.get_my_settings()$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.create_project('{}')$q$, 'FORBIDDEN', '42501');

reset role;

do $$
begin
  assert (select status = 'published' and pinned_rank = 3 and handle = 'ana-reclamada' and speaker_key is null
            and auth_user_id = 'aaaaaaaa-0000-0000-0000-000000000001'
          from public.builders where id = '30000000-0000-0000-0000-000000000001'),
    'update_my_profile no toca status, pinned_rank, handle, speaker_key ni auth_user_id';
  assert (select display_name = 'Ana R.' and bio = 'Construyo cosas.' and topics = '{agro}' and books = '[{"title": "Sapiens"}, {"title": "Dune"}]'::jsonb
            and links = '{"github": "https://github.com/ana"}'::jsonb
          from public.builders where id = '30000000-0000-0000-0000-000000000001'), 'perfil de A actualizado';
  assert (select last_active_at = now() from public.builders where id = '30000000-0000-0000-0000-000000000001'),
    'update_my_profile actualiza last_active_at';
end $$;

-- ---------------------------------------------------------------- settings
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

do $$
declare
  r jsonb;
begin
  r := public.get_my_settings();
  assert r ->> 'email' = 'ana.reclamada@example.com', 'get_my_settings con su correo: ' || r::text;
  assert (r ->> 'share_email')::boolean and (r ->> 'notify_invites')::boolean, 'defaults: ' || r::text;
  perform public.update_my_settings('{"notify_offers": false, "linkedin_url": "https://linkedin.com/in/ana", "share_linkedin": true, "email": "otro@x.com"}');
  r := public.get_my_settings();
  assert not (r ->> 'notify_offers')::boolean and (r ->> 'share_linkedin')::boolean
         and r ->> 'linkedin_url' = 'https://linkedin.com/in/ana' and r ->> 'email' = 'ana.reclamada@example.com',
    'update_my_settings guarda y no cambia el correo: ' || r::text;
end $$;

select pg_temp.expect_error($q$select public.update_my_settings('{"share_email": false, "share_linkedin": false}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_settings('{"notify_offers": "no"}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_settings('{"whatsapp": "llamame"}')$q$, 'VALIDATION', '22023');

-- ---------------------------------------------------------------- create_project
-- C tiene perfil pending: no crea proyectos.
select pg_temp.as_user('cccccccc-0000-0000-0000-000000000003');
select pg_temp.expect_error($q$select public.create_project('{"title": "Algo"}')$q$, 'FORBIDDEN', '42501');

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

-- Validación: temas obligatorios (1–3), un link, búsquedas válidas, portada en su carpeta.
select pg_temp.expect_error($q$select public.create_project('{"title": "Mi proyecto", "one_liner": "Una línea", "problem": "Un problema real con suficiente detalle.", "stage": "idea", "topics": [], "repo_url": "https://github.com/ana/p"}')$q$,
  'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.create_project('{"title": "Mi proyecto", "one_liner": "Una línea", "problem": "Un problema real con suficiente detalle.", "stage": "idea", "topics": ["agro"]}')$q$,
  'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.create_project('{"title": "Mi proyecto", "one_liner": "Una línea", "problem": "Un problema real con suficiente detalle.", "stage": "beta", "topics": ["agro"], "repo_url": "https://github.com/ana/p"}')$q$,
  'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.create_project('{"title": "Mi proyecto", "one_liner": "Una línea", "problem": "Un problema real con suficiente detalle.", "stage": "idea", "topics": ["agro"], "repo_url": "https://github.com/ana/p", "needs": [{"title": "ab"}]}')$q$,
  'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.create_project('{"title": "Mi proyecto", "one_liner": "Una línea", "problem": "Un problema real con suficiente detalle.", "stage": "idea", "topics": ["agro"], "repo_url": "https://github.com/ana/p", "cover_path": "bbbbbbbb-0000-0000-0000-000000000002/c.jpg"}')$q$,
  'VALIDATION', '22023');

do $$
declare
  r jsonb;
begin
  r := public.create_project(
    '{"title": "Mi proyecto", "one_liner": "Una línea", "problem": "Un problema real con suficiente detalle.",
      "stage": "prototipo", "topics": ["agro", "pymes"], "models": ["Claude", "claude"], "stack": ["Next.js"],
      "repo_url": "https://github.com/ana/p", "cover_path": "aaaaaaaa-0000-0000-0000-000000000001/c.jpg",
      "needs": [{"title": "Alguien de diseño", "detail": "Para la landing"}],
      "status": "published", "featured": true, "slug": "otro-slug"}');
  assert r = '{"slug": "mi-proyecto", "status": "pending"}'::jsonb, 'primer proyecto queda pending: ' || r::text;
end $$;

reset role;

do $$
begin
  assert (select created_by = '30000000-0000-0000-0000-000000000001' and topics = '{agro,pymes}'
            and models = '{Claude}' and not featured and status = 'pending' and published_at is null
            and cover_path = 'aaaaaaaa-0000-0000-0000-000000000001/c.jpg'
          from public.projects where slug = 'mi-proyecto'), 'proyecto creado con sus datos';
  assert (select array_agg(pb.builder_id::text || ':' || pb.status || ':' || pb.position) from public.project_builders pb
          join public.projects p on p.id = pb.project_id where p.slug = 'mi-proyecto')
         = array['30000000-0000-0000-0000-000000000001:accepted:0'], 'la autora entra accepted en position 0';
  assert (select count(*) from public.project_needs n join public.projects p on p.id = n.project_id
          where p.slug = 'mi-proyecto' and n.title = 'Alguien de diseño' and n.status = 'open') = 1, 'búsqueda creada';
  assert not exists (select 1 from public.builder_milestones where builder_id = '30000000-0000-0000-0000-000000000001'),
    'sin hito mientras está pending';
end $$;

-- Un organizador lo publica: se crea el hito.
update public.projects set status = 'published' where slug = 'mi-proyecto';
update public.builders set last_active_at = '2026-01-01' where id = '30000000-0000-0000-0000-000000000001';

do $$
begin
  assert (select count(*) from public.builder_milestones
          where builder_id = '30000000-0000-0000-0000-000000000001' and source = 'project' and label = 'Publicó Mi proyecto'
            and happened_on = (now() at time zone 'America/Guatemala')::date) = 1, 'publicar crea el hito';
  assert (select published_at is not null from public.projects where slug = 'mi-proyecto'), 'published_at puesto';
end $$;

-- Volver a publicar no duplica el hito.
update public.projects set status = 'hidden' where slug = 'mi-proyecto';
update public.projects set status = 'published' where slug = 'mi-proyecto';
do $$
begin
  assert (select count(*) from public.builder_milestones where builder_id = '30000000-0000-0000-0000-000000000001') = 1,
    'republicar no duplica el hito';
  assert (select last_active_at = now() from public.builders where id = '30000000-0000-0000-0000-000000000001'),
    'publicar actualiza last_active_at';
end $$;

set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

do $$
declare
  r jsonb;
begin
  r := public.create_project(
    '{"title": "Mi proyecto", "one_liner": "Otra línea", "problem": "Un problema real con suficiente detalle.",
      "stage": "idea", "topics": ["salud"], "demo_url": "https://demo.example.com"}');
  assert r = '{"slug": "mi-proyecto-2", "status": "published"}'::jsonb, 'con uno publicado, el segundo se publica: ' || r::text;
  r := public.create_project(
    '{"title": "Solo de Ana", "one_liner": "Otra línea", "problem": "Un problema real con suficiente detalle.",
      "stage": "idea", "topics": ["salud"], "demo_url": "https://demo.example.com"}');
  assert r ->> 'status' = 'published', 'tercero publicado: ' || r::text;
end $$;

select pg_temp.expect_error($q$select public.create_project('{"title": "Cuarto", "one_liner": "Otra línea", "problem": "Un problema real con suficiente detalle.", "stage": "idea", "topics": ["salud"], "demo_url": "https://demo.example.com"}')$q$,
  'RATE_LIMIT', 'P0001');

reset role;

do $$
begin
  -- Dos proyectos con el mismo título el mismo día dejan un solo hito (unicidad builder, día, label).
  assert (select array_agg(label order by label) from public.builder_milestones
          where builder_id = '30000000-0000-0000-0000-000000000001' and source = 'project')
         = array['Publicó Mi proyecto', 'Publicó Solo de Ana'], 'cada proyecto publicado deja su hito';
  assert (select published_at is not null from public.projects where slug = 'mi-proyecto-2'), 'published_at del publicado directo';
end $$;

-- ---------------------------------------------------------------- update_project
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select pg_temp.expect_error($q$select public.update_project('mi-proyecto', '{"title": "Robado"}')$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.update_project('no-existe', '{"title": "Nada"}')$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.set_project_needs('mi-proyecto', '[]')$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.invite_to_project('mi-proyecto', 'beto-builder')$q$, 'FORBIDDEN', '42501');

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select public.update_project('mi-proyecto',
  '{"title": "Mi proyecto v2", "stage": "en-uso", "status": "hidden", "featured": true, "slug": "otro", "created_by": null}');
select pg_temp.expect_error($q$select public.update_project('mi-proyecto', '{"repo_url": null}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_project('mi-proyecto', '{"topics": ["agro", "agro"]}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_project('mi-proyecto', '{"video_url": "https://vimeo.com/1"}')$q$, 'VALIDATION', '22023');

reset role;

do $$
begin
  assert (select title = 'Mi proyecto v2' and stage = 'en-uso' and status = 'published' and not featured
            and created_by = '30000000-0000-0000-0000-000000000001' and repo_url = 'https://github.com/ana/p'
          from public.projects where slug = 'mi-proyecto'), 'update_project cambia campos, no status, featured, slug ni autor';
end $$;

-- ---------------------------------------------------------------- set_project_needs
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

select pg_temp.expect_error($q$select public.set_project_needs('mi-proyecto',
  '[{"title": "Uno"}, {"title": "Dos"}, {"title": "Tres"}, {"title": "Cuatro"}, {"title": "Cinco"}, {"title": "Seis"}]')$q$,
  'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.set_project_needs('mi-proyecto', '[{"title": "Uno", "status": "closed"}]')$q$,
  'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.set_project_needs('mi-proyecto', '[{"id": "20000000-0000-0000-0000-000000000099", "title": "Ajena"}]')$q$,
  'VALIDATION', '22023');

do $$
declare
  v_id uuid;
begin
  v_id := (select n.id from public.project_needs n join public.projects p on p.id = n.project_id where p.slug = 'mi-proyecto');
  perform public.set_project_needs('mi-proyecto', jsonb_build_array(
    jsonb_build_object('id', v_id, 'title', 'Alguien de diseño UX', 'status', 'resolved'),
    '{"title": "Uno"}'::jsonb, '{"title": "Dos", "detail": "Con detalle"}'::jsonb, '{"title": "Tres"}'::jsonb,
    '{"title": "Cuatro"}'::jsonb, '{"title": "Cinco"}'::jsonb));
  assert (select count(*) from public.project_needs n join public.projects p on p.id = n.project_id where p.slug = 'mi-proyecto') = 6,
    '5 abiertas y 1 resuelta';
  assert (select title = 'Alguien de diseño UX' and status = 'resolved' and position = 0 from public.project_needs where id = v_id),
    'la búsqueda con id se conserva y se actualiza';

  perform public.set_project_needs('mi-proyecto', jsonb_build_array(jsonb_build_object('id', v_id, 'title', 'Diseño', 'status', 'open')));
  assert (select array_agg(id) from public.project_needs n where n.project_id = (select id from public.projects where slug = 'mi-proyecto'))
         = array[v_id], 'reemplaza la lista y conserva la del id';
end $$;

-- ---------------------------------------------------------------- invitaciones
-- C sigue pending: no se le puede invitar.
reset role;
select handle as c_handle from public.builders where auth_user_id = 'cccccccc-0000-0000-0000-000000000003' \gset
set local role authenticated;
select pg_temp.expect_error(format($q$select public.invite_to_project('mi-proyecto', %L)$q$, :'c_handle'), 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.invite_to_project('mi-proyecto', 'no-existe')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.invite_to_project('mi-proyecto', 'ana-reclamada')$q$, 'CONFLICT', '23505');

do $$
begin
  assert public.invite_to_project('mi-proyecto', 'beto-builder') = (select id from public.builders where handle = 'beto-builder'),
    'invite_to_project devuelve el builder invitado';
end $$;
select pg_temp.expect_error($q$select public.invite_to_project('mi-proyecto', 'beto-builder')$q$, 'CONFLICT', '23505');

-- B ve su invitación solo por my_invites (sin correos ni contactos).
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
declare
  r jsonb;
begin
  r := public.my_invites();
  assert r = '[{"slug": "mi-proyecto", "title": "Mi proyecto v2", "invited_by": "Ana R.", "status": "published"}]'::jsonb, 'my_invites de B: ' || r::text;
  assert r::text !~ '@', 'my_invites no trae correos';
  assert not exists (select 1 from public.project_builders where builder_id = (select id from public.builders where handle = 'beto-builder')),
    'B no lee su invitación por RLS';
end $$;
-- Quien no está invitado no responde.
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select pg_temp.expect_error($q$select public.respond_to_invite('mi-proyecto', true)$q$, 'FORBIDDEN', '42501');
do $$ begin assert public.my_invites() = '[]'::jsonb, 'D sin invitaciones'; end $$;

select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select public.respond_to_invite('mi-proyecto', true);
do $$ begin assert public.my_invites() = '[]'::jsonb, 'aceptada ya no está en my_invites'; end $$;

-- Ya miembro, B puede editar e invitar.
select public.update_project('mi-proyecto', '{"one_liner": "Editado por Beto"}');

-- La invitada que dice que no: la fila se borra.
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select public.invite_to_project('mi-proyecto', 'dani');
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select public.respond_to_invite('mi-proyecto', false);

-- Un proyecto oculto no acepta respuestas a sus invitaciones.
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select public.invite_to_project('mi-proyecto-2', 'dani');
reset role;
update public.projects set status = 'hidden' where slug = 'mi-proyecto-2';
set local role authenticated;
select pg_temp.as_user('dddddddd-0000-0000-0000-000000000004');
select pg_temp.expect_error($q$select public.respond_to_invite('mi-proyecto-2', true)$q$, 'FORBIDDEN', '42501');
select pg_temp.expect_error($q$select public.respond_to_invite('mi-proyecto-2', false)$q$, 'FORBIDDEN', '42501');

-- Equipo lleno: 2 aceptados + 4 invitados = 6.
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
select public.invite_to_project('mi-proyecto', h) from unnest(array['extra-uno', 'extra-dos', 'extra-tres', 'extra-cuatro']) as h;
select pg_temp.expect_error($q$select public.invite_to_project('mi-proyecto', 'dani')$q$, 'VALIDATION', '22023');

reset role;

-- El invitado aceptado aparece en la lectura pública.
set local role anon;
do $$
begin
  assert (select array_agg(b.handle order by pb.position) from public.project_builders pb
          join public.builders b on b.id = pb.builder_id
          join public.projects p on p.id = pb.project_id where p.slug = 'mi-proyecto')
         = array['ana-reclamada', 'beto-builder'], 'público ve a la autora y al invitado que aceptó';
end $$;
reset role;

do $$
begin
  assert not exists (select 1 from public.project_builders pb join public.projects p on p.id = pb.project_id
                     where pb.builder_id = '30000000-0000-0000-0000-000000000004' and p.slug = 'mi-proyecto'),
    'rechazar borra la invitación';
  assert (select pb.status from public.project_builders pb join public.projects p on p.id = pb.project_id
          where pb.builder_id = '30000000-0000-0000-0000-000000000004' and p.slug = 'mi-proyecto-2') = 'invited',
    'la invitación al proyecto oculto sigue sin responder';
  assert (select one_liner from public.projects where slug = 'mi-proyecto') = 'Editado por Beto', 'B editó como miembro';
  assert (select invited_by from public.project_builders where builder_id = '30000000-0000-0000-0000-000000000011')
         = (select id from public.builders where handle = 'beto-builder'), 'invited_by guarda quién invitó';
end $$;

-- ---------------------------------------------------------------- delete_my_profile
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$
declare
  r jsonb;
begin
  r := public.create_project(
    '{"title": "De Beto", "one_liner": "Solo de Beto", "problem": "Un problema real con suficiente detalle.",
      "stage": "idea", "topics": ["agentes"], "repo_url": "https://github.com/beto/p"}');
  assert r = '{"slug": "de-beto", "status": "pending"}'::jsonb, 'proyecto de B: ' || r::text;
end $$;
select public.delete_my_profile();
select pg_temp.expect_error($q$select public.delete_my_profile()$q$, 'FORBIDDEN', '42501');
reset role;

do $$
begin
  assert not exists (select 1 from public.builders where handle = 'beto-builder'), 'perfil de B borrado';
  assert not exists (select 1 from private.builder_contacts where email = 'beto@example.com'), 'contactos de B borrados';
  assert (select status from public.projects where slug = 'de-beto') = 'hidden', 'proyecto de un solo miembro queda hidden';
  assert (select status from public.projects where slug = 'mi-proyecto') = 'published', 'proyecto con más miembros sigue publicado';
  assert (select count(*) from public.project_builders pb join public.projects p on p.id = pb.project_id
          where p.slug = 'mi-proyecto' and pb.status = 'accepted') = 1, 'B sale del equipo';
  assert (select invited_by is null from public.project_builders where builder_id = '30000000-0000-0000-0000-000000000011'),
    'invited_by queda en null al borrar a quien invitó';
end $$;

-- Al volver a entrar, B recibe un perfil nuevo.
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-0000-0000-0000-000000000002');
do $$ begin assert public.link_or_create_profile() ->> 'status' = 'pending', 'B vuelve como pending'; end $$;
reset role;

select 'red_entrega_1_writes_test: OK' as result;

rollback;
