-- Libros y links del perfil en JSONB, con forma fija. Idempotente: se puede
-- correr más de una vez.
--
-- 1. builders.books pasa de text[] a jsonb: una lista de hasta 5 libros
--    [{"title", "author"?, "isbn"?, "url"?}]. El enlace de compra solo puede ser
--    de una tienda de la lista (BOOK_STORES en src/lib/builders/books.ts).
--    clean_books sigue aceptando títulos sueltos (["Sapiens"]) mientras la app
--    vieja esté desplegada.
-- 2. builders.links acepta más redes, cada una con su dominio (LINK_NETWORKS en
--    src/lib/builders/links.ts), "website" con cualquier https, y "otros":
--    hasta 3 links con nombre ([{"label", "url"}]).
--
-- Las listas de tiendas y redes de esta migración y las del código tienen que
-- ser las mismas: lo revisa src/lib/builders/profile-lists.test.ts.

-- ---------------------------------------------------------------------------
-- Ayudas: dominio de una URL
-- ---------------------------------------------------------------------------

-- Dominio en minúsculas de una URL https, o null si no tiene esa forma (sin
-- usuario@, sin espacios). "https://a.com@b.com" no pasa.
create or replace function private.url_host(p_url text)
returns text
language sql
immutable
set search_path = ''
as $$
  select lower(m[1])
  from regexp_match(coalesce(p_url, ''), '^https://([A-Za-z0-9.-]+)(:[0-9]+)?([/?#][^[:space:]]*)?$') as m;
$$;

-- El dominio es uno de la lista o un subdominio de uno.
create or replace function private.host_in(p_host text, p_domains text[])
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_host is not null and exists (
    select 1 from unnest(p_domains) as d(x) where p_host = d.x or p_host like '%.' || d.x
  );
$$;

-- ---------------------------------------------------------------------------
-- 1. Libros
-- ---------------------------------------------------------------------------

create or replace function private.book_stores()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'amazon.com', 'amazon.com.mx', 'amazon.es',
    'sophosenlinea.com', 'artemisedinter.com', 'pacifiko.com', 'buscalibre.com',
    'books.apple.com', 'play.google.com'
  ]::text[];
$$;

-- ISBN-10 o ISBN-13 sin guiones ni espacios (la X final del ISBN-10 en
-- mayúscula), o null si viene vacío. VALIDATION si no tiene forma de ISBN.
create or replace function private.clean_isbn(p_value text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := upper(regexp_replace(coalesce(p_value, ''), '[[:space:]-]', '', 'g'));
begin
  if v = '' then
    return null;
  end if;
  if v !~ '^([0-9]{9}[0-9X]|97[89][0-9]{10})$' then
    perform private.fail('VALIDATION');
  end if;
  return v;
end;
$$;

-- Libros: hasta 5, sin repetir título (sin distinguir mayúsculas). Cada uno es
-- un título suelto o {"title", "author", "isbn", "url"}; título de 1 a 80,
-- autor hasta 80, url https de una tienda de la lista.
-- Antes devolvía text[]: se cambia el tipo, por eso se borra primero (solo lo
-- llaman update_my_profile y books_valid, que lo buscan al correr).
drop function if exists private.clean_books(jsonb);
create function private.clean_books(p_value jsonb)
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
                  where k.key not in ('title', 'author', 'isbn', 'url')
                     or jsonb_typeof(k.value) not in ('string', 'null')) then
      perform private.fail('VALIDATION');
    end if;

    v_title := private.clean_text(v_item ->> 'title');
    v_author := private.clean_text(v_item ->> 'author');
    v_isbn := private.clean_isbn(v_item ->> 'isbn');
    v_url := private.clean_url(v_item ->> 'url');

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
        'title', v_title, 'author', v_author, 'isbn', v_isbn, 'url', v_url
      )));
    end if;
  end loop;
  if jsonb_array_length(v_out) > 5 then
    perform private.fail('VALIDATION');
  end if;
  return v_out;
end;
$$;

-- Para el check de la columna: la lista ya está limpia.
create or replace function private.books_valid(p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  return jsonb_typeof(p_value) = 'array'
     and not exists (select 1 from jsonb_array_elements(p_value) as e(x) where jsonb_typeof(x) <> 'object')
     and private.clean_books(p_value) = p_value;
exception
  when others then
    return false;
end;
$$;

-- text[] de antes → [{"title"}], en el mismo orden.
create or replace function private.books_from_titles(p_titles text[])
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', t.x) order by t.i), '[]'::jsonb)
  from unnest(p_titles) with ordinality as t(x, i);
$$;

do $$
begin
  if (select data_type from information_schema.columns
      where table_schema = 'public' and table_name = 'builders' and column_name = 'books') = 'ARRAY' then
    alter table public.builders drop constraint if exists builders_books_valid;
    alter table public.builders alter column books drop default;
    alter table public.builders alter column books type jsonb using private.books_from_titles(books);
    alter table public.builders alter column books set default '[]'::jsonb;
  end if;
end;
$$;

alter table public.builders drop constraint if exists builders_books_valid;
alter table public.builders add constraint builders_books_valid check (private.books_valid(books));

-- ---------------------------------------------------------------------------
-- 2. Links
-- ---------------------------------------------------------------------------

-- Redes con su dominio. "website" (cualquier https) y "otros" van aparte.
create or replace function private.link_networks()
returns table (key text, domains text[])
language sql
immutable
set search_path = ''
as $$
  values
    ('github', array['github.com']),
    ('linkedin', array['linkedin.com']),
    ('x', array['x.com', 'twitter.com']),
    ('instagram', array['instagram.com']),
    ('youtube', array['youtube.com', 'youtu.be']),
    ('tiktok', array['tiktok.com']),
    ('facebook', array['facebook.com']),
    ('threads', array['threads.net', 'threads.com']),
    ('bluesky', array['bsky.app']),
    ('huggingface', array['huggingface.co']),
    ('kaggle', array['kaggle.com']),
    ('gitlab', array['gitlab.com']),
    ('medium', array['medium.com']),
    ('devto', array['dev.to']),
    ('behance', array['behance.net']),
    ('dribbble', array['dribbble.com']);
$$;

-- Links del perfil: cada red con su dominio, "website" con cualquier https y
-- "otros" con hasta 3 {"label" de 1 a 30, "url" https}.
create or replace function private.clean_links(p_value jsonb)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_out jsonb := '{}'::jsonb;
  v_key text;
  v_val jsonb;
  v_url text;
  v_domains text[];
  v_other jsonb;
  v_others jsonb := '[]'::jsonb;
  v_label text;
begin
  if p_value is null or jsonb_typeof(p_value) = 'null' then
    return v_out;
  end if;
  if jsonb_typeof(p_value) <> 'object' then
    perform private.fail('VALIDATION');
  end if;
  for v_key, v_val in select key, value from jsonb_each(p_value)
  loop
    if v_key = 'otros' then
      continue when jsonb_typeof(v_val) = 'null';
      if jsonb_typeof(v_val) <> 'array' then
        perform private.fail('VALIDATION');
      end if;
      for v_other in select x from jsonb_array_elements(v_val) with ordinality as e(x, i) order by i
      loop
        if jsonb_typeof(v_other) <> 'object'
           or exists (select 1 from jsonb_each(v_other) as k(key, value)
                      where k.key not in ('label', 'url') or jsonb_typeof(k.value) not in ('string', 'null')) then
          perform private.fail('VALIDATION');
        end if;
        v_label := private.clean_text(v_other ->> 'label');
        v_url := private.clean_url(v_other ->> 'url');
        continue when v_label is null and v_url is null;
        if v_label is null or v_url is null or char_length(v_label) > 30 or private.url_host(v_url) is null then
          perform private.fail('VALIDATION');
        end if;
        v_others := v_others || jsonb_build_array(jsonb_build_object('label', v_label, 'url', v_url));
      end loop;
      if jsonb_array_length(v_others) > 3 then
        perform private.fail('VALIDATION');
      end if;
      continue;
    end if;

    if jsonb_typeof(v_val) not in ('string', 'null') then
      perform private.fail('VALIDATION');
    end if;
    if v_key = 'website' then
      v_domains := null;
    else
      select n.domains into v_domains from private.link_networks() as n where n.key = v_key;
      if not found then
        perform private.fail('VALIDATION');
      end if;
    end if;
    v_url := private.clean_url(v_val #>> '{}');
    continue when v_url is null;
    if private.url_host(v_url) is null
       or (v_domains is not null and not private.host_in(private.url_host(v_url), v_domains)) then
      perform private.fail('VALIDATION');
    end if;
    v_out := v_out || jsonb_build_object(v_key, v_url);
  end loop;
  if jsonb_array_length(v_others) > 0 then
    v_out := v_out || jsonb_build_object('otros', v_others);
  end if;
  return v_out;
end;
$$;

revoke all on function private.url_host(text) from public, anon, authenticated;
revoke all on function private.host_in(text, text[]) from public, anon, authenticated;
revoke all on function private.book_stores() from public, anon, authenticated;
revoke all on function private.clean_isbn(text) from public, anon, authenticated;
revoke all on function private.clean_books(jsonb) from public, anon, authenticated;
revoke all on function private.books_valid(jsonb) from public, anon, authenticated;
revoke all on function private.books_from_titles(text[]) from public, anon, authenticated;
revoke all on function private.link_networks() from public, anon, authenticated;
revoke all on function private.clean_links(jsonb) from public, anon, authenticated;
