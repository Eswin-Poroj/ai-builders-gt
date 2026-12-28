-- Temporada en /admin/charlas: fecha y perfil del speaker desde su propuesta.
-- Spec: docs/superpowers/specs/2026-12-28-admin-temporada-design.md
-- ADR:  docs/adr/0006-perfil-de-speaker-desde-la-propuesta.md
--
-- Idempotente: se puede correr dos veces. Cada cambio queda en
-- private.admin_actions en la misma transacción que la decisión.

-- ---------------------------------------------------------------- tabla

alter table private.talk_proposals
  add column if not exists scheduled_on date,
  add column if not exists builder_id uuid references public.builders (id) on delete set null;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'talk_proposals_scheduled_tuesday' and conrelid = 'private.talk_proposals'::regclass
  ) then
    alter table private.talk_proposals
      add constraint talk_proposals_scheduled_tuesday
      check (scheduled_on is null or extract(isodow from scheduled_on) = 2);
  end if;
end $$;

-- Un martes, una charla. Deshacer la aceptación quita la fecha, así que basta
-- con que la fecha sea única cuando existe.
create unique index if not exists talk_proposals_scheduled_on_key
  on private.talk_proposals (scheduled_on) where scheduled_on is not null;
create index if not exists talk_proposals_builder_idx
  on private.talk_proposals (builder_id) where builder_id is not null;

-- ---------------------------------------------------------------- ayudas

-- Hoy en Guatemala: los martes se cuentan en hora local.
create or replace function private.gt_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Guatemala')::date;
$$;
revoke all on function private.gt_today() from public, anon, authenticated;
grant execute on function private.gt_today() to anon, authenticated, service_role;

-- El contacto de la propuesta como correo, o null si no parece uno.
create or replace function private.contact_email(p_contact text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when lower(btrim(coalesce(p_contact, ''))) ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
      then lower(btrim(p_contact))
  end;
$$;
revoke all on function private.contact_email(text) from public, anon, authenticated;
grant execute on function private.contact_email(text) to authenticated, service_role;

-- ---------------------------------------------------------------- lectura

-- Igual que en 20261229120000_admin.sql, más scheduled_on y builder_handle.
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
        'status', t.status,
        'scheduled_on', t.scheduled_on,
        'builder_handle', b.handle
      )
      order by case when p_status = 'nueva' then t.created_at end asc,
               case when p_status <> 'nueva' then t.created_at end desc
    )
    from private.talk_proposals t
    left join public.builders b on b.id = t.builder_id
    where t.status = p_status::private.talk_proposal_status
  ), '[]'::jsonb);
end;
$$;

-- Los martes que ya tienen charla, para que /charlas/proponer no los ofrezca.
-- Solo fechas: ni títulos ni nombres.
create or replace function public.scheduled_talk_dates()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(t.scheduled_on order by t.scheduled_on), '[]'::jsonb)
  from private.talk_proposals t
  where t.status = 'aceptada'
    and t.scheduled_on is not null
    and t.scheduled_on >= private.gt_today();
$$;

-- ---------------------------------------------------------------- decisiones

-- Igual que en 20261229120000_admin.sql; deshacer ahora también quita la fecha.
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
  set status = v_next,
      notes = coalesce(v_note, t.notes),
      scheduled_on = case when v_next = 'aceptada' then t.scheduled_on end
  where t.id = v_talk.id;

  v_action_id := private.log_admin_action('talk.' || p_decision, 'talk', v_talk.id, v_note);
  return jsonb_build_object('action_id', v_action_id, 'status', v_next);
end;
$$;

-- Le pone (o quita, con null) el martes a una charla aceptada.
create or replace function public.admin_schedule_talk(p_id uuid, p_date date)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_talk private.talk_proposals%rowtype;
  v_today date := private.gt_today();
  v_action_id uuid;
begin
  perform private.require_admin();
  if p_date is not null and (
    extract(isodow from p_date) <> 2 or p_date < v_today or p_date > v_today + 365
  ) then
    perform private.fail('VALIDATION');
  end if;

  select * into v_talk from private.talk_proposals t where t.id = p_id for update;
  if not found then
    perform private.fail('VALIDATION');
  end if;
  if v_talk.status <> 'aceptada' then
    perform private.fail('CONFLICT');
  end if;
  if p_date is not null and exists (
    select 1 from private.talk_proposals t where t.scheduled_on = p_date and t.id <> v_talk.id
  ) then
    perform private.fail('CONFLICT');
  end if;

  update private.talk_proposals t set scheduled_on = p_date where t.id = v_talk.id;

  v_action_id := private.log_admin_action(
    case when p_date is null then 'talk.unschedule' else 'talk.schedule' end,
    'talk', v_talk.id, p_date::text
  );
  return jsonb_build_object('action_id', v_action_id, 'scheduled_on', p_date);
end;
$$;

-- Crea el perfil del speaker desde su propuesta aceptada ('create'), o liga
-- la propuesta a un perfil que ya existe ('link'). La app copia la foto antes
-- y pasa su ruta en builder-avatars (ADR-0006). p_speaker_key es su nombre
-- como sale en Luma (sin tildes, con guiones): liga el perfil a sus charlas.
-- Puede ser null si el nombre no da para uno.
create or replace function public.admin_speaker_profile(p_id uuid, p_handle text, p_mode text, p_avatar_path text, p_speaker_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_talk private.talk_proposals%rowtype;
  v_builder public.builders%rowtype;
  v_email text;
  v_created boolean := false;
  v_claimed boolean := false;
  v_action_id uuid;
begin
  perform private.require_admin();
  if p_mode is null or p_mode not in ('create', 'link') then
    perform private.fail('VALIDATION');
  end if;
  if p_handle is null or p_handle !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' then
    perform private.fail('VALIDATION');
  end if;
  if p_speaker_key is not null and p_speaker_key !~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$' then
    perform private.fail('VALIDATION');
  end if;
  if p_avatar_path is not null and p_avatar_path !~ '^speakers/[a-z0-9][a-z0-9-]{1,38}[a-z0-9]\.(jpg|png|webp)$' then
    perform private.fail('VALIDATION');
  end if;

  select * into v_talk from private.talk_proposals t where t.id = p_id for update;
  if not found then
    perform private.fail('VALIDATION');
  end if;
  if v_talk.status <> 'aceptada' or v_talk.builder_id is not null then
    perform private.fail('CONFLICT');
  end if;

  if p_mode = 'create' then
    -- El usuario está tomado, o esa persona ya tiene perfil ligado a Luma: ligalo.
    if exists (select 1 from public.builders b where b.handle = p_handle or b.speaker_key = p_speaker_key) then
      perform private.fail('CONFLICT');
    end if;
    insert into public.builders (handle, display_name, headline, bio, avatar_path, status, speaker_key)
    values (
      p_handle,
      left(btrim(v_talk.speaker_name), 80),
      coalesce(nullif(left(btrim(coalesce(v_talk.speaker_role, '')), 80), ''), 'Speaker de Builders en Vivo'),
      v_talk.bio,
      p_avatar_path,
      'published',
      p_speaker_key
    )
    returning * into v_builder;
    v_created := true;

    v_email := private.contact_email(v_talk.contact);
    if v_email is not null then
      insert into private.builder_claims (builder_id, email) values (v_builder.id, v_email)
      on conflict do nothing;
      v_claimed := true;
    end if;
  else
    select * into v_builder from public.builders b where b.handle = p_handle for update;
    if not found then
      perform private.fail('VALIDATION');
    end if;
    if p_speaker_key is not null and v_builder.speaker_key is null
       and not exists (select 1 from public.builders b where b.speaker_key = p_speaker_key) then
      update public.builders b set speaker_key = p_speaker_key where b.id = v_builder.id;
    end if;
  end if;

  update private.talk_proposals t set builder_id = v_builder.id where t.id = v_talk.id;

  v_action_id := private.log_admin_action('talk.profile', 'talk', v_talk.id, p_mode || ' @' || p_handle);
  return jsonb_build_object(
    'action_id', v_action_id,
    'handle', v_builder.handle,
    'created', v_created,
    'claimed', v_claimed
  );
end;
$$;

-- ---------------------------------------------------------------- cola de proyectos

-- Igual que en 20261229120000_admin.sql, más creator_name: "Primer proyecto
-- de X" nombra a quien lo creó, no al primero del equipo.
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
          'creator_name', (select c.display_name from public.builders c where c.id = p.created_by),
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

-- ---------------------------------------------------------------- permisos

revoke all on function public.admin_projects_queue() from public, anon, authenticated;
revoke all on function public.admin_talk_proposals(text) from public, anon, authenticated;
revoke all on function public.admin_decide_talk(uuid, text, text) from public, anon, authenticated;
revoke all on function public.admin_schedule_talk(uuid, date) from public, anon, authenticated;
revoke all on function public.admin_speaker_profile(uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function public.scheduled_talk_dates() from public, anon, authenticated;

grant execute on function public.admin_projects_queue() to authenticated;
grant execute on function public.admin_talk_proposals(text) to authenticated;
grant execute on function public.admin_decide_talk(uuid, text, text) to authenticated;
grant execute on function public.admin_schedule_talk(uuid, date) to authenticated;
grant execute on function public.admin_speaker_profile(uuid, text, text, text, text) to authenticated;
grant execute on function public.scheduled_talk_dates() to anon, authenticated;

insert into private.schema_log (name) values ('20261230120000_admin_temporada.sql') on conflict do nothing;
