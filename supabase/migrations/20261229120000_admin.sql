-- Panel /admin (docs/superpowers/specs/2026-12-27-panel-admin-design.md).
--
-- Cada RPC admin_* vuelve a revisar private.is_admin() y anota la decisión en
-- private.admin_actions en la misma transacción: una decisión sin registro no
-- puede existir. Las transiciones que no valen responden CONFLICT.
--
-- Nombres de acción (src/lib/admin/domain/constants.ts los repite y una prueba
-- los compara): project.publish, project.reject, project.undo.
--
-- Idempotente: se puede correr dos veces.

-- ---------------------------------------------------------------- tablas

create table if not exists private.admin_actions (
  id uuid primary key default gen_random_uuid(),
  -- Sin "not null": si se borra la cuenta de un admin, el registro sobrevive.
  admin_user_id uuid references auth.users (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id uuid not null,
  note text,
  created_at timestamptz not null default now(),
  constraint admin_actions_note_len check (note is null or char_length(note) <= 500)
);

create index if not exists admin_actions_recent_idx on private.admin_actions (created_at desc);
create index if not exists admin_actions_target_idx on private.admin_actions (target_type, target_id);

-- El último motivo de rechazo de cada proyecto. El review_note de
-- private.project_submissions es del flujo anónimo retirado: los proyectos de
-- la red no tienen esa fila.
create table if not exists private.project_reviews (
  project_id uuid primary key references public.projects (id) on delete cascade,
  note text not null,
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz not null default now(),
  constraint project_reviews_note_len check (char_length(note) between 10 and 500)
);

alter table public.projects add column if not exists reviewed_at timestamptz;

alter table private.reports add column if not exists resolved_at timestamptz;
alter table private.reports add column if not exists resolution text;
alter table private.reports add column if not exists resolved_by uuid references auth.users (id) on delete set null;
do $$
begin
  alter table private.reports
    add constraint reports_resolution_valid check (resolution is null or resolution in ('hidden', 'dismissed'));
exception when duplicate_object then null;
end $$;
create index if not exists reports_open_idx on private.reports (created_at) where resolved_at is null;

alter table private.admin_actions enable row level security;
alter table private.admin_actions force row level security;
alter table private.project_reviews enable row level security;
alter table private.project_reviews force row level security;
revoke all on table private.admin_actions from public, anon, authenticated;
revoke all on table private.project_reviews from public, anon, authenticated;

-- ---------------------------------------------------------------- helpers

create or replace function private.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    perform private.fail('FORBIDDEN');
  end if;
end;
$$;
revoke all on function private.require_admin() from public, anon, authenticated;
grant execute on function private.require_admin() to authenticated, service_role;

create or replace function private.log_admin_action(p_action text, p_target_type text, p_target_id uuid, p_note text)
returns uuid
language sql
security definer
set search_path = ''
as $$
  insert into private.admin_actions (admin_user_id, action, target_type, target_id, note)
  values ((select auth.uid()), p_action, p_target_type, p_target_id, p_note)
  returning id;
$$;
revoke all on function private.log_admin_action(text, text, uuid, text) from public, anon, authenticated;
grant execute on function private.log_admin_action(text, text, uuid, text) to authenticated, service_role;

-- ---------------------------------------------------------------- lectura

-- ¿La persona con sesión es admin? Para que la app decida si muestra el panel.
create or replace function public.am_i_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_admin();
$$;

-- Los conteos de inicio. emails_today cuenta private.email_log de hoy en
-- Guatemala, contra el tope de 80 de claim_email.
create or replace function public.admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'projects_pending', (select count(*) from public.projects p where p.status = 'pending'),
    'talks_new', (select count(*) from private.talk_proposals t where t.status = 'nueva'),
    'reports_open', (select count(*) from private.reports r where r.resolved_at is null),
    'emails_today', (
      select count(*) from private.email_log l
      where l.sent_on = (now() at time zone 'America/Guatemala')::date
    ),
    'email_cap', 80,
    'last_decision_at', (select max(a.created_at) from private.admin_actions a)
  );
end;
$$;

-- Los proyectos en revisión, del más viejo al más nuevo, con todo lo que hace
-- falta para decidir sin abrir otra página. first_project: quien lo creó no
-- tiene ningún otro proyecto publicado.
create or replace function public.admin_projects_queue()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(item order by submitted_at)
    from (
      select
        p.submitted_at,
        jsonb_build_object(
          'id', p.id,
          'slug', p.slug,
          'title', p.title,
          'one_liner', p.one_liner,
          'problem', p.problem,
          'stage', p.stage,
          'repo_url', p.repo_url,
          'demo_url', p.demo_url,
          'video_url', p.video_url,
          'press_url', p.press_url,
          'submitted_at', p.submitted_at,
          'needs', coalesce((
            select jsonb_agg(jsonb_build_object('title', n.title) order by n.position)
            from public.project_needs n
            where n.project_id = p.id and n.status = 'open'
          ), '[]'::jsonb),
          'team', coalesce((
            select jsonb_agg(jsonb_build_object('name', b.display_name, 'handle', b.handle) order by pb.position)
            from public.project_builders pb
            join public.builders b on b.id = pb.builder_id
            where pb.project_id = p.id and pb.status = 'accepted'
          ), '[]'::jsonb),
          'first_project', not exists (
            select 1 from public.projects o
            where o.created_by = p.created_by and o.id <> p.id and o.status = 'published'
          )
        ) as item
      from public.projects p
      where p.status = 'pending'
    ) q
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------- decisión

-- Publica, rechaza o deshace la última decisión sobre un proyecto.
--   publish: pending → published
--   reject:  pending → rejected (motivo de 10 a 500 caracteres)
--   undo:    published | rejected → pending
create or replace function public.admin_review_project(p_slug text, p_decision text, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_next public.project_status;
  v_action text;
  v_action_id uuid;
begin
  perform private.require_admin();

  if p_decision is null or p_decision not in ('publish', 'reject', 'undo') then
    perform private.fail('VALIDATION');
  end if;
  if p_decision = 'reject' and (v_note is null or char_length(v_note) not between 10 and 500) then
    perform private.fail('VALIDATION');
  end if;
  if p_decision <> 'reject' then
    v_note := null;
  end if;

  select * into v_project from public.projects p where p.slug = p_slug for update;
  if not found then
    perform private.fail('VALIDATION');
  end if;

  v_next := case
    when p_decision = 'publish' and v_project.status = 'pending' then 'published'
    when p_decision = 'reject' and v_project.status = 'pending' then 'rejected'
    when p_decision = 'undo' and v_project.status in ('published', 'rejected') then 'pending'
  end::public.project_status;
  if v_next is null then
    perform private.fail('CONFLICT');
  end if;

  update public.projects p
  set status = v_next,
      reviewed_at = now(),
      published_at = case when v_next = 'pending' then null else p.published_at end
  where p.id = v_project.id;

  if p_decision = 'reject' then
    insert into private.project_reviews (project_id, note, decided_by, decided_at)
    values (v_project.id, v_note, (select auth.uid()), now())
    on conflict (project_id) do update
      set note = excluded.note, decided_by = excluded.decided_by, decided_at = excluded.decided_at;
  end if;

  v_action := 'project.' || p_decision;
  v_action_id := private.log_admin_action(v_action, 'project', v_project.id, v_note);

  return jsonb_build_object('action_id', v_action_id, 'status', v_next);
end;
$$;

-- ---------------------------------------------------------------- correo

-- Lo que necesita el correo "Tu proyecto necesita cambios":
--   { project: {slug, title}, note, recipients: [{email, name}] }
-- recipients: miembros aceptados con cuenta y perfil no oculto. null si la
-- acción no existe o no es un rechazo.
create or replace function public.rejection_notification(p_action uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'project', jsonb_build_object('slug', p.slug, 'title', p.title),
    'note', a.note,
    'recipients', coalesce((
      select jsonb_agg(jsonb_build_object('email', u.email, 'name', b.display_name) order by pb.position)
      from public.project_builders pb
      join public.builders b on b.id = pb.builder_id
      join auth.users u on u.id = b.auth_user_id
      where pb.project_id = p.id
        and pb.status = 'accepted'
        and b.status <> 'hidden'
        and u.email is not null
    ), '[]'::jsonb)
  )
  from private.admin_actions a
  join public.projects p on p.id = a.target_id
  where a.id = p_action and a.action = 'project.reject';
$$;

-- El motivo de cada proyecto rechazado de la persona con sesión (solo si es
-- miembro aceptado): { slug: motivo }.
create or replace function public.my_rejection_notes()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(p.slug, r.note), '{}'::jsonb)
  from public.projects p
  join private.project_reviews r on r.project_id = p.id
  join public.project_builders pb on pb.project_id = p.id
  where p.status = 'rejected'
    and pb.status = 'accepted'
    and pb.builder_id = private.current_builder_id();
$$;

-- ---------------------------------------------------------------- permisos

revoke all on function public.am_i_admin() from public, anon, authenticated;
revoke all on function public.admin_overview() from public, anon, authenticated;
revoke all on function public.admin_projects_queue() from public, anon, authenticated;
revoke all on function public.admin_review_project(text, text, text) from public, anon, authenticated;
revoke all on function public.my_rejection_notes() from public, anon, authenticated;
revoke all on function public.rejection_notification(uuid) from public, anon, authenticated;

grant execute on function public.am_i_admin() to authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_projects_queue() to authenticated;
grant execute on function public.admin_review_project(text, text, text) to authenticated;
grant execute on function public.my_rejection_notes() to authenticated;
grant execute on function public.rejection_notification(uuid) to service_role;

insert into private.schema_log (name) values ('20261229120000_admin.sql') on conflict do nothing;
