-- Prueba de la migración de propuestas de charla. Corre dentro de una
-- transacción que se deshace al final. Imprime "talk_proposals_test: OK".
begin;

create or replace function pg_temp.next_tuesday(p_weeks int default 0)
returns text language sql as $$
  select (current_date + ((9 - extract(isodow from current_date)::int) % 7) + 7 + 7 * p_weeks)::text;
$$;

create or replace function pg_temp.payload(p_override jsonb default '{}'::jsonb)
returns jsonb language sql as $$
  select jsonb_build_object(
    'title', '  Agentes   que atienden por WhatsApp ',
    'takeaways', jsonb_build_array('Armar un agente con herramientas', '', 'Medir si responde bien'),
    'level', 'construye',
    'format', 'demo',
    'speaker_name', 'Ana López',
    'speaker_role', 'Backend en una fintech',
    'bio', 'Construyo bots para cooperativas desde Xela, con Python y mucho café.',
    'profile_url', 'https://www.linkedin.com/in/ana',
    'previous_talk_url', null,
    'photo_path', 'abc/ana.jpg',
    'dates', jsonb_build_array(pg_temp.next_tuesday(0), pg_temp.next_tuesday(1), pg_temp.next_tuesday(0)),
    'contact', 'ana@example.com',
    'recording_consent', true
  ) || p_override;
$$;

do $$
declare
  v_id uuid;
  r record;
  v_failed boolean;
  v_case text;
begin
  -- 1. Una propuesta válida entra limpia y como 'nueva'.
  v_id := public.submit_talk_proposal(repeat('a', 64), pg_temp.payload());
  select * into r from private.talk_proposals where id = v_id;
  assert r.status = 'nueva', 'status inicial';
  assert r.title = 'Agentes que atienden por WhatsApp', 'título limpio: ' || r.title;
  assert r.takeaways = array['Armar un agente con herramientas', 'Medir si responde bien'], 'takeaways sin vacíos';
  assert cardinality(r.preferred_dates) = 2, 'fechas sin repetir';
  assert r.previous_talk_url is null, 'link opcional vacío';

  -- 2. Validaciones que tienen que fallar con VALIDATION.
  foreach v_case in array array[
    '{"level":"experto"}',
    '{"format":"taller"}',
    '{"title":"corto"}',
    '{"bio":"muy corta"}',
    '{"profile_url":"http://inseguro.com"}',
    '{"recording_consent":false}',
    '{"takeaways":["", " "]}',
    '{"dates":[]}',
    '{"dates":["2020-01-07"]}',
    '{"photo_path":""}',
    '{"contact":"x"}'
  ] loop
    v_failed := false;
    begin
      perform public.submit_talk_proposal(repeat('b', 64), pg_temp.payload(v_case::jsonb));
    exception when others then
      v_failed := sqlerrm = 'VALIDATION';
    end;
    assert v_failed, 'debió rechazar ' || v_case;
  end loop;

  -- Un día que no es martes.
  v_failed := false;
  begin
    perform public.submit_talk_proposal(repeat('b', 64),
      pg_temp.payload(jsonb_build_object('dates', jsonb_build_array((pg_temp.next_tuesday(0)::date + 1)::text))));
  exception when others then
    v_failed := sqlerrm = 'VALIDATION';
  end;
  assert v_failed, 'debió rechazar un miércoles';

  -- 3. Rate limit: la cuarta en una hora desde la misma IP falla.
  perform public.submit_talk_proposal(repeat('c', 64), pg_temp.payload());
  perform public.submit_talk_proposal(repeat('c', 64), pg_temp.payload());
  perform public.submit_talk_proposal(repeat('c', 64), pg_temp.payload());
  v_failed := false;
  begin
    perform public.submit_talk_proposal(repeat('c', 64), pg_temp.payload());
  exception when others then
    v_failed := sqlerrm = 'RATE_LIMIT';
  end;
  assert v_failed, 'rate limit';
end $$;

-- 4. Permisos: anon y authenticated no pueden llamar ni leer.
set local role anon;
do $$
declare v_failed boolean := false;
begin
  begin
    perform public.submit_talk_proposal(repeat('d', 64), '{}'::jsonb);
  exception when insufficient_privilege then
    v_failed := true;
  end;
  assert v_failed, 'anon no puede ejecutar';
  v_failed := false;
  begin
    perform 1 from private.talk_proposals;
  exception when insufficient_privilege then
    v_failed := true;
  end;
  assert v_failed, 'anon no puede leer';
end $$;
reset role;

set local role authenticated;
do $$
declare v_failed boolean := false;
begin
  begin
    perform public.submit_talk_proposal(repeat('d', 64), '{}'::jsonb);
  exception when insufficient_privilege then
    v_failed := true;
  end;
  assert v_failed, 'authenticated no puede ejecutar';
end $$;
reset role;

-- 5. Buckets.
do $$
begin
  assert (select not public from storage.buckets where id = 'talk-proposal-photos'), 'fotos de propuestas privadas';
  assert (select public from storage.buckets where id = 'speaker-photos'), 'fotos de speakers públicas';
end $$;

select 'talk_proposals_test: OK';
rollback;
