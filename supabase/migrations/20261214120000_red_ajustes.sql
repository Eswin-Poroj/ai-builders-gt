-- Red de builders, entrega 1: ajustes de la revisión final. Idempotente.
--
-- Se puede aplicar ANTES o DESPUÉS del deploy del PR C, y con o sin
-- 20261212120000 y 20261213120000 aplicadas: solo reemplaza funciones que ya
-- existen desde 20261203120000 y 20261210120000, con la misma firma. La única
-- respuesta que cambia es la de public.my_invites(), que suma la llave
-- `status` (el código anterior la ignora).
--
--   1. Publicar un proyecto ya no publica a integrantes sin foto ("sin foto no
--      hay perfil público") ni a quienes solo están invitados.
--   2. Un perfil oculto (o sin terminar) ya no edita proyectos, no invita, no
--      responde invitaciones ni cambia su perfil, aunque tenga una sesión
--      abierta.
--   3. my_invites() devuelve el estado del proyecto, para enlazar a la página
--      pública solo cuando ya está publicado.

-- ---------------------------------------------------------------------------
-- 1. Trigger de publicación (el de 20261203120000)
-- ---------------------------------------------------------------------------

-- Al publicar un proyecto se publican sus integrantes aceptados que están
-- `pending` y ya tienen foto (los cargados sin cuenta). Sin foto se quedan
-- `pending`: terminan su perfil en /bienvenida. Un builder `hidden` sigue oculto.
create or replace function private.publish_project_builders()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    update public.builders b
      set status = 'published'
      from public.project_builders pb
      where pb.project_id = new.id
        and pb.builder_id = b.id
        and pb.status = 'accepted'
        and b.status = 'pending'
        and b.avatar_path is not null;
  end if;
  return null;
end;
$$;

revoke all on function private.publish_project_builders() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Solo un perfil publicado escribe
-- ---------------------------------------------------------------------------

-- Proyecto por slug donde la sesión es miembro `accepted` con perfil
-- `published` (bloqueado). FORBIDDEN si no existe, no es miembro o su perfil
-- está oculto o sin terminar (no se distingue, para no revelar proyectos
-- pending). Lo usan update_project, set_project_needs e invite_to_project.
create or replace function private.my_project_id(p_slug text)
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select p.id into v_id
  from public.projects p
  where p.slug = p_slug
    and exists (
      select 1 from public.project_builders pb
      join public.builders b on b.id = pb.builder_id
      where pb.project_id = p.id
        and pb.status = 'accepted'
        and b.auth_user_id = (select auth.uid())
        and b.status = 'published'
    )
  for update of p;
  if v_id is null then
    perform private.fail('FORBIDDEN');
  end if;
  return v_id;
end;
$$;

revoke all on function private.my_project_id(text) from public, anon, authenticated;

-- /perfil: cambia las llaves presentes. Nunca handle, status, pinned_rank,
-- speaker_key ni auth_user_id. Solo un perfil `published` (uno `pending` se
-- termina con complete_onboarding; uno `hidden` no cambia nada).
create or replace function public.update_my_profile(p jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.builders := private.my_builder();
begin
  if v.status <> 'published' then
    perform private.fail('FORBIDDEN');
  end if;
  if jsonb_typeof(p) is distinct from 'object' then
    perform private.fail('VALIDATION');
  end if;

  if p ? 'display_name' then
    v.display_name := private.clean_text(p ->> 'display_name');
    if v.display_name is null or char_length(v.display_name) not between 2 and 80 then
      perform private.fail('VALIDATION');
    end if;
  end if;
  if p ? 'headline' then v.headline := private.clean_short(p ->> 'headline', 80); end if;
  if p ? 'location' then v.location := private.clean_short(p ->> 'location', 60); end if;
  if p ? 'bio' then v.bio := private.clean_long(p ->> 'bio', 280); end if;
  if p ? 'topics' then v.topics := private.clean_topics(p -> 'topics', 0, 3); end if;
  if p ? 'books' then v.books := private.clean_books(p -> 'books'); end if;
  if p ? 'links' then v.links := private.clean_links(p -> 'links'); end if;
  if p ? 'avatar_path' then
    v.avatar_path := private.clean_media_path(p ->> 'avatar_path', v.avatar_path);
    if v.avatar_path is null then
      perform private.fail('VALIDATION');
    end if;
  end if;

  update public.builders set
    display_name = v.display_name,
    headline = v.headline,
    location = v.location,
    bio = v.bio,
    topics = v.topics,
    books = v.books,
    links = v.links,
    avatar_path = v.avatar_path,
    last_active_at = now()
  where id = v.id;
end;
$$;

-- La persona invitada acepta (pasa a `accepted`) o rechaza (se borra la fila).
-- Solo con perfil `published` y en proyectos `pending` o `published`; si no,
-- FORBIDDEN.
create or replace function public.respond_to_invite(p_slug text, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_builder();
  v_project_id uuid;
begin
  if v_b.status <> 'published' then
    perform private.fail('FORBIDDEN');
  end if;
  if p_accept is null then
    perform private.fail('VALIDATION');
  end if;

  select pb.project_id into v_project_id
  from public.project_builders pb
  join public.projects p on p.id = pb.project_id
  where p.slug = p_slug and pb.builder_id = v_b.id and pb.status = 'invited'
    and p.status in ('pending', 'published')
  for update of pb;
  if v_project_id is null then
    perform private.fail('FORBIDDEN');
  end if;

  if p_accept then
    update public.project_builders set status = 'accepted'
      where project_id = v_project_id and builder_id = v_b.id;
    update public.builders set last_active_at = now() where id = v_b.id;
  else
    delete from public.project_builders
      where project_id = v_project_id and builder_id = v_b.id;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. my_invites() con el estado del proyecto
-- ---------------------------------------------------------------------------

-- Invitaciones pendientes de la sesión (la persona invitada no las lee por
-- RLS). `invited_by` es el nombre de quien invitó (o del autor si ya no
-- está). `status` es el del proyecto (`pending` o `published`): /perfil enlaza
-- a la página pública solo si está publicado. Sin proyectos ocultos ni
-- rechazados.
create or replace function public.my_invites()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'slug', p.slug,
        'title', p.title,
        'invited_by', coalesce(inv.display_name, author.display_name),
        'status', p.status
      )
      order by p.submitted_at desc, p.slug
    ),
    '[]'::jsonb
  )
  from public.project_builders pb
  join public.builders me on me.id = pb.builder_id and me.auth_user_id = (select auth.uid())
  join public.projects p on p.id = pb.project_id
  left join public.builders inv on inv.id = pb.invited_by
  left join public.builders author on author.id = p.created_by
  where pb.status = 'invited'
    and p.status in ('pending', 'published');
$$;

-- Permisos (los mismos de 20261210120000; create or replace los conserva, se
-- repiten para que el archivo se explique solo).
revoke all on function public.update_my_profile(jsonb) from public, anon;
revoke all on function public.respond_to_invite(text, boolean) from public, anon;
revoke all on function public.my_invites() from public, anon;
grant execute on function public.update_my_profile(jsonb) to authenticated;
grant execute on function public.respond_to_invite(text, boolean) to authenticated;
grant execute on function public.my_invites() to authenticated;
