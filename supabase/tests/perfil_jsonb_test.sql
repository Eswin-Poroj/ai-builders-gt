-- Pruebas de 20261227120000_perfil_jsonb.sql. Corre dentro de una transacción
-- y la revierte. Se corre con `bash supabase/tests/run.sh`.
-- Termina con "perfil_jsonb_test: OK"; cualquier fallo aborta con el motivo.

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

insert into auth.users (id, email, email_confirmed_at) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'ana@example.com', now());
insert into public.builders (id, handle, display_name, status, auth_user_id, avatar_path) values
  ('80000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'published', 'aaaaaaaa-0000-0000-0000-000000000001',
   'aaaaaaaa-0000-0000-0000-000000000001/a.jpg');

-- ---------------------------------------------------------------- columna
do $$
begin
  assert (select data_type from information_schema.columns
          where table_schema = 'public' and table_name = 'builders' and column_name = 'books') = 'jsonb',
    'books es jsonb';
  assert (select books = '[]'::jsonb from public.builders where handle = 'ana'), 'books nace como []';
  assert private.books_from_titles(array['A', 'B']) = '[{"title": "A"}, {"title": "B"}]'::jsonb,
    'los títulos de antes pasan a objetos en el mismo orden';
end $$;

-- El check de la columna no deja guardar una lista sucia ni por SQL directo.
select pg_temp.expect_error($q$update public.builders set books = '["Suelto"]' where handle = 'ana'$q$, 'builders_books_valid');
select pg_temp.expect_error($q$update public.builders set books = '[{"title": "x", "url": "https://evil.com/x"}]' where handle = 'ana'$q$, 'builders_books_valid');
select pg_temp.expect_error($q$update public.builders set books = '{"title": "x"}' where handle = 'ana'$q$, 'builders_books_valid');

-- ---------------------------------------------------------------- libros
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');

do $$
declare
  r jsonb;
begin
  perform public.update_my_profile('{"books": [
    {"title": " The Lean  Startup ", "author": "Eric Ries", "isbn": "978-0-307-88789-4",
     "url": "https://www.amazon.com/dp/0307887898"},
    {"title": "Hábitos atómicos", "url": "https://tienda.sophosenlinea.com/libro/habitos_1"},
    {"title": "the lean startup"},
    "Sapiens",
    {"title": "", "author": null}
  ]}');
  select books into r from public.builders where handle = 'ana';
  assert r = '[
    {"title": "The Lean Startup", "author": "Eric Ries", "isbn": "9780307887894", "url": "https://www.amazon.com/dp/0307887898"},
    {"title": "Hábitos atómicos", "url": "https://tienda.sophosenlinea.com/libro/habitos_1"},
    {"title": "Sapiens"}
  ]'::jsonb, 'libros limpios: ' || r::text;
end $$;

-- ISBN-10 con X.
do $$
begin
  perform public.update_my_profile('{"books": [{"title": "Uno", "isbn": "0-8044-2957-x"}]}');
  assert (select books -> 0 ->> 'isbn' from public.builders where handle = 'ana') = '080442957X', 'ISBN-10 con X';
end $$;

select pg_temp.expect_error($q$select public.update_my_profile('{"books": [{"title": "x", "url": "https://evil.com/libro"}]}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"books": [{"title": "x", "url": "https://amazon.com.evil.com/libro"}]}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"books": [{"title": "x", "url": "https://amazon.com@evil.com/libro"}]}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"books": [{"title": "x", "url": "http://www.amazon.com/libro"}]}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"books": [{"title": "x", "isbn": "12345"}]}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"books": [{"title": "x", "precio": "Q100"}]}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"books": [{"author": "Sin título"}]}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"books": ["1", "2", "3", "4", "5", "6"]}')$q$, 'VALIDATION', '22023');

-- ---------------------------------------------------------------- links
do $$
declare
  r jsonb;
begin
  perform public.update_my_profile('{"links": {
    "github": "https://github.com/ana", "linkedin": "https://www.linkedin.com/in/ana",
    "youtube": "https://youtu.be/abc", "huggingface": "https://huggingface.co/ana",
    "website": "https://ana.dev", "x": "", "tiktok": null,
    "otros": [{"label": " Mi blog ", "url": "https://blog.ana.dev"}, {"label": "", "url": ""}]
  }}');
  select links into r from public.builders where handle = 'ana';
  assert r = '{"github": "https://github.com/ana", "linkedin": "https://www.linkedin.com/in/ana",
    "youtube": "https://youtu.be/abc", "huggingface": "https://huggingface.co/ana", "website": "https://ana.dev",
    "otros": [{"label": "Mi blog", "url": "https://blog.ana.dev"}]}'::jsonb, 'links limpios: ' || r::text;

  perform public.update_my_profile('{"links": {"github": "https://github.com/ana", "otros": []}}');
  assert (select links from public.builders where handle = 'ana') = '{"github": "https://github.com/ana"}'::jsonb,
    'sin otros no se guarda la llave';
end $$;

select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"github": "https://gitlab.com/ana"}}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"linkedin": "https://linkedin.com.evil.com/in/ana"}}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"myspace": "https://myspace.com/ana"}}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"website": "https://a.com@evil.com"}}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"otros": [{"label": "Sin link"}]}}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"otros": [{"label": "1", "url": "https://a.com"}, {"label": "2", "url": "https://b.com"}, {"label": "3", "url": "https://c.com"}, {"label": "4", "url": "https://d.com"}]}}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"otros": [{"label": "Un nombre demasiado largo para un link", "url": "https://a.com"}]}}')$q$, 'VALIDATION', '22023');
select pg_temp.expect_error($q$select public.update_my_profile('{"links": {"otros": {"label": "x", "url": "https://a.com"}}}')$q$, 'VALIDATION', '22023');

-- El LinkedIn sigue pasando al contacto (trigger de 20261226120000).
do $$
begin
  perform public.update_my_profile('{"links": {"linkedin": "https://linkedin.com/in/ana-jsonb"}}');
  assert public.get_my_settings() ->> 'linkedin_url' = 'https://linkedin.com/in/ana-jsonb', 'el contacto sigue al perfil';
end $$;

reset role;

select 'perfil_jsonb_test: OK' as result;

rollback;
