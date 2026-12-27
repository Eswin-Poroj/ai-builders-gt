-- Red de builders, entrega 2: reacciones, conversación, reportes y tope de
-- correos. Idempotente.
--
-- ORDEN: aplicar después de 20261228110000_schema_log.sql (la última línea
-- se anota ahí). Se puede aplicar antes o después del deploy del PR: el
-- código de antes no lee nada de esto, y el nuevo muestra la conversación
-- vacía mientras falte.
--
-- Diseño: docs/superpowers/specs/2026-12-09-red-de-builders-design.md §7.4 y
-- §10; decisiones en docs/adr/0004-interaccion-en-proyectos.md.
--
-- Nada se escribe directo desde el cliente: anon y authenticated solo leen
-- (por RLS) y todo cambio pasa por las funciones de abajo, que validan la
-- sesión, el perfil publicado, el proyecto publicado y los límites por hora.

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table if not exists public.project_reactions (
  project_id uuid not null references public.projects (id) on delete cascade,
  builder_id uuid not null references public.builders (id) on delete cascade,
  kind text not null,
  created_at timestamptz not null default now(),
  primary key (project_id, builder_id, kind),
  constraint project_reactions_kind_valid check (kind in ('probe', 'usaria'))
);

create index if not exists project_reactions_builder_idx on public.project_reactions (builder_id);
create index if not exists project_reactions_recent_idx on public.project_reactions (project_id, created_at);

-- builder_id es null cuando la cuenta se borró: el comentario se queda y se
-- muestra como "Cuenta eliminada" (spec §8).
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  builder_id uuid references public.builders (id) on delete set null,
  body text not null,
  kind text not null default 'comment',
  need_id uuid references public.project_needs (id) on delete set null,
  parent_id uuid references public.comments (id) on delete cascade,
  status text not null default 'visible',
  client_key uuid not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  constraint comments_body_len check (char_length(body) between 1 and 1000),
  constraint comments_kind_valid check (kind in ('comment', 'offer')),
  constraint comments_status_valid check (status in ('visible', 'hidden')),
  constraint comments_need_only_offer check (need_id is null or kind = 'offer'),
  constraint comments_offer_top_level check (kind = 'comment' or parent_id is null),
  constraint comments_client_key_unique unique (builder_id, client_key)
);

create index if not exists comments_project_idx on public.comments (project_id, created_at desc);
create index if not exists comments_builder_idx on public.comments (builder_id, created_at);
create index if not exists comments_parent_idx on public.comments (parent_id);
create index if not exists comments_need_idx on public.comments (need_id);

create table if not exists private.reports (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid references public.comments (id) on delete cascade,
  project_id uuid references public.projects (id) on delete cascade,
  reporter_id uuid not null references public.builders (id) on delete cascade,
  reason text,
  created_at timestamptz not null default now(),
  constraint reports_one_target check ((comment_id is null) <> (project_id is null)),
  constraint reports_reason_len check (reason is null or char_length(reason) <= 300)
);

create unique index if not exists reports_comment_once on private.reports (reporter_id, comment_id) where comment_id is not null;
create unique index if not exists reports_project_once on private.reports (reporter_id, project_id) where project_id is not null;
create index if not exists reports_recent_idx on private.reports (reporter_id, created_at);

-- Un registro por correo de aviso que el sitio manda. Los enlaces de entrada
-- (SMTP de Supabase) no pasan por aquí: por eso el tope es 80 y no 100.
create table if not exists private.email_log (
  id bigserial primary key,
  kind text not null,
  ref uuid,
  sent_on date not null default (now() at time zone 'America/Guatemala')::date,
  created_at timestamptz not null default now()
);

create unique index if not exists email_log_ref_once on private.email_log (kind, ref) where ref is not null;
create index if not exists email_log_day_idx on private.email_log (sent_on);

create table if not exists private.comment_digests (
  comment_id uuid primary key references public.comments (id) on delete cascade,
  sent_at timestamptz not null default now()
);

alter table public.project_reactions enable row level security;
alter table public.comments enable row level security;
alter table private.reports enable row level security;
alter table private.reports force row level security;
alter table private.email_log enable row level security;
alter table private.email_log force row level security;
alter table private.comment_digests enable row level security;
alter table private.comment_digests force row level security;

revoke all on table public.project_reactions from public, anon, authenticated;
revoke all on table public.comments from public, anon, authenticated;
revoke all on table private.reports from public, anon, authenticated;
revoke all on table private.email_log from public, anon, authenticated;
revoke all on table private.comment_digests from public, anon, authenticated;
revoke all on sequence private.email_log_id_seq from public, anon, authenticated;

-- Lectura: client_key no se expone.
grant select on table public.project_reactions to anon, authenticated;
grant select (id, project_id, builder_id, body, kind, need_id, parent_id, status, created_at, edited_at)
  on table public.comments to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Lectura pública (RLS)
-- ---------------------------------------------------------------------------

drop policy if exists project_reactions_read on public.project_reactions;
create policy project_reactions_read on public.project_reactions
  for select to anon, authenticated
  using (
    exists (select 1 from public.projects p where p.id = project_id and p.status = 'published')
    and exists (select 1 from public.builders b where b.id = builder_id and b.status = 'published')
  );

-- Visibles, de proyectos publicados, y de autores publicados o de cuentas
-- borradas. Si un organizador oculta un perfil, sus comentarios dejan de verse.
drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments
  for select to anon, authenticated
  using (
    status = 'visible'
    and exists (select 1 from public.projects p where p.id = project_id and p.status = 'published')
    and (
      builder_id is null
      or exists (select 1 from public.builders b where b.id = builder_id and b.status = 'published')
    )
  );

-- Conteos para las tarjetas de /proyectos. security_invoker: respeta las
-- políticas de arriba, así que solo cuenta lo que cualquiera puede ver.
create or replace view public.project_stats
with (security_invoker = true)
as
select
  p.id as project_id,
  (select count(*) from public.project_reactions r where r.project_id = p.id and r.kind = 'probe')::int as probe_count,
  (select count(*) from public.project_reactions r where r.project_id = p.id and r.kind = 'usaria')::int as usaria_count,
  (select count(distinct c.builder_id) from public.comments c where c.project_id = p.id and c.kind = 'offer')::int as offer_people,
  -- Al final: create or replace view solo deja agregar columnas al final.
  p.slug
from public.projects p
where p.status = 'published';

revoke all on table public.project_stats from public, anon, authenticated;
grant select on table public.project_stats to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Helpers privados
-- ---------------------------------------------------------------------------

-- Builder de la sesión con perfil publicado (bloqueado). FORBIDDEN si no.
create or replace function private.my_published_builder()
returns public.builders
language plpgsql
volatile
set search_path = ''
as $$
declare
  v public.builders := private.my_builder();
begin
  if v.status <> 'published' then
    perform private.fail('FORBIDDEN');
  end if;
  return v;
end;
$$;

-- Proyecto publicado por slug. FORBIDDEN si no existe o no está publicado
-- (no se distingue, para no revelar proyectos en revisión u ocultos).
create or replace function private.published_project(p_slug text)
returns public.projects
language plpgsql
stable
set search_path = ''
as $$
declare
  v public.projects;
begin
  select * into v from public.projects p where p.slug = p_slug and p.status = 'published';
  if not found then
    perform private.fail('FORBIDDEN');
  end if;
  return v;
end;
$$;

create or replace function private.is_member_of(p_project_id uuid, p_builder_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.project_builders pb
    where pb.project_id = p_project_id and pb.builder_id = p_builder_id and pb.status = 'accepted'
  );
$$;

-- El comentario con la forma que lee el sitio: la misma que devuelve
-- PostgREST con `builder:builders(handle, display_name, avatar_path)` y
-- `need:project_needs(title)`.
create or replace function private.comment_json(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', c.id,
    'project_id', c.project_id,
    'kind', c.kind,
    'body', c.body,
    'need_id', c.need_id,
    'parent_id', c.parent_id,
    'created_at', c.created_at,
    'edited_at', c.edited_at,
    'builder', case when b.id is null then null else jsonb_build_object(
      'handle', b.handle, 'display_name', b.display_name, 'avatar_path', b.avatar_path) end,
    'need', case when n.id is null then null else jsonb_build_object('title', n.title) end
  )
  from public.comments c
  left join public.builders b on b.id = c.builder_id
  left join public.project_needs n on n.id = c.need_id
  where c.id = p_id;
$$;

create or replace function private.reaction_summary(p_project_id uuid, p_builder_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'probe_count', (select count(*) from public.project_reactions r where r.project_id = p_project_id and r.kind = 'probe'),
    'usaria_count', (select count(*) from public.project_reactions r where r.project_id = p_project_id and r.kind = 'usaria'),
    'mine', coalesce((
      select jsonb_agg(r.kind order by r.kind) from public.project_reactions r
      where r.project_id = p_project_id and r.builder_id = p_builder_id
    ), '[]'::jsonb)
  );
$$;

revoke all on function private.my_published_builder() from public, anon, authenticated;
revoke all on function private.published_project(text) from public, anon, authenticated;
revoke all on function private.is_member_of(uuid, uuid) from public, anon, authenticated;
revoke all on function private.comment_json(uuid) from public, anon, authenticated;
revoke all on function private.reaction_summary(uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funciones para la persona con sesión
-- ---------------------------------------------------------------------------

-- Lo probé / Lo usaría. p_on = true la pone, false la quita. No se reacciona
-- a un proyecto propio.
create or replace function public.react_to_project(p_slug text, p_kind text, p_on boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_published_builder();
  v_p public.projects := private.published_project(p_slug);
begin
  if p_kind is null or p_kind not in ('probe', 'usaria') or p_on is null then
    perform private.fail('VALIDATION');
  end if;
  if private.is_member_of(v_p.id, v_b.id) then
    perform private.fail('FORBIDDEN');
  end if;

  if p_on then
    insert into public.project_reactions (project_id, builder_id, kind)
    values (v_p.id, v_b.id, p_kind)
    on conflict do nothing;
    if found then
      update public.builders set last_active_at = now() where id = v_b.id;
    end if;
  else
    delete from public.project_reactions
    where project_id = v_p.id and builder_id = v_b.id and kind = p_kind;
  end if;

  return private.reaction_summary(v_p.id, v_b.id);
end;
$$;

-- Comentario u oferta ("Te echo la mano").
--   p: { body, kind?: 'comment'|'offer', need_id?, parent_id?, client_key }
-- client_key la genera el navegador por borrador: si llega otra vez (doble
-- clic, reintento), devuelve el mismo comentario sin crear otro.
create or replace function public.add_comment(p_slug text, p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_published_builder();
  v_p public.projects := private.published_project(p_slug);
  v_key uuid;
  v_kind text := coalesce(nullif(p ->> 'kind', ''), 'comment');
  v_body text := nullif(trim(coalesce(p ->> 'body', '')), '');
  v_need uuid;
  v_parent uuid;
  v_existing uuid;
  v_id uuid;
begin
  begin
    v_key := (p ->> 'client_key')::uuid;
    v_need := nullif(p ->> 'need_id', '')::uuid;
    v_parent := nullif(p ->> 'parent_id', '')::uuid;
  exception when invalid_text_representation then
    perform private.fail('VALIDATION');
  end;
  if v_key is null then
    perform private.fail('VALIDATION');
  end if;

  select c.id into v_existing from public.comments c where c.builder_id = v_b.id and c.client_key = v_key;
  if v_existing is not null then
    return private.comment_json(v_existing);
  end if;

  if v_kind not in ('comment', 'offer') or v_body is null or char_length(v_body) > 1000 then
    perform private.fail('VALIDATION');
  end if;

  if v_kind = 'offer' then
    if private.is_member_of(v_p.id, v_b.id) then
      perform private.fail('FORBIDDEN');
    end if;
    if v_parent is not null then
      perform private.fail('VALIDATION');
    end if;
    if v_need is not null and not exists (
      select 1 from public.project_needs n where n.id = v_need and n.project_id = v_p.id and n.status = 'open'
    ) then
      perform private.fail('VALIDATION');
    end if;
  elsif v_need is not null then
    perform private.fail('VALIDATION');
  end if;

  -- Un solo nivel de respuestas, dentro del mismo proyecto y a algo visible.
  if v_parent is not null and not exists (
    select 1 from public.comments c
    where c.id = v_parent and c.project_id = v_p.id and c.parent_id is null and c.status = 'visible'
  ) then
    perform private.fail('VALIDATION');
  end if;

  if (select count(*) from public.comments c
      where c.builder_id = v_b.id and c.created_at > now() - interval '1 hour') >= 20 then
    perform private.fail('RATE_LIMIT');
  end if;
  if v_kind = 'offer' and (select count(*) from public.comments c
      where c.builder_id = v_b.id and c.kind = 'offer' and c.created_at > now() - interval '1 hour') >= 5 then
    perform private.fail('RATE_LIMIT');
  end if;

  insert into public.comments (project_id, builder_id, body, kind, need_id, parent_id, client_key)
  values (v_p.id, v_b.id, v_body, v_kind, v_need, v_parent, v_key)
  on conflict (builder_id, client_key) do nothing
  returning id into v_id;

  if v_id is null then
    -- Dos llamadas a la vez con la misma llave: gana la primera.
    select c.id into v_id from public.comments c where c.builder_id = v_b.id and c.client_key = v_key;
  end if;

  update public.builders set last_active_at = now() where id = v_b.id;
  return private.comment_json(v_id);
end;
$$;

-- Editar el texto de un comentario propio y visible.
create or replace function public.edit_comment(p_id uuid, p_body text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_published_builder();
  v_body text := nullif(trim(coalesce(p_body, '')), '');
begin
  if v_body is null or char_length(v_body) > 1000 then
    perform private.fail('VALIDATION');
  end if;
  update public.comments c
  set body = v_body, edited_at = now()
  where c.id = p_id and c.builder_id = v_b.id and c.status = 'visible'
    and exists (select 1 from public.projects p where p.id = c.project_id and p.status = 'published');
  if not found then
    perform private.fail('FORBIDDEN');
  end if;
  return private.comment_json(p_id);
end;
$$;

-- Ocultar un comentario: lo puede hacer un miembro del proyecto o un
-- organizador. Para volver a mostrarlo, un organizador cambia status en Studio.
create or replace function public.hide_comment(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_builder();
begin
  update public.comments c
  set status = 'hidden'
  where c.id = p_id
    and (private.is_member_of(c.project_id, v_b.id) or private.is_admin());
  if not found then
    perform private.fail('FORBIDDEN');
  end if;
end;
$$;

-- Reportar un comentario o un proyecto. Devuelve el id del reporte nuevo, o
-- null si esta persona ya lo había reportado. Máximo 10 por hora.
--   p: { comment_id? , project_id?, reason? }
create or replace function public.report_content(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.builders := private.my_published_builder();
  v_comment uuid;
  v_project uuid;
  v_reason text;
  v_id uuid;
begin
  begin
    v_comment := nullif(p ->> 'comment_id', '')::uuid;
    v_project := nullif(p ->> 'project_id', '')::uuid;
  exception when invalid_text_representation then
    perform private.fail('VALIDATION');
  end;
  if (v_comment is null) = (v_project is null) then
    perform private.fail('VALIDATION');
  end if;
  v_reason := private.clean_long(p ->> 'reason', 300);

  if v_comment is not null and not exists (
    select 1 from public.comments c
    join public.projects pr on pr.id = c.project_id
    where c.id = v_comment and c.status = 'visible' and pr.status = 'published'
  ) then
    perform private.fail('VALIDATION');
  end if;
  if v_project is not null and not exists (
    select 1 from public.projects pr where pr.id = v_project and pr.status = 'published'
  ) then
    perform private.fail('VALIDATION');
  end if;

  if (select count(*) from private.reports r
      where r.reporter_id = v_b.id and r.created_at > now() - interval '1 hour') >= 10 then
    perform private.fail('RATE_LIMIT');
  end if;

  insert into private.reports (comment_id, project_id, reporter_id, reason)
  values (v_comment, v_project, v_b.id, v_reason)
  on conflict do nothing
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Funciones solo para el servidor (service_role)
-- ---------------------------------------------------------------------------

-- ¿Puede salir este correo hoy? true = sí, y queda anotado. Tope diario (hora
-- de Guatemala): 80 avisos en total; el resumen de comentarios, hasta 60.
-- Con p_ref, el mismo aviso no sale dos veces.
create or replace function public.claim_email(p_kind text, p_ref uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'America/Guatemala')::date;
  v_count integer;
begin
  if p_kind is null or p_kind = '' then
    perform private.fail('VALIDATION');
  end if;
  -- Una sola cuenta a la vez, para que dos avisos simultáneos no pasen el tope.
  perform pg_advisory_xact_lock(hashtext('private.email_log'));

  if p_ref is not null and exists (select 1 from private.email_log l where l.kind = p_kind and l.ref = p_ref) then
    return false;
  end if;

  select count(*) into v_count from private.email_log l where l.sent_on = v_today;
  if v_count >= 80 or (p_kind = 'digest' and v_count >= 60) then
    return false;
  end if;

  insert into private.email_log (kind, ref, sent_on) values (p_kind, p_ref, v_today);
  return true;
end;
$$;

-- Todo lo que necesita el correo "te echan la mano":
--   { project: {slug, title}, offerer: {name, handle}, body, need_title,
--     shared: {email?, whatsapp?, linkedin?}, recipients: [correo, …] }
-- recipients: miembros aceptados con notify_offers, sin quien ofrece.
-- shared: solo lo que quien ofrece marcó para compartir.
create or replace function public.offer_notification(p_comment uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'project', jsonb_build_object('slug', p.slug, 'title', p.title),
    'offerer', jsonb_build_object('name', b.display_name, 'handle', b.handle),
    'body', c.body,
    'need_title', n.title,
    'shared', jsonb_strip_nulls(jsonb_build_object(
      'email', case when oc.share_email then coalesce(oc.email, ou.email) end,
      'whatsapp', case when oc.share_whatsapp then oc.whatsapp end,
      'linkedin', case when oc.share_linkedin then oc.linkedin_url end
    )),
    'recipients', coalesce((
      select jsonb_agg(distinct coalesce(mc.email, mu.email))
      from public.project_builders pb
      join public.builders mb on mb.id = pb.builder_id
      left join private.builder_contacts mc on mc.builder_id = mb.id
      left join auth.users mu on mu.id = mb.auth_user_id
      where pb.project_id = c.project_id
        and pb.status = 'accepted'
        and mb.id <> c.builder_id
        and coalesce(mc.notify_offers, true)
        and coalesce(mc.email, mu.email) is not null
    ), '[]'::jsonb)
  )
  from public.comments c
  join public.projects p on p.id = c.project_id
  join public.builders b on b.id = c.builder_id
  left join public.project_needs n on n.id = c.need_id
  left join private.builder_contacts oc on oc.builder_id = b.id
  left join auth.users ou on ou.id = b.auth_user_id
  where c.id = p_comment and c.kind = 'offer' and c.status = 'visible' and p.status = 'published';
$$;

-- El resumen diario: por cada persona con notify_comments, los comentarios
-- visibles de otras personas en sus proyectos publicados, de los últimos 7
-- días, que todavía no se resumieron. Las ofertas no van: ya salieron al
-- momento.
--   { recipients: [{ email, name, projects: [{ slug, title, comments: [{ id, author, body, created_at }] }] }],
--     comment_ids: [uuid, …] }
create or replace function public.comment_digest()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with pending as (
    select c.id, c.project_id, c.builder_id, c.body, c.created_at
    from public.comments c
    join public.projects p on p.id = c.project_id and p.status = 'published'
    where c.kind = 'comment'
      and c.status = 'visible'
      and c.created_at > now() - interval '7 days'
      and not exists (select 1 from private.comment_digests d where d.comment_id = c.id)
  ),
  pairs as (
    select mb.id as recipient_id, coalesce(mc.email, mu.email) as email, mb.display_name as recipient_name,
           pe.project_id, pe.id as comment_id, pe.body, pe.created_at,
           coalesce(ab.display_name, 'Cuenta eliminada') as author
    from pending pe
    join public.project_builders pb on pb.project_id = pe.project_id and pb.status = 'accepted'
    join public.builders mb on mb.id = pb.builder_id
    left join private.builder_contacts mc on mc.builder_id = mb.id
    left join auth.users mu on mu.id = mb.auth_user_id
    left join public.builders ab on ab.id = pe.builder_id
    where pe.builder_id is distinct from mb.id
      and coalesce(mc.notify_comments, true)
      and coalesce(mc.email, mu.email) is not null
  ),
  per_project as (
    select recipient_id, email, recipient_name, project_id,
           jsonb_agg(jsonb_build_object('id', comment_id, 'author', author, 'body', body, 'created_at', created_at) order by created_at) as comments
    from pairs
    group by recipient_id, email, recipient_name, project_id
  ),
  per_recipient as (
    select pp.email, pp.recipient_name,
           jsonb_agg(jsonb_build_object('slug', p.slug, 'title', p.title, 'comments', pp.comments) order by p.title) as projects
    from per_project pp
    join public.projects p on p.id = pp.project_id
    group by pp.recipient_id, pp.email, pp.recipient_name
  )
  select jsonb_build_object(
    'recipients', coalesce((
      select jsonb_agg(jsonb_build_object('email', email, 'name', recipient_name, 'projects', projects)) from per_recipient
    ), '[]'::jsonb),
    'comment_ids', coalesce((select jsonb_agg(distinct comment_id) from pairs), '[]'::jsonb)
  );
$$;

create or replace function public.mark_comments_digested(p_ids uuid[])
returns void
language sql
security definer
set search_path = ''
as $$
  insert into private.comment_digests (comment_id)
  select unnest(p_ids)
  on conflict do nothing;
$$;

-- ---------------------------------------------------------------------------
-- Permisos de las funciones
-- ---------------------------------------------------------------------------

revoke all on function public.react_to_project(text, text, boolean) from public, anon;
revoke all on function public.add_comment(text, jsonb) from public, anon;
revoke all on function public.edit_comment(uuid, text) from public, anon;
revoke all on function public.hide_comment(uuid) from public, anon;
revoke all on function public.report_content(jsonb) from public, anon;
grant execute on function public.react_to_project(text, text, boolean) to authenticated;
grant execute on function public.add_comment(text, jsonb) to authenticated;
grant execute on function public.edit_comment(uuid, text) to authenticated;
grant execute on function public.hide_comment(uuid) to authenticated;
grant execute on function public.report_content(jsonb) to authenticated;

revoke all on function public.claim_email(text, uuid) from public, anon, authenticated;
revoke all on function public.offer_notification(uuid) from public, anon, authenticated;
revoke all on function public.comment_digest() from public, anon, authenticated;
revoke all on function public.mark_comments_digested(uuid[]) from public, anon, authenticated;
grant execute on function public.claim_email(text, uuid) to service_role;
grant execute on function public.offer_notification(uuid) to service_role;
grant execute on function public.comment_digest() to service_role;
grant execute on function public.mark_comments_digested(uuid[]) to service_role;

insert into private.schema_log (name) values ('20261228120000_red_entrega_2.sql') on conflict do nothing;
