-- Ajustes de /perfil. Idempotente: se puede correr más de una vez.
--
-- 1. public.my_avatar_path(): la foto del perfil de la sesión, para el botón
--    de cuenta del encabezado. El navegador no puede filtrar `builders` por
--    auth_user_id (esa columna no se le concede), así que la pide por acá.
-- 2. Un solo LinkedIn: el contacto que se comparte (builder_contacts.linkedin_url)
--    sigue al LinkedIn público del perfil (builders.links->>'linkedin'). Cada
--    vez que el del perfil cambia, el del contacto queda igual; si se quita, deja
--    de compartirse. Si era lo único que se compartía, el cambio falla con
--    VALIDATION (la app lo avisa antes). La fila de contactos nace con ese
--    mismo LinkedIn.

-- ---------------------------------------------------------------------------
-- 1. Foto de la sesión
-- ---------------------------------------------------------------------------

create or replace function public.my_avatar_path()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select b.avatar_path from public.builders b where b.auth_user_id = (select auth.uid());
$$;

revoke all on function public.my_avatar_path() from public, anon;
grant execute on function public.my_avatar_path() to authenticated;

-- ---------------------------------------------------------------------------
-- 2. El LinkedIn del contacto sigue al del perfil
-- ---------------------------------------------------------------------------

-- La fila de contactos nace con el LinkedIn del perfil (antes nacía vacía).
create or replace function private.ensure_contacts(p_builder_id uuid)
returns void
language sql
volatile
set search_path = ''
as $$
  insert into private.builder_contacts (builder_id, email, linkedin_url)
  select p_builder_id, lower(trim(u.email)), nullif(trim(coalesce(b.links ->> 'linkedin', '')), '')
  from auth.users u
  join public.builders b on b.id = p_builder_id
  where u.id = (select auth.uid())
    and char_length(trim(coalesce(u.email, ''))) between 3 and 254
  on conflict (builder_id) do nothing;
$$;

revoke all on function private.ensure_contacts(uuid) from public, anon, authenticated;

create or replace function private.sync_contact_linkedin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := nullif(trim(coalesce(new.links ->> 'linkedin', '')), '');
begin
  update private.builder_contacts c set
    linkedin_url = v_url,
    share_linkedin = c.share_linkedin and v_url is not null
  where c.builder_id = new.id;
  return new;
exception
  -- builder_contacts_share_one: el LinkedIn era lo único que se compartía.
  when check_violation then
    perform private.fail('VALIDATION');
    return new;
end;
$$;

revoke all on function private.sync_contact_linkedin() from public, anon, authenticated;

drop trigger if exists builders_sync_contact_linkedin on public.builders;
create trigger builders_sync_contact_linkedin
  after update of links on public.builders
  for each row
  when ((old.links ->> 'linkedin') is distinct from (new.links ->> 'linkedin'))
  execute function private.sync_contact_linkedin();
