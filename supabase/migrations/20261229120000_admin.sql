-- Panel /admin (docs/superpowers/specs/2026-12-27-panel-admin-design.md).
--
-- Cada RPC admin_* vuelve a revisar private.is_admin() y anota la decisión en
-- private.admin_actions en la misma transacción: una decisión sin registro no
-- puede existir. Las transiciones que no valen responden CONFLICT.
--
-- Nombres de acción (src/lib/admin/domain/constants.ts los repite y una prueba
-- los compara): project.publish, project.reject, project.undo, talk.accept,
-- talk.discard, talk.undo, report.hide, report.dismiss, report.undo,
-- moderate.hide, moderate.show.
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
  -- clock_timestamp: dos decisiones en la misma transacción quedan en orden.
  created_at timestamptz not null default clock_timestamp(),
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

-- ================================================================ charlas

-- Las propuestas de un estado. Las nuevas, de la más vieja a la más nueva (es
-- una cola); las demás, al revés.
create or replace function public.admin_talk_proposals(p_status text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_status is null or p_status not in ('nueva', 'aceptada', 'descartada') then
    perform private.fail('VALIDATION');
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'title', t.title,
        'takeaways', to_jsonb(t.takeaways),
        'level', t.level,
        'format', t.format,
        'speaker_name', t.speaker_name,
        'speaker_role', t.speaker_role,
        'bio', t.bio,
        'profile_url', t.profile_url,
        'previous_talk_url', t.previous_talk_url,
        'photo_path', t.photo_path,
        'preferred_dates', to_jsonb(t.preferred_dates),
        'contact', t.contact,
        'notes', t.notes,
        'created_at', t.created_at,
        'status', t.status
      )
      order by case when p_status = 'nueva' then t.created_at end asc,
               case when p_status <> 'nueva' then t.created_at end desc
    )
    from private.talk_proposals t
    where t.status = p_status::private.talk_proposal_status
  ), '[]'::jsonb);
end;
$$;

-- accept: nueva → aceptada · discard: nueva → descartada ·
-- undo: aceptada | descartada → nueva. La nota (opcional, hasta 500) va a notes.
create or replace function public.admin_decide_talk(p_id uuid, p_decision text, p_note text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_talk private.talk_proposals%rowtype;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_next private.talk_proposal_status;
  v_action_id uuid;
begin
  perform private.require_admin();
  if p_decision is null or p_decision not in ('accept', 'discard', 'undo') then
    perform private.fail('VALIDATION');
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    perform private.fail('VALIDATION');
  end if;

  select * into v_talk from private.talk_proposals t where t.id = p_id for update;
  if not found then
    perform private.fail('VALIDATION');
  end if;

  v_next := case
    when p_decision = 'accept' and v_talk.status = 'nueva' then 'aceptada'
    when p_decision = 'discard' and v_talk.status = 'nueva' then 'descartada'
    when p_decision = 'undo' and v_talk.status in ('aceptada', 'descartada') then 'nueva'
  end::private.talk_proposal_status;
  if v_next is null then
    perform private.fail('CONFLICT');
  end if;

  update private.talk_proposals t
  set status = v_next, notes = coalesce(v_note, t.notes)
  where t.id = v_talk.id;

  v_action_id := private.log_admin_action('talk.' || p_decision, 'talk', v_talk.id, v_note);
  return jsonb_build_object('action_id', v_action_id, 'status', v_next);
end;
$$;

-- ================================================================ reportes

-- Reportes abiertos (del más viejo al más nuevo) o resueltos (los últimos 100).
-- comment: null si el reporte es de un proyecto.
create or replace function public.admin_reports(p_open boolean)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_open is null then
    perform private.fail('VALIDATION');
  end if;
  return coalesce((
    select jsonb_agg(item order by sort_key)
    from (
      select
        case when p_open then extract(epoch from r.created_at) else -extract(epoch from r.resolved_at) end as sort_key,
        jsonb_build_object(
          'id', r.id,
          'reason', r.reason,
          'created_at', r.created_at,
          'resolved_at', r.resolved_at,
          'resolution', r.resolution,
          'reporter_name', rb.display_name,
          'comment', case when c.id is null then null else jsonb_build_object(
            'id', c.id,
            'body', c.body,
            'status', c.status,
            'author_name', coalesce(ab.display_name, 'Cuenta eliminada'),
            'author_first_comment', not exists (
              select 1 from public.comments o
              where o.builder_id = c.builder_id and o.created_at < c.created_at
            )
          ) end,
          'project', jsonb_build_object('slug', p.slug, 'title', p.title, 'status', p.status),
          'same_target_count', (
            select count(*) from private.reports s
            where s.comment_id is not distinct from r.comment_id
              and s.project_id is not distinct from r.project_id
          )
        ) as item
      from private.reports r
      left join public.comments c on c.id = r.comment_id
      left join public.builders ab on ab.id = c.builder_id
      join public.projects p on p.id = coalesce(c.project_id, r.project_id)
      left join public.builders rb on rb.id = r.reporter_id
      where (r.resolved_at is null) = p_open
      order by case when p_open then r.created_at end asc, r.resolved_at desc
      limit case when p_open then null else 100 end
    ) q
  ), '[]'::jsonb);
end;
$$;

-- hide: oculta lo reportado (el comentario o el proyecto) · dismiss: lo deja
-- como está · undo: reabre el reporte y, si se había ocultado, lo vuelve a mostrar.
create or replace function public.admin_resolve_report(p_id uuid, p_resolution text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_report private.reports%rowtype;
  v_resolution text;
  v_action_id uuid;
begin
  perform private.require_admin();
  if p_resolution is null or p_resolution not in ('hide', 'dismiss', 'undo') then
    perform private.fail('VALIDATION');
  end if;

  select * into v_report from private.reports r where r.id = p_id for update;
  if not found then
    perform private.fail('VALIDATION');
  end if;

  if p_resolution = 'undo' then
    if v_report.resolved_at is null then
      perform private.fail('CONFLICT');
    end if;
    if v_report.resolution = 'hidden' then
      update public.comments c set status = 'visible' where c.id = v_report.comment_id and c.status = 'hidden';
      update public.projects p set status = 'published' where p.id = v_report.project_id and p.status = 'hidden';
    end if;
    update private.reports r set resolved_at = null, resolution = null, resolved_by = null where r.id = v_report.id;
    v_resolution := null;
  else
    if v_report.resolved_at is not null then
      perform private.fail('CONFLICT');
    end if;
    v_resolution := case p_resolution when 'hide' then 'hidden' else 'dismissed' end;
    if p_resolution = 'hide' then
      update public.comments c set status = 'hidden' where c.id = v_report.comment_id and c.status = 'visible';
      update public.projects p set status = 'hidden' where p.id = v_report.project_id and p.status = 'published';
    end if;
    update private.reports r
    set resolved_at = now(), resolution = v_resolution, resolved_by = (select auth.uid())
    where r.id = v_report.id;
  end if;

  v_action_id := private.log_admin_action('report.' || p_resolution, 'report', v_report.id, null);
  return jsonb_build_object('action_id', v_action_id, 'resolution', v_resolution);
end;
$$;

-- ================================================================ moderar

-- Busca perfiles, proyectos y comentarios (hasta 10 de cada uno). Pide al
-- menos 2 caracteres; % y _ se buscan como texto.
create or replace function public.admin_search(p_query text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := btrim(coalesce(p_query, ''));
  v_pattern text;
begin
  perform private.require_admin();
  if char_length(v_query) < 2 or char_length(v_query) > 80 then
    perform private.fail('VALIDATION');
  end if;
  v_pattern := '%' || replace(replace(replace(v_query, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  return jsonb_build_object(
    'builders', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'handle', b.handle, 'name', b.display_name, 'status', b.status) order by b.display_name)
      from (
        select * from public.builders b
        where b.display_name ilike v_pattern escape '\' or b.handle ilike v_pattern escape '\'
        order by b.display_name limit 10
      ) b
    ), '[]'::jsonb),
    'projects', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'slug', p.slug, 'title', p.title, 'status', p.status) order by p.title)
      from (
        select * from public.projects p
        where p.title ilike v_pattern escape '\' or p.slug ilike v_pattern escape '\'
        order by p.title limit 10
      ) p
    ), '[]'::jsonb),
    'comments', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'project_slug', c.slug, 'status', c.status) order by c.created_at desc)
      from (
        select c.*, p.slug from public.comments c
        join public.projects p on p.id = c.project_id
        where c.body ilike v_pattern escape '\'
        order by c.created_at desc limit 10
      ) c
    ), '[]'::jsonb)
  );
end;
$$;

-- Oculta o vuelve a mostrar. Perfil y proyecto: published ↔ hidden.
-- Comentario: visible ↔ hidden. Cualquier otro estado responde CONFLICT.
create or replace function public.admin_moderate(p_type text, p_id uuid, p_visible boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from text;
  v_to text;
  v_action_id uuid;
begin
  perform private.require_admin();
  if p_type is null or p_type not in ('builder', 'project', 'comment') or p_visible is null then
    perform private.fail('VALIDATION');
  end if;

  if p_type = 'builder' then
    select b.status::text into v_from from public.builders b where b.id = p_id for update;
  elsif p_type = 'project' then
    select p.status::text into v_from from public.projects p where p.id = p_id for update;
  else
    select c.status into v_from from public.comments c where c.id = p_id for update;
  end if;
  if v_from is null then
    perform private.fail('VALIDATION');
  end if;

  v_to := case
    when p_type = 'comment' and not p_visible and v_from = 'visible' then 'hidden'
    when p_type = 'comment' and p_visible and v_from = 'hidden' then 'visible'
    when p_type <> 'comment' and not p_visible and v_from = 'published' then 'hidden'
    when p_type <> 'comment' and p_visible and v_from = 'hidden' then 'published'
  end;
  if v_to is null then
    perform private.fail('CONFLICT');
  end if;

  if p_type = 'builder' then
    update public.builders b set status = v_to::public.builder_status where b.id = p_id;
  elsif p_type = 'project' then
    update public.projects p set status = v_to::public.project_status where p.id = p_id;
  else
    update public.comments c set status = v_to where c.id = p_id;
  end if;

  v_action_id := private.log_admin_action(
    case when p_visible then 'moderate.show' else 'moderate.hide' end, p_type, p_id, null);
  return jsonb_build_object('action_id', v_action_id, 'status', v_to);
end;
$$;

-- ================================================================ historial

-- Las últimas decisiones (de 1 a 100), de la más nueva a la más vieja.
create or replace function public.admin_history(p_limit integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_limit is null or p_limit not between 1 and 100 then
    perform private.fail('VALIDATION');
  end if;
  return coalesce((
    select jsonb_agg(item order by created_at desc)
    from (
      select
        a.created_at,
        jsonb_build_object(
          'id', a.id,
          'action', a.action,
          'target_type', a.target_type,
          'target_id', a.target_id,
          'note', a.note,
          'created_at', a.created_at,
          'admin_name', coalesce(ab.display_name, u.email, 'Admin'),
          'target_label', coalesce(
            case a.target_type
              when 'project' then (select p.title from public.projects p where p.id = a.target_id)
              when 'talk' then (select t.title from private.talk_proposals t where t.id = a.target_id)
              when 'builder' then (select b.display_name from public.builders b where b.id = a.target_id)
              when 'comment' then (select left(c.body, 80) from public.comments c where c.id = a.target_id)
              when 'report' then (
                select p.title from private.reports r
                left join public.comments c on c.id = r.comment_id
                join public.projects p on p.id = coalesce(c.project_id, r.project_id)
                where r.id = a.target_id
              )
            end,
            'Ya no existe'
          )
        ) as item
      from private.admin_actions a
      left join auth.users u on u.id = a.admin_user_id
      left join public.builders ab on ab.auth_user_id = a.admin_user_id
      order by a.created_at desc, a.id
      limit p_limit
    ) q
  ), '[]'::jsonb);
end;
$$;

-- ---------------------------------------------------------------- permisos

revoke all on function public.am_i_admin() from public, anon, authenticated;
revoke all on function public.admin_overview() from public, anon, authenticated;
revoke all on function public.admin_projects_queue() from public, anon, authenticated;
revoke all on function public.admin_review_project(text, text, text) from public, anon, authenticated;
revoke all on function public.my_rejection_notes() from public, anon, authenticated;
revoke all on function public.rejection_notification(uuid) from public, anon, authenticated;
revoke all on function public.admin_talk_proposals(text) from public, anon, authenticated;
revoke all on function public.admin_decide_talk(uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_reports(boolean) from public, anon, authenticated;
revoke all on function public.admin_resolve_report(uuid, text) from public, anon, authenticated;
revoke all on function public.admin_search(text) from public, anon, authenticated;
revoke all on function public.admin_moderate(text, uuid, boolean) from public, anon, authenticated;
revoke all on function public.admin_history(integer) from public, anon, authenticated;

grant execute on function public.am_i_admin() to authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_projects_queue() to authenticated;
grant execute on function public.admin_review_project(text, text, text) to authenticated;
grant execute on function public.my_rejection_notes() to authenticated;
grant execute on function public.rejection_notification(uuid) to service_role;
grant execute on function public.admin_talk_proposals(text) to authenticated;
grant execute on function public.admin_decide_talk(uuid, text, text) to authenticated;
grant execute on function public.admin_reports(boolean) to authenticated;
grant execute on function public.admin_resolve_report(uuid, text) to authenticated;
grant execute on function public.admin_search(text) to authenticated;
grant execute on function public.admin_moderate(text, uuid, boolean) to authenticated;
grant execute on function public.admin_history(integer) to authenticated;

insert into private.schema_log (name) values ('20261229120000_admin.sql') on conflict do nothing;
