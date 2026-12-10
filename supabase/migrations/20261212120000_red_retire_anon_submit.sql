-- ATENCIÓN, ORDEN DE DESPLIEGUE: aplicar DESPUÉS de que el deploy de este PR
-- esté en producción. El código anterior lee `projects.categories` y llama
-- `submit_project`: con esta migración aplicada antes, /proyectos,
-- /proyectos/[slug] y /builders/[handle] devuelven 500 y /proyectos/enviar falla.
-- El orden inverso (código nuevo primero) es seguro.
--
-- Red de builders, entrega 1: retira el formulario anónimo y las categorías.
-- Se aplica después de 20261210120000_red_entrega_1.sql. Idempotente.
--
-- Los proyectos nuevos entran solo por public.create_project (con sesión) y
-- sus temas viven en `projects.topics`. Aquí se borran:
--   * public.submit_project / private.submit_project (formulario sin cuenta)
--   * el trigger que llenaba `topics` desde `categories` y su función
--   * private.categories_to_topics (solo la usaban la carga inicial y el trigger)
--   * la columna `projects.categories` y su constraint
-- Las tablas private.project_submissions y private.project_submission_attempts
-- se quedan (historial de contactos de los envíos anteriores).
--
-- Ojo: 20261210120000 ya no se puede volver a aplicar sobre una base que pasó
-- por esta migración (su carga inicial lee `categories`). Cada migración se
-- aplica una sola vez, en orden.

drop function if exists public.submit_project(text, jsonb, jsonb, text);
drop function if exists private.submit_project(text, jsonb, jsonb, text);

drop trigger if exists projects_topics_from_categories on public.projects;
drop function if exists private.projects_topics_from_categories();

-- Ya nada lee `categories`: ni triggers ni funciones. Se quita antes de borrar
-- la función de mapeo.
alter table public.projects drop constraint if exists projects_categories_valid;
alter table public.projects drop column if exists categories;

drop function if exists private.categories_to_topics(text[]);

-- `topics` es la única fuente. Si se agregó NOT VALID y ya no quedan filas
-- que la violen (p. ej. un publicado que solo tenía `otro`), se valida.
do $$
begin
  if exists (
    select 1 from pg_constraint
    where conname = 'projects_topics_valid' and conrelid = 'public.projects'::regclass and not convalidated
  ) and not exists (
    select 1 from public.projects
    where not private.topics_valid(topics, case when status = 'published' then 1 else 0 end, 3)
  ) then
    alter table public.projects validate constraint projects_topics_valid;
  end if;
end $$;

-- create_project sin `categories`. Mismo cuerpo que en 20261210120000.
create or replace function public.create_project(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_builder();
  v_empty public.projects;
  v public.projects;
  v_base text;
  v_slug text;
  v_n integer := 1;
  v_id uuid;
  v_trusted boolean;
  v_status public.project_status := 'pending';
begin
  if v_b.status <> 'published' then
    perform private.fail('FORBIDDEN');
  end if;
  v := private.merge_project(p, v_empty);
  if p ? 'needs' and jsonb_typeof(p -> 'needs') is distinct from 'array' then
    perform private.fail('VALIDATION');
  end if;

  -- 3 proyectos nuevos por persona por día.
  perform pg_advisory_xact_lock(hashtext('create_project:' || v_b.id::text));
  if (select count(*) from public.projects
      where created_by = v_b.id and submitted_at > now() - interval '24 hours') >= 3 then
    perform private.fail('RATE_LIMIT');
  end if;

  -- Slug único (candado propio de la creación de proyectos). `nuevo` es la ruta
  -- /proyectos/nuevo.
  perform pg_advisory_xact_lock(hashtext('create_project:slug'));
  v_base := coalesce(private.slugify(v.title, 60), 'proyecto');
  v_slug := v_base;
  while v_slug in ('enviar', 'nuevo') or exists (select 1 from public.projects where slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  v_trusted := exists (
    select 1 from public.projects where created_by = v_b.id and status = 'published'
  );

  insert into public.projects (
    slug, title, one_liner, problem, stage, topics, models, stack,
    repo_url, demo_url, video_url, press_url, cover_path, created_by, status
  ) values (
    v_slug, v.title, v.one_liner, v.problem, v.stage, v.topics, v.models, v.stack,
    v.repo_url, v.demo_url, v.video_url, v.press_url, v.cover_path, v_b.id, 'pending'
  )
  returning id into v_id;

  insert into public.project_builders (project_id, builder_id, position, status)
  values (v_id, v_b.id, 0, 'accepted');

  if p ? 'needs' then
    perform private.replace_project_needs(v_id, p -> 'needs');
  end if;

  update public.builders set last_active_at = now() where id = v_b.id;

  -- Se publica después de tener equipo, para que el trigger de publicación
  -- (hitos, published_at) lo vea igual que cuando publica un organizador.
  if v_trusted then
    update public.projects set status = 'published' where id = v_id;
    v_status := 'published';
  end if;

  return jsonb_build_object('slug', v_slug, 'status', v_status);
end;
$$;

revoke all on function public.create_project(jsonb) from public, anon;
grant execute on function public.create_project(jsonb) to authenticated;
