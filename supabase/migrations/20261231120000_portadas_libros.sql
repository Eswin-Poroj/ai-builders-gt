-- Portadas de libros sin ISBN: el servidor las busca en Open Library por
-- título y autor y guarda el número en books[].cover (0 = se buscó y no había).
-- Idempotente: se puede correr dos veces.

-- Igual que en 20261227120000_perfil_jsonb.sql, más la clave cover.
create or replace function private.clean_books(p_value jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_out jsonb := '[]'::jsonb;
  v_item jsonb;
  v_title text;
  v_author text;
  v_isbn text;
  v_url text;
  v_cover jsonb;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return v_out;
  end if;
  if jsonb_typeof(p_value) <> 'array' then
    perform private.fail('VALIDATION');
  end if;
  for v_item in select x from jsonb_array_elements(p_value) with ordinality as e(x, i) order by i
  loop
    if jsonb_typeof(v_item) = 'string' then
      v_item := jsonb_build_object('title', v_item);
    elsif jsonb_typeof(v_item) <> 'object'
       or exists (select 1 from jsonb_each(v_item) as k(key, value)
                  where k.key not in ('title', 'author', 'isbn', 'url', 'cover')
                     or (k.key <> 'cover' and jsonb_typeof(k.value) not in ('string', 'null'))) then
      perform private.fail('VALIDATION');
    end if;

    v_title := private.clean_text(v_item ->> 'title');
    v_author := private.clean_text(v_item ->> 'author');
    v_isbn := private.clean_isbn(v_item ->> 'isbn');
    v_url := private.clean_url(v_item ->> 'url');
    -- cover: número de portada de Open Library (0 = se buscó y no había).
    v_cover := v_item -> 'cover';
    if v_cover is not null and jsonb_typeof(v_cover) = 'null' then
      v_cover := null;
    end if;
    if v_cover is not null and (
      jsonb_typeof(v_cover) <> 'number'
      or (v_cover #>> '{}') !~ '^[0-9]{1,10}$'
      or (v_cover #>> '{}')::bigint > 2147483647
    ) then
      perform private.fail('VALIDATION');
    end if;

    if v_title is null then
      -- Un título suelto vacío se ignora; un libro con datos y sin título, no.
      continue when v_author is null and v_isbn is null and v_url is null;
      perform private.fail('VALIDATION');
    end if;
    if char_length(v_title) > 80 or char_length(coalesce(v_author, '')) > 80 then
      perform private.fail('VALIDATION');
    end if;
    if v_url is not null and not private.host_in(private.url_host(v_url), private.book_stores()) then
      perform private.fail('VALIDATION');
    end if;

    if not exists (select 1 from jsonb_array_elements(v_out) as o(x) where lower(o.x ->> 'title') = lower(v_title)) then
      v_out := v_out || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
        'title', v_title, 'author', v_author, 'isbn', v_isbn, 'url', v_url, 'cover', v_cover
      )));
    end if;
  end loop;
  if jsonb_array_length(v_out) > 5 then
    perform private.fail('VALIDATION');
  end if;
  return v_out;
end;
$$;
revoke all on function private.clean_books(jsonb) from public, anon, authenticated;

-- Los libros publicados que todavía no tienen portada buscada (sin ISBN y sin
-- cover), en orden al azar para que un libro sin suerte no tape a los demás.
-- Solo para el cron (clave de servicio).
create or replace function public.book_cover_backlog(p_limit integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_limit is null or p_limit < 1 or p_limit > 50 then
    perform private.fail('VALIDATION');
  end if;
  return coalesce((
    select jsonb_agg(item)
    from (
      select jsonb_strip_nulls(jsonb_build_object(
        'builder_id', b.id,
        'handle', b.handle,
        'title', e.x ->> 'title',
        'author', e.x ->> 'author'
      )) as item
      from public.builders b
      cross join lateral jsonb_array_elements(b.books) as e(x)
      where b.status = 'published'
        and jsonb_typeof(b.books) = 'array'
        and not (e.x ? 'isbn')
        and not (e.x ? 'cover')
      order by random()
      limit p_limit
    ) q
  ), '[]'::jsonb);
end;
$$;

-- Le pone la portada a un libro que no tenía ni ISBN ni portada. false si el
-- libro ya no está así (la persona lo cambió mientras tanto).
create or replace function public.set_book_cover(p_builder_id uuid, p_title text, p_cover integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_books jsonb;
  v_index integer;
begin
  if p_cover is null or p_cover < 0 then
    perform private.fail('VALIDATION');
  end if;
  select b.books into v_books from public.builders b where b.id = p_builder_id for update;
  if v_books is null or jsonb_typeof(v_books) <> 'array' then
    return false;
  end if;
  select e.i - 1 into v_index
  from jsonb_array_elements(v_books) with ordinality as e(x, i)
  where lower(e.x ->> 'title') = lower(btrim(coalesce(p_title, '')))
    and not (e.x ? 'isbn')
    and not (e.x ? 'cover')
  limit 1;
  if v_index is null then
    return false;
  end if;
  update public.builders b
  set books = jsonb_set(v_books, array[v_index::text, 'cover'], to_jsonb(p_cover))
  where b.id = p_builder_id;
  return true;
end;
$$;

revoke all on function public.book_cover_backlog(integer) from public, anon, authenticated;
revoke all on function public.set_book_cover(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.book_cover_backlog(integer) to service_role;
grant execute on function public.set_book_cover(uuid, text, integer) to service_role;

insert into private.schema_log (name) values ('20261231120000_portadas_libros.sql') on conflict do nothing;
