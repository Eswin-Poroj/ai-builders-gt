-- Propuestas de charla para Builders en Vivo (/charlas/proponer).
-- Nada de esto es público: las propuestas viven en `private` y solo entran por
-- public.submit_talk_proposal (ejecutable solo por service_role, desde la
-- server action). El comité las revisa en Supabase Studio y cambia `status`.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to postgres, service_role;

do $$
begin
  create type private.talk_proposal_status as enum ('nueva', 'aceptada', 'descartada');
exception when duplicate_object then null;
end $$;

create table if not exists private.talk_proposals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  status private.talk_proposal_status not null default 'nueva',
  title text not null check (char_length(title) between 6 and 90),
  takeaways text[] not null check (cardinality(takeaways) between 1 and 3),
  level text not null check (level in ('empieza', 'construye', 'avanzado')),
  format text not null check (format in ('charla', 'demo', 'conversa')),
  speaker_name text not null check (char_length(speaker_name) between 2 and 80),
  speaker_role text check (speaker_role is null or char_length(speaker_role) <= 120),
  bio text not null check (char_length(bio) between 20 and 280),
  profile_url text check (profile_url is null or profile_url ~ '^https://'),
  previous_talk_url text check (previous_talk_url is null or previous_talk_url ~ '^https://'),
  photo_path text not null check (char_length(photo_path) between 1 and 200),
  preferred_dates date[] not null check (cardinality(preferred_dates) between 1 and 8),
  contact text not null check (char_length(contact) between 5 and 120),
  recording_consent boolean not null check (recording_consent),
  -- Para el comité: notas internas al revisar.
  notes text
);

create index if not exists talk_proposals_status_idx
  on private.talk_proposals (status, created_at desc);

create table if not exists private.talk_proposal_attempts (
  ip_hash text not null,
  attempted_at timestamptz not null default now()
);

create index if not exists talk_proposal_attempts_idx
  on private.talk_proposal_attempts (ip_hash, attempted_at);

alter table private.talk_proposals enable row level security;
alter table private.talk_proposals force row level security;
alter table private.talk_proposal_attempts enable row level security;
alter table private.talk_proposal_attempts force row level security;

revoke all on table private.talk_proposals from public, anon, authenticated;
revoke all on table private.talk_proposal_attempts from public, anon, authenticated;

-- Limpieza de texto: recorta y colapsa espacios; vacío pasa a null.
create or replace function private.tp_clean(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(regexp_replace(trim(coalesce(p_value, '')), '[[:space:]]+', ' ', 'g'), '');
$$;

create or replace function private.submit_talk_proposal(p_ip_hash text, p_payload jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_recent integer;
  v_takeaways text[] := '{}';
  v_dates date[] := '{}';
  v_item text;
  v_url text;
  v_prev text;
begin
  if p_ip_hash is null or char_length(p_ip_hash) < 16 then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;
  if jsonb_typeof(p_payload) is distinct from 'object' then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  if jsonb_typeof(p_payload -> 'takeaways') is distinct from 'array'
     or jsonb_typeof(p_payload -> 'dates') is distinct from 'array' then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  for v_item in select private.tp_clean(value) from jsonb_array_elements_text(p_payload -> 'takeaways') as t(value) loop
    if v_item is not null then
      if char_length(v_item) > 120 then
        raise exception 'VALIDATION' using errcode = '22023';
      end if;
      v_takeaways := v_takeaways || v_item;
    end if;
  end loop;

  begin
    select coalesce(array_agg(distinct value::date order by value::date), '{}')
      into v_dates
      from jsonb_array_elements_text(p_payload -> 'dates') as t(value);
  exception when others then
    raise exception 'VALIDATION' using errcode = '22023';
  end;
  -- Solo martes, y no en el pasado.
  if exists (select 1 from unnest(v_dates) d where extract(isodow from d) <> 2 or d < current_date) then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  v_url := private.tp_clean(p_payload ->> 'profile_url');
  v_prev := private.tp_clean(p_payload ->> 'previous_talk_url');
  if (v_url is not null and (v_url !~ '^https://[^[:space:]]+$' or char_length(v_url) > 300))
     or (v_prev is not null and (v_prev !~ '^https://[^[:space:]]+$' or char_length(v_prev) > 300)) then
    raise exception 'VALIDATION' using errcode = '22023';
  end if;

  -- Rate limit: 3 propuestas por IP-hash por hora.
  perform pg_advisory_xact_lock(hashtext('submit_talk_proposal:' || p_ip_hash));
  delete from private.talk_proposal_attempts where attempted_at < now() - interval '1 day';
  select count(*)::integer into v_recent
    from private.talk_proposal_attempts
    where ip_hash = p_ip_hash and attempted_at > now() - interval '1 hour';
  if v_recent >= 3 then
    raise exception 'RATE_LIMIT' using errcode = 'P0001';
  end if;

  begin
    insert into private.talk_proposals (
      title, takeaways, level, format, speaker_name, speaker_role, bio,
      profile_url, previous_talk_url, photo_path, preferred_dates, contact, recording_consent
    ) values (
      private.tp_clean(p_payload ->> 'title'),
      v_takeaways,
      p_payload ->> 'level',
      p_payload ->> 'format',
      private.tp_clean(p_payload ->> 'speaker_name'),
      private.tp_clean(p_payload ->> 'speaker_role'),
      trim(coalesce(p_payload ->> 'bio', '')),
      v_url,
      v_prev,
      p_payload ->> 'photo_path',
      v_dates,
      private.tp_clean(p_payload ->> 'contact'),
      coalesce((p_payload ->> 'recording_consent')::boolean, false)
    )
    returning id into v_id;
  exception
    when check_violation or not_null_violation or invalid_text_representation then
      raise exception 'VALIDATION' using errcode = '22023';
  end;

  insert into private.talk_proposal_attempts (ip_hash) values (p_ip_hash);
  return v_id;
end;
$$;

revoke all on function private.submit_talk_proposal(text, jsonb) from public, anon, authenticated;

create or replace function public.submit_talk_proposal(p_ip_hash text, p_payload jsonb)
returns uuid
language sql
security definer
set search_path = ''
as $$
  select private.submit_talk_proposal(p_ip_hash, p_payload);
$$;

revoke all on function public.submit_talk_proposal(text, jsonb) from public, anon, authenticated;
grant execute on function public.submit_talk_proposal(text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Storage
-- talk-proposal-photos: privado. La sube la server action con la clave secreta.
-- speaker-photos: público. Un organizador copia aquí la foto de quien aceptó,
-- con el nombre speakerSlug(nombre).jpg, y la home la usa sola.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('talk-proposal-photos', 'talk-proposal-photos', false, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('speaker-photos', 'speaker-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
