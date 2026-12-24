# Charlas: cómo operar

## De propuesta a charla publicada

1. Alguien llena `/charlas/proponer`. La propuesta queda en Supabase, tabla `private.talk_proposals`, con `status = nueva`. La foto queda en el bucket privado `talk-proposal-photos` (la ruta está en `photo_path`).
2. El comité la revisa en Supabase Studio y cambia `status` a `aceptada` o `descartada`. `notes` es para comentarios internos.
3. Si se acepta:
   - Crear el evento en el calendario de Luma de AI Builders GT con el título **exacto** `Builders en Vivo: [Tema] con [Speaker]`. Varios speakers: `con Ana y Luis`. El nombre tiene que ser el mismo que puso en el formulario.
   - Crear su perfil en la red (foto en `builder-avatars`, `speaker_key` y su correo para que pueda reclamarlo): pasos en `docs/red-operacion.md`, «Crear el perfil de un speaker aceptado». Si ya tiene perfil, solo se le pone el `speaker_key`.
4. En una hora como máximo, la home muestra la charla con la foto y el formulario deja de ofrecer ese martes.

Las fotos que ya estaban en el bucket `speaker-photos` se siguen usando mientras esa persona no tenga perfil con `speaker_key`.

## Temporadas

Las pausas y las fechas apartadas (como el cierre) están en `CHARLAS_SEASON`, en `src/content/home.ts`. Hay que editarlo al planear cada temporada.

## Límites

- 3 propuestas por hora desde la misma conexión.
- La foto se reduce en el navegador a 800 px antes de mandarla.
- Solo se pueden elegir martes libres: ni ocupados en Luma, ni apartados, ni en pausa.

## Variables

Usa las mismas que el resto del sitio: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY`. La migración es `supabase/migrations/20261205120000_talk_proposals.sql`; se prueba con `supabase/tests/talk_proposals_test.sql`.
