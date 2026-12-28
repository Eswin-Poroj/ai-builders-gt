-- Pruebas de 20261231120000_portadas_libros.sql: la portada que se encuentra
-- por título (books[].cover) y el relleno de los libros que ya estaban.
-- Corre en una transacción y la revierte. Termina con "portadas_libros_test: OK".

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

-- ---------------------------------------------------------------- clean_books
do $$
begin
  assert private.clean_books('[{"title": "A", "cover": 8231856}]') = '[{"title": "A", "cover": 8231856}]', 'acepta la portada';
  assert private.clean_books('[{"title": "A", "cover": 0}]') = '[{"title": "A", "cover": 0}]', '0: se buscó y no había';
  assert private.clean_books('[{"title": "A", "cover": null}]') = '[{"title": "A"}]', 'null se quita';
  assert private.clean_books('[{"title": "A", "isbn": "9780307887894"}]') = '[{"title": "A", "isbn": "9780307887894"}]', 'lo de antes sigue igual';
  assert private.books_valid('[{"title": "A", "cover": 12}]'), 'el check de la tabla la acepta';
end $$;
select pg_temp.expect_error($q$select private.clean_books('[{"title": "A", "cover": -1}]')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select private.clean_books('[{"title": "A", "cover": 1.5}]')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select private.clean_books('[{"title": "A", "cover": "12"}]')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select private.clean_books('[{"title": "A", "cover": 3000000000}]')$q$, 'VALIDATION');
select pg_temp.expect_error($q$select private.clean_books('[{"title": "A", "otra": "x"}]')$q$, 'VALIDATION');

-- ---------------------------------------------------------------- relleno
insert into public.builders (id, handle, display_name, status, books) values
  ('a0000000-0000-0000-0000-000000000001', 'ana', 'Ana', 'published',
   '[{"title": "The Lean Startup", "author": "Eric Ries"}, {"title": "Con ISBN", "isbn": "9780307887894"}, {"title": "Ya tiene", "cover": 5}, {"title": "No hay", "cover": 0}]'),
  ('a0000000-0000-0000-0000-000000000002', 'beto', 'Beto', 'published', '[{"title": "Co-Intelligence"}]'),
  ('a0000000-0000-0000-0000-000000000003', 'oculto', 'Oculto', 'hidden', '[{"title": "Oculto"}]');

do $$
declare
  v_fn regprocedure;
begin
  foreach v_fn in array array['public.book_cover_backlog(integer)', 'public.set_book_cover(uuid, text, integer)']::regprocedure[] loop
    assert (select prosecdef from pg_proc where oid = v_fn), v_fn || ' es security definer';
    assert (select proconfig = array['search_path=""'] from pg_proc where oid = v_fn), v_fn || ' con search_path vacío';
    assert has_function_privilege('service_role', v_fn, 'execute'), 'service_role ejecuta ' || v_fn;
    assert not has_function_privilege('authenticated', v_fn, 'execute'), 'authenticated no ejecuta ' || v_fn;
    assert not has_function_privilege('anon', v_fn, 'execute'), 'anon no ejecuta ' || v_fn;
  end loop;
end $$;

set local role service_role;
do $$
declare
  v jsonb := public.book_cover_backlog(10);
begin
  -- Solo los publicados, sin ISBN y sin portada buscada.
  assert jsonb_array_length(v) = 2, 'dos por buscar: ' || v;
  assert v @> '[{"builder_id": "a0000000-0000-0000-0000-000000000001", "handle": "ana", "title": "The Lean Startup", "author": "Eric Ries"}]', 'Lean Startup: ' || v;
  assert v @> '[{"builder_id": "a0000000-0000-0000-0000-000000000002", "handle": "beto", "title": "Co-Intelligence"}]', 'Co-Intelligence: ' || v;
  assert jsonb_array_length(public.book_cover_backlog(1)) = 1, 'respeta el límite';

  assert public.set_book_cover('a0000000-0000-0000-0000-000000000001', 'the lean startup', 8231856), 'pone la portada';
  assert not public.set_book_cover('a0000000-0000-0000-0000-000000000001', 'Ya tiene', 9), 'no pisa una portada';
  assert not public.set_book_cover('a0000000-0000-0000-0000-000000000001', 'Con ISBN', 9), 'no toca un libro con ISBN';
  assert not public.set_book_cover('a0000000-0000-0000-0000-000000000001', 'Ese no está', 9), 'título que no está';
  assert public.set_book_cover('a0000000-0000-0000-0000-000000000002', 'Co-Intelligence', 0), 'no había portada';
  assert public.book_cover_backlog(10) = '[]'::jsonb, 'ya no queda nada por buscar';
end $$;
select pg_temp.expect_error($q$select public.book_cover_backlog(0)$q$, 'VALIDATION');
select pg_temp.expect_error($q$select public.set_book_cover('a0000000-0000-0000-0000-000000000002', 'x', -1)$q$, 'VALIDATION');
reset role;

do $$
begin
  assert (select books from public.builders where handle = 'ana') =
    '[{"title": "The Lean Startup", "author": "Eric Ries", "cover": 8231856}, {"title": "Con ISBN", "isbn": "9780307887894"}, {"title": "Ya tiene", "cover": 5}, {"title": "No hay", "cover": 0}]'::jsonb,
    'solo cambió ese libro, en su lugar';
  assert (select books from public.builders where handle = 'beto') = '[{"title": "Co-Intelligence", "cover": 0}]'::jsonb, 'beto';
end $$;

select 'portadas_libros_test: OK';
rollback;
