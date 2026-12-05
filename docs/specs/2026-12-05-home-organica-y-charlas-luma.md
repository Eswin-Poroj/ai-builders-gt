# Home orgánica y charlas desde Luma

Fecha: 2026-12-05. Diseño aprobado en el canvas «AI Builders GT — 3 direcciones para la home», artboard D.

## Qué cambia

La home deja de verse como página de evento y pasa a mostrar a la comunidad:

1. Hero «¿Qué querés construir?» con buscador, temas y constelación de builders.
2. Ficha del builder elegido: rol, temas, paso por la comunidad, libros, proyecto y relacionados.
3. Franja de Builders en Vivo, armada sola con el calendario de Luma.
4. Lo que hicimos en persona (summit y co-work), con link al recap.
5. Tres caminos: aprender, mostrar un proyecto, dar una charla.
6. Carrusel de aliados con logo y nombre, pausable.
7. Preguntas frecuentes y llamado al grupo de WhatsApp.

Solo la home usa el sistema nuevo (Fraunces + Figtree, paleta violeta/menta, sin naranja). Las demás páginas quedan igual por ahora.

## Charlas desde Luma

- Fuente: la suscripción iCal pública del calendario de AI Builders GT en Luma (`api.lu.ma/ics/get?entity=calendar&id=cal-Y5A1rEB10zxvFEh`). Es gratis y no necesita Luma Plus. Se cachea una hora.
- El feed no trae etiquetas ni fotos. **El título es la etiqueta**: solo entra a la franja lo que siga el formato

  `Builders en Vivo: [Tema] con [Speaker]` (varios speakers: `con Ana y Luis`).

  El speaker es lo que va después del último « con ». Co-works y eventos presenciales no entran.
- Las horas vienen en UTC y se muestran en hora de Guatemala.
- Pausas y fechas apartadas viven en `src/content/home.ts` (`CHARLAS_SEASON`). Temporada actual: cierre el 15 de diciembre, pausa del 16 de diciembre al 4 de enero, regreso el 5 de enero.
- Fotos: `SPEAKER_PHOTOS`, por `speakerSlug(nombre)`. Sin foto se muestra la inicial.
- «Agregar a mi calendario» ofrece Google Calendar, iPhone/Mac (webcal), Outlook y copiar el link.

## Pendiente para el PR de formularios

- `/charlas/proponer` con tabla en Supabase y foto del speaker en Storage; los martes que ofrece salen de `openTuesdays()`.
- `/proyectos/enviar` con el diseño nuevo (sobre el PR #12).
- Cuando existan, cambiar `HOME_LINKS.proposeTalk` y `HOME_LINKS.submitProject` (hoy mandan al grupo de WhatsApp).
