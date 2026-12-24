-- Red de builders, entrega 1: tope de correos de invitación.
--
-- Como se puede volver a invitar a alguien que rechazó, sin límite, se manda a
-- lo sumo un correo de invitación por persona, por proyecto y por día (hora de
-- Guatemala). Idempotente. El código funciona sin esta migración: solo que no
-- manda correos de invitación hasta que se aplique.

create table if not exists private.invite_email_log (
  project_id uuid not null references public.projects (id) on delete cascade,
  builder_id uuid not null references public.builders (id) on delete cascade,
  sent_on date not null default (now() at time zone 'America/Guatemala')::date,
  primary key (project_id, builder_id, sent_on)
);

alter table private.invite_email_log enable row level security;
alter table private.invite_email_log force row level security;
revoke all on table private.invite_email_log from public, anon, authenticated;

-- true = hay que mandar el correo ahora (y queda anotado). false si no hay una
-- invitación pendiente, el proyecto está oculto o rechazado, la persona no tiene cuenta o apagó esos avisos, o hoy
-- ya se anotó uno. Solo la llama el servidor (service_role): el esquema
-- `private` no se expone por la API.
create or replace function public.claim_invite_email(p_project uuid, p_builder uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.project_builders pb
    join public.builders b on b.id = pb.builder_id
    join public.projects p on p.id = pb.project_id
    left join private.builder_contacts c on c.builder_id = b.id
    where pb.project_id = p_project
      and pb.builder_id = p_builder
      and pb.status = 'invited'
      and p.status in ('pending', 'published')
      and b.auth_user_id is not null
      and coalesce(c.notify_invites, true)
  ) then
    return false;
  end if;

  insert into private.invite_email_log (project_id, builder_id)
  values (p_project, p_builder)
  on conflict do nothing;
  return found;
end;
$$;

revoke all on function public.claim_invite_email(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_invite_email(uuid, uuid) to service_role;
