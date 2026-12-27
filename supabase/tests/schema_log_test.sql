-- Pruebas de 20261228110000_schema_log.sql. Corre dentro de una transacción y
-- la revierte. Termina con "schema_log_test: OK".

begin;

do $$
declare
  v_names text[];
begin
  select array_agg(name order by name) into v_names from private.schema_log;

  -- Las migraciones de la red quedan registradas, incluida esta.
  if not (v_names @> array[
    '20261210120000_red_entrega_1.sql',
    '20261214120000_red_ajustes.sql',
    '20261226120000_perfil_ajustes.sql',
    '20261227120000_perfil_jsonb.sql',
    '20261228110000_schema_log.sql'
  ]) then
    raise exception 'faltan migraciones en schema_log: %', v_names;
  end if;

  -- Sin repetidos aunque se aplique dos veces (run.sh reaplica la más nueva).
  if (select count(*) from private.schema_log) <> (select count(distinct name) from private.schema_log) then
    raise exception 'hay nombres repetidos en schema_log';
  end if;
end $$;

-- Nadie fuera del servidor la lee.
set local role anon;
do $$
begin
  perform 1 from private.schema_log;
  raise exception 'anon pudo leer private.schema_log';
exception when insufficient_privilege then null;
end $$;
reset role;

select 'schema_log_test: OK';
rollback;
