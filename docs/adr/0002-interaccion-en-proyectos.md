# ADR-0002: Cómo se muestran y se guardan las reacciones y los comentarios (red, entrega 2)

**Estado:** propuesto · **Fecha:** 2026-12-26 · **Decide:** Eswin
**Parte de:** [diseño de la red de builders](../superpowers/specs/2026-12-09-red-de-builders-design.md), §7.4, §10 y §11 (entrega 2)

## Contexto

La entrega 2 agrega Lo probé, Lo usaría, Te echo la mano y la conversación a `/proyectos/[slug]`. El diseño ya fija qué se guarda (§7.4) y qué correos salen (§10). Este ADR decide las cuatro cosas que el diseño deja abiertas:

1. Cómo convive la conversación con una página que hoy es estática (`revalidate = 3600`, `unstable_cache` con el tag `projects`, revalidada por webhooks de Supabase).
2. Dónde viven las reglas: quién puede comentar, los límites por hora y quién puede ocultar.
3. Cómo sale el resumen diario de comentarios sin servidor propio.
4. Cómo se cuida el tope de 100 correos al día de Resend.

Lo que fuerza la decisión:

- **Sin presupuesto.** Vercel Hobby, Supabase gratis, Resend gratis.
- **Poco tráfico, mucho contenido que no cambia.** El proyecto en sí cambia poco; lo que cambia es la conversación. Hoy ya hay un precedente: `EditProjectLink` es una isla del cliente sobre una página estática.
- **Seguridad.** RLS ya protege todo, y las escrituras pasan por funciones `security definer` con `private.fail()` y códigos que el cliente traduce (`src/lib/actions/rpc-error.ts`).
- **Eswin opera solo.** Cada webhook o variable nueva es un paso manual más en `docs/red-operacion.md`.

## Decisión

**A. La página sigue estática y la interacción es una isla del cliente.**

- La ficha del proyecto (título, problema, equipo, "Busco…") sigue igual: estática y revalidada por webhook.
- Una isla `ProjectInteraction` lee los conteos, quién reaccionó y la conversación directo de Supabase, con el cliente del navegador. Se apoya en RLS: lo que ya es público se puede leer.
- Las escrituras van por server actions que llaman RPCs (`react_to_project`, `add_comment`, etc.), igual que el perfil y los proyectos.
- Al escribir, la isla muestra el resultado al momento, sin esperar revalidación.
- Las tarjetas de `/proyectos` muestran conteos desde una vista `public.project_stats`. Se lee con su propio `unstable_cache` (tag `project-stats`, 10 minutos): no hace falta un webhook nuevo.

**Las reglas viven en la base.** Cada RPC valida la sesión, el perfil `published`, el proyecto `published`, que no reacciones a lo tuyo y los límites por hora (20 comentarios, 5 ofertas). Las tablas no tienen permiso de escritura para `anon` ni para `authenticated`. TypeScript repite la validación de forma solo para dar mensajes claros, como ya pasa con los libros y las redes.

**Resumen diario con Vercel Cron.** Una vez al día, a las 7:00 de Guatemala (13:00 UTC), `/api/cron/comentarios` manda un correo a cada dueño con los comentarios nuevos de sus proyectos. Va protegido con `CRON_SECRET`. El plan Hobby permite crons diarios y su hora es aproximada, lo que alcanza para un resumen. Los comentarios ya resumidos se marcan en `private.comment_digests`, para que un reintento no duplique.

**Tope de correos en la base.** Una tabla `private.email_log` y la función `public.claim_email(kind)` deciden si un correo puede salir hoy, en hora de Guatemala:
- hasta 80 por día en total para los avisos del sitio;
- el resumen deja de salir al llegar a 60 en el día;
- así siempre quedan unos 20 para los enlaces de entrada, que salen por el SMTP de Supabase y no pasan por esta tabla.

La oferta de mano se guarda aunque no haya cupo de correo. En ese caso, la persona ve que el dueño no se enteró por correo.

## Opciones consideradas

### A. Página estática + isla del cliente (elegida)

| Dimensión | Evaluación |
|---|---|
| Complejidad | Media: una isla con su estado; el patrón ya existe en el repo |
| Costo | Nada nuevo |
| Escala | Las lecturas van a Supabase y la página sigue en caché |
| Familiaridad | Alta: `EditProjectLink`, server actions y RPCs ya están |

**A favor:** la página carga igual de rápido que hoy. Lo que escribís se ve al instante. No hay webhooks nuevos ni revalidación por cada comentario.
**En contra:** la conversación no está en el HTML inicial, así que Google no la indexa. Hoy no importa, porque `/proyectos` sigue con `noindex`. Además hay un momento de carga en la isla, que se cubre con un estado de carga.

### B. Conversación renderizada en el servidor y revalidada por webhook

| Dimensión | Evaluación |
|---|---|
| Complejidad | Media |
| Costo | Dos webhooks más (`comments`, `project_reactions`) que Eswin crea a mano |
| Escala | Cada comentario o clic de reacción vacía la caché de todos los proyectos (el tag es uno solo) |
| Familiaridad | Alta |

**A favor:** la conversación queda en el HTML.
**En contra:** la caché se vacía en cada clic. Igual hace falta una isla para "¿yo ya reaccioné?". Y quien comenta no ve su comentario hasta que llega el webhook.

### C. Página dinámica completa

| Dimensión | Evaluación |
|---|---|
| Complejidad | Baja |
| Costo | Más invocaciones de funciones en Vercel en cada visita |
| Escala | Cada visita consulta la base |
| Familiaridad | Alta |

**A favor:** lo más simple de escribir.
**En contra:** se pierde la caché que hoy hace rápido al sitio, y cada visitante sin cuenta paga el costo.

**Resumen:** pg_cron + pg_net llamando al mismo endpoint también funciona, pero es una pieza más que operar en Supabase. Si un día el cron de Vercel no alcanza, se cambia sin tocar el endpoint.

## Consecuencias

- **Más fácil:** comentar se siente inmediato. La moderación sigue en Studio y en las RPCs. El tope de correos queda en un solo lugar.
- **Más difícil:** la isla es el componente más grande del sitio (reacciones, conversación y la hoja de oferta). Necesita estados de carga, vacío y error bien hechos.
- **A revisar si crece:**
  - Si la conversación debe indexarse cuando `/proyectos` salga de `noindex`, se renderiza en el servidor la primera página de comentarios.
  - Si hay más de unos cientos de comentarios por proyecto, se pagina por cursor.
  - Si el resumen no basta, se pasa a avisos al momento con agrupación.

## Pasos

1. [ ] Migración `20261228120000_red_entrega_2.sql` con tablas, vista, RLS, RPCs, límites y tope de correos, más sus pruebas SQL.
2. [ ] Isla `ProjectInteraction` en `/proyectos/[slug]`.
3. [ ] Correos (oferta al momento, reportes, resumen diario), `vercel.json` con el cron y la variable `CRON_SECRET`.
4. [ ] Conteos y filtro "Buscan ayuda" en `/proyectos`.
5. [ ] `docs/red-operacion.md`: migración, cron y moderación de comentarios.
