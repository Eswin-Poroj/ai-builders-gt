-- Red de builders, entrega 1: carga inicial de perfiles y grabaciones.
--
-- Copia lo que hoy vive en src/content/home.ts (BUILDERS, SPEAKER_PROFILES,
-- TALK_RECORDINGS, SPEAKER_PHOTOS) a la base. Idempotente: se puede aplicar
-- varias veces sin duplicar nada (`on conflict do nothing`).
--
--  * 13 perfiles `published`, sin cuenta (`auth_user_id` null): los 8 de
--    BUILDERS con `pinned_rank` 1–8 en el orden de hoy, y los 5 speakers de
--    SPEAKER_PROFILES (sin lugar fijo).
--  * handle = speakerSlug(nombre). `speaker_key` solo para quien dio una charla
--    de Builders en vivo (los que tienen foto en SPEAKER_PHOTOS).
--  * topics = tags de hoy en la lista nueva (educación→educacion,
--    hardware→robots; sin repetir).
--  * Hitos `event` solo para lo que no es charla (las charlas vienen de Luma).
--  * Las fotos siguen en public/: avatar_path empieza con "/".
--  * Si un handle ya existe (p. ej. creado por el formulario anónimo) y no tiene
--    cuenta (`auth_user_id` null), la fila se actualiza con estos valores y queda
--    `published`. Si ya está ligado a una cuenta, no se toca. Volver a aplicarla
--    no cambia nada (no actualiza si los valores ya coinciden).

insert into public.builders
  (handle, display_name, headline, avatar_path, topics, books, links, status, pinned_rank, speaker_key)
values
  ('yeffri-salazar', 'Yeffri Salazar', 'Arduino Guatemala', '/home/builders/yeffri-salazar.jpg',
    array['robots', 'educacion'], '{}',
    '{"linkedin": "https://www.linkedin.com/in/yeffrimic"}'::jsonb, 'published', 1, null),
  ('giovanni-castillo', 'Giovanni Castillo', 'CREABOT', '/home/builders/giovanni-castillo.jpg',
    array['robots', 'educacion'], '{}', '{}'::jsonb, 'published', 2, null),
  ('diego-rosales', 'Diego Rosales', 'SpaceX Ambassador, cofundador de DDR Innova', '/home/builders/diego-rosales.jpg',
    array['agentes', 'startups'], '{}', '{}'::jsonb, 'published', 3, null),
  ('cristina-coutino', 'Cristina Coutiño', 'Docente universitaria', '/home/builders/cristina-coutino.jpg',
    array['educacion'], '{}', '{}'::jsonb, 'published', 4, null),
  ('ludwing-ixcayau', 'Ludwing Ixcayau', 'Speaker de Builders en Vivo', '/home/builders/ludwing-ixcayau.jpg',
    array['producto', 'startups'],
    array['The Design of Everyday Things', 'The Lean Startup', 'The Innovator’s Dilemma', 'Scaling Up'],
    '{}'::jsonb, 'published', 5, 'ludwing-ixcayau'),
  ('victor-marroquin', 'Victor Marroquin', 'Speaker de Builders en Vivo', '/home/builders/victor-marroquin.jpg',
    array['infraestructura'], array['El Negociador', 'Site Reliability Engineering'],
    '{}'::jsonb, 'published', 6, 'victor-marroquin'),
  ('marvin-mazariegos', 'Marvin Mazariegos', 'Speaker de Builders en Vivo', '/home/builders/marvin-mazariegos.jpg',
    array['agentes', 'producto'], array['Co-Intelligence'],
    '{}'::jsonb, 'published', 7, 'marvin-mazariegos'),
  ('jossemar-cordero', 'Jossemar Cordero', 'Speaker de Builders en Vivo', '/home/builders/jossemar-cordero.jpg',
    array['infraestructura'], array['The Phoenix Project'],
    '{}'::jsonb, 'published', 8, 'jossemar-cordero'),
  ('kenneth-martinez', 'Kenneth Martinez', 'Speaker de Builders en Vivo', '/home/builders/kenneth-martinez.jpg',
    array['producto', 'agentes'], '{}', '{}'::jsonb, 'published', null, 'kenneth-martinez'),
  ('oscar-barajas', 'Oscar Barajas', 'Speaker de Builders en Vivo', '/home/builders/oscar-barajas.jpg',
    array['producto', 'infraestructura'], '{}', '{}'::jsonb, 'published', null, 'oscar-barajas'),
  ('julio-morales', 'Julio Morales', 'Speaker de Builders en Vivo', '/home/builders/julio-morales.jpg',
    array['producto', 'startups'], '{}', '{}'::jsonb, 'published', null, 'julio-morales'),
  ('rocio-magana', 'Rocio Magaña', 'Speaker de Builders en Vivo', '/home/builders/rocio-magana.jpg',
    array['startups'], '{}', '{}'::jsonb, 'published', null, 'rocio-magana'),
  ('cristian-lavarreda', 'Cristian Lavarreda', 'Speaker de Builders en Vivo', '/home/builders/cristian-lavarreda.jpg',
    array['infraestructura'], '{}', '{}'::jsonb, 'published', null, 'cristian-lavarreda')
on conflict (handle) do update set
  display_name = excluded.display_name,
  headline = excluded.headline,
  topics = excluded.topics,
  books = excluded.books,
  links = excluded.links,
  avatar_path = excluded.avatar_path,
  pinned_rank = excluded.pinned_rank,
  speaker_key = excluded.speaker_key,
  status = 'published'
where public.builders.auth_user_id is null
  and (public.builders.display_name, public.builders.headline, public.builders.topics,
       public.builders.books, public.builders.links, public.builders.avatar_path,
       public.builders.pinned_rank, public.builders.speaker_key, public.builders.status)
      is distinct from
      (excluded.display_name, excluded.headline, excluded.topics, excluded.books,
       excluded.links, excluded.avatar_path, excluded.pinned_rank, excluded.speaker_key,
       'published'::public.builder_status);

-- Hitos de evento (no charlas). La fecha es el día 1 del mes cuando solo hay mes.
insert into public.builder_milestones (builder_id, happened_on, label, source)
select b.id, m.happened_on, m.label, 'event'
from (values
  ('yeffri-salazar',   date '2026-09-19', 'Speaker en el Building with AI Summit, en Xela'),
  ('yeffri-salazar',   date '2026-12-01', 'Compartió Hermes en el grupo'),
  ('giovanni-castillo', date '2026-09-19', 'Speaker en el Building with AI Summit, en Xela'),
  ('diego-rosales',    date '2026-09-19', 'Speaker en el Building with AI Summit, en Xela'),
  ('cristina-coutino', date '2026-09-19', 'Speaker en el Building with AI Summit, en Xela')
) as m(handle, happened_on, label)
join public.builders b on b.handle = m.handle
on conflict do nothing;

insert into public.talk_recordings (date_key, youtube_url) values
  ('2026-10-13', 'https://www.youtube.com/watch?v=_Y1rS3lDpDE'),
  ('2026-10-20', 'https://www.youtube.com/watch?v=F9QWZ7SRf8U'),
  ('2026-10-27', 'https://www.youtube.com/watch?v=gXzQXcZhrQw'),
  ('2026-11-03', 'https://www.youtube.com/watch?v=G0CYc40BWK4'),
  ('2026-11-10', 'https://www.youtube.com/watch?v=b6bY0bTZ8AQ')
on conflict do nothing;
