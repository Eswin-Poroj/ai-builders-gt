-- Pruebas de 20261210120100_red_seed.sql (carga inicial de perfiles y
-- grabaciones). Corre dentro de una transacción y la revierte. Se corre con
-- `bash supabase/tests/run.sh` desde la raíz del repo (usa \i con ruta relativa).
-- Termina con "red_seed_test: OK"; cualquier fallo aborta con el motivo.

begin;

-- Esta prueba vuelve a aplicar migraciones de antes de 20261227120000_perfil_jsonb,
-- que esperan books como text[]. Mientras dura (se revierte al final), books
-- vuelve a ser text[] con su check de entonces.
create function pg_temp.book_titles(p jsonb) returns text[] language sql immutable as $$
  select coalesce(array_agg(x ->> 'title' order by i), '{}') from jsonb_array_elements(p) with ordinality as e(x, i);
$$;
alter table public.builders drop constraint if exists builders_books_valid;
alter table public.builders alter column books drop default;
alter table public.builders alter column books type text[] using pg_temp.book_titles(books);
alter table public.builders alter column books set default '{}';
alter table public.builders add constraint builders_books_valid check (cardinality(books) <= 5 and private.text_items_fit(books, 80));
drop function private.clean_books(jsonb);

do $$
declare
  v_n integer;
begin
  select count(*) into v_n from public.builders
   where status = 'published' and auth_user_id is null
     and avatar_path = '/home/builders/' || handle || '.jpg';
  if v_n <> 13 then raise exception 'esperaba 13 builders published sin cuenta, hay %', v_n; end if;

  select count(*) into v_n from public.builders where pinned_rank is not null;
  if v_n <> 8 then raise exception 'esperaba 8 con pinned_rank, hay %', v_n; end if;

  if (select array_agg(handle order by pinned_rank) from public.builders where pinned_rank is not null)
     <> array['yeffri-salazar','giovanni-castillo','diego-rosales','cristina-coutino',
              'ludwing-ixcayau','victor-marroquin','marvin-mazariegos','jossemar-cordero'] then
    raise exception 'pinned_rank no sigue el orden de BUILDERS';
  end if;

  select count(*) into v_n from public.builders
   where not private.topics_valid(topics, 0, 3);
  if v_n <> 0 then raise exception '% builders con temas fuera de la lista', v_n; end if;

  if (select topics from public.builders where handle = 'yeffri-salazar') <> array['robots','educacion'] then
    raise exception 'temas de Yeffri mal mapeados: %', (select topics from public.builders where handle = 'yeffri-salazar');
  end if;

  select count(*) into v_n from public.builders where speaker_key is not null;
  if v_n <> 9 then raise exception 'esperaba 9 con speaker_key, hay %', v_n; end if;
  if exists (select 1 from public.builders where speaker_key is not null and speaker_key <> handle) then
    raise exception 'speaker_key debe ser igual al handle';
  end if;

  if (select books from public.builders where handle = 'ludwing-ixcayau')
     <> array['The Design of Everyday Things','The Lean Startup','The Innovator’s Dilemma','Scaling Up'] then
    raise exception 'libros de Ludwing mal copiados';
  end if;
  if (select links from public.builders where handle = 'yeffri-salazar')
     <> '{"linkedin":"https://www.linkedin.com/in/yeffrimic"}'::jsonb then
    raise exception 'links de Yeffri mal copiados';
  end if;

  select count(*) into v_n from public.talk_recordings;
  if v_n <> 5 then raise exception 'esperaba 5 grabaciones, hay %', v_n; end if;
  if (select youtube_url from public.talk_recordings where date_key = '2026-11-10')
     <> 'https://www.youtube.com/watch?v=b6bY0bTZ8AQ' then
    raise exception 'grabación del 2026-11-10 mal copiada';
  end if;

  -- Hitos: solo eventos, nunca charlas.
  select count(*) into v_n from public.builder_milestones where source = 'event';
  if v_n <> 5 then raise exception 'esperaba 5 hitos de evento, hay %', v_n; end if;
  if exists (select 1 from public.builder_milestones where source <> 'event') then
    raise exception 'hay hitos que no son de evento';
  end if;
  if not exists (
    select 1 from public.builder_milestones m join public.builders b on b.id = m.builder_id
     where b.handle = 'yeffri-salazar' and m.happened_on = date '2026-12-01'
       and m.label = 'Compartió Hermes en el grupo'
  ) then raise exception 'falta el hito de Hermes'; end if;
  if not exists (
    select 1 from public.builder_milestones m join public.builders b on b.id = m.builder_id
     where b.handle = 'diego-rosales' and m.happened_on = date '2026-09-19'
  ) then raise exception 'falta el hito de Xela de Diego'; end if;
end;
$$;

-- Aplicarla otra vez no duplica ni cambia nada.
create temp table seed_before as
  select (select count(*) from public.builders) as b,
         (select count(*) from public.builder_milestones) as m,
         (select count(*) from public.talk_recordings) as r;

\i supabase/migrations/20261210120100_red_seed.sql

do $$
declare
  v_b record;
  v_a record;
begin
  select * into v_b from seed_before;
  select (select count(*) from public.builders) as b,
         (select count(*) from public.builder_milestones) as m,
         (select count(*) from public.talk_recordings) as r into v_a;
  if v_a.b <> v_b.b or v_a.m <> v_b.m or v_a.r <> v_b.r then
    raise exception 'la segunda carga duplicó filas: % -> %', v_b, v_a;
  end if;
end;
$$;

-- Filas que ya existían: la sin cuenta se pone al día; la ligada a una cuenta no se toca.
delete from public.builders where handle in ('yeffri-salazar', 'victor-marroquin');
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000f1', 'v@example.com');
insert into public.builders (handle, display_name, status, auth_user_id, headline)
  values ('victor-marroquin', 'Víctor propio', 'pending', '00000000-0000-0000-0000-0000000000f1', 'Lo escribió él');
insert into public.builders (handle, display_name, status) values ('yeffri-salazar', 'Yeffri S.', 'pending');

\i supabase/migrations/20261210120100_red_seed.sql

do $$
declare
  r record;
begin
  select * into r from public.builders where handle = 'yeffri-salazar';
  if r.status <> 'published' or r.display_name <> 'Yeffri Salazar' or r.pinned_rank <> 1
     or r.headline <> 'Arduino Guatemala' or r.topics <> array['robots','educacion']
     or r.avatar_path <> '/home/builders/yeffri-salazar.jpg' or r.links ? 'linkedin' is not true then
    raise exception 'la fila existente sin cuenta no se puso al día: %', r;
  end if;

  select * into r from public.builders where handle = 'victor-marroquin';
  if r.display_name <> 'Víctor propio' or r.status <> 'pending' or r.headline <> 'Lo escribió él'
     or r.pinned_rank is not null or r.speaker_key is not null or r.topics <> '{}' then
    raise exception 'la fila ligada a una cuenta fue modificada: %', r;
  end if;
end;
$$;

\i supabase/migrations/20261210120100_red_seed.sql

do $$
begin
  if (select count(*) from public.builders where handle = 'yeffri-salazar' and status = 'published') <> 1 then
    raise exception 'fila de Yeffri duplicada o perdida';
  end if;
end;
$$;

select 'red_seed_test: OK';

rollback;
