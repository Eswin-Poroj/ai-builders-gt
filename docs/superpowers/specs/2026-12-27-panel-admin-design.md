# Panel de administración (`/admin`): diseño

**Estado:** aprobado por Eswin · **Fecha:** 2026-12-27
**Decisión de arquitectura:** [ADR-0005](../../adr/0005-panel-admin-capas.md)
**Prototipo:** canvas "Panel /admin" (el link va en el PR)

## Para qué

Hoy Eswin aprueba proyectos, lee propuestas de charla y revisa reportes en Supabase Studio, cambiando `status` a mano. Eso es lento, no se puede hacer bien desde el celular y no deja rastro de quién decidió qué. El panel junta esas tareas en una sola pantalla del sitio, protegida, pensada primero para el celular.

**Éxito:** aprobar un proyecto o resolver un reporte toma menos de un minuto desde el teléfono, sin abrir Studio.

**No-objetivos de esta entrega:**
- Editar el contenido de otras personas: el panel solo decide estados.
- Crear eventos en Luma.
- Mandar correos masivos.
- Métricas de uso más allá de conteos.
- Gestionar admins desde la interfaz: sigue siendo un `insert` en `private.admins`.

**Anti-objetivos (lo que lo haría un fracaso aunque funcione):**
- Que un no-admin pueda leer algo privado.
- Que una decisión no quede registrada.
- Que en el celular haya que hacer zoom o scroll horizontal.

## Qué entra

| Pantalla | Qué hace | Hoy se hace |
|---|---|---|
| Inicio | Conteos de pendientes (proyectos en revisión, propuestas nuevas, reportes abiertos) y correos del día contra el tope de 80 | Consultas en Studio |
| Proyectos en revisión | Ver lo que mandaron (equipo, links, problema) y **Publicar** o **Rechazar** con motivo | `status` a mano en `projects` |
| Propuestas de charla | Ver datos, foto, fechas que le quedan bien y contacto; **Aceptar** o **Descartar** | `status` a mano en `private.talk_proposals` |
| Reportes | El comentario reportado, el motivo y quién lo reportó; **Ocultar comentario** o **Descartar reporte** | Consulta de `docs/red-operacion.md` |
| Moderar | Buscar un perfil, proyecto o comentario y **Ocultar** o **Volver a mostrar** | `status` a mano |
| Historial | Las últimas decisiones: quién, qué y cuándo | No existe |

**Decidido (Eswin, 27 dic):** al rechazar un proyecto le llega un correo a quien lo mandó, con el motivo y un link para editarlo. El motivo también queda guardado y se ve en "Mis proyectos", así que si el correo no sale, la persona igual se entera.

## Arquitectura: clean architecture en su versión justa

El sitio es Next.js 16 sobre Supabase. Se aplican capas y SOLID donde pagan: en las reglas que no deben depender de Next ni de Supabase, y en las pruebas que hoy corren con `node --test` sin bundler. No se arman capas donde solo agregarían archivos.

```
┌──────────────────────────── Presentación (Next) ────────────────────────────┐
│ app/(home)/admin/**/page.tsx   Server Components: leen con un caso de uso   │
│ app/actions/admin.ts            Server Actions: FormData → caso de uso → UI  │
│ components/admin/*              UI; los botones solo llaman acciones         │
└───────────────┬──────────────────────────────────────────────────────────────┘
                │ llama a                       (nada aquí sabe de SQL)
┌───────────────▼──────────── Aplicación (casos de uso) ───────────────────────┐
│ lib/admin/application/*.ts   reviewProject, decideTalk, resolveReport,       │
│                              moderate, getOverview, listQueue…               │
│                              Reciben puertos por parámetro. Sin imports de   │
│                              Next ni de Supabase.                            │
└───────────────┬──────────────────────────────────────────────────────────────┘
                │ usa                         ┌────────── Dominio ────────────┐
                ├────────────────────────────►│ lib/admin/domain/*.ts         │
                │                             │ Tipos, transiciones válidas,  │
                │ implementan los puertos     │ validación del motivo. Puro.  │
┌───────────────▼──────── Infraestructura ────┴───────────────────────────────┐
│ lib/admin/infrastructure/supabase-*.ts   Adaptadores: llaman RPCs admin_*    │
│ lib/admin/infrastructure/notifier.ts     Adaptador de correo (Resend)        │
│ lib/admin/container.ts                   Raíz de composición: arma los casos │
│                                          de uso con los adaptadores reales   │
└──────────────────────────────────────────────────────────────────────────────┘
                │
┌───────────────▼──────── Base (Supabase) ─────────────────────────────────────┐
│ public.admin_* (security definer): vuelven a revisar private.is_admin(),     │
│ cambian el estado y anotan en private.admin_actions en la misma transacción  │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Regla de dependencias:** las flechas solo bajan.
- `domain` no importa nada.
- `application` importa solo `domain` y sus propios puertos.
- `infrastructure` importa `application` (los puertos) y `domain`.
- La presentación importa `container` y los tipos.

Una prueba (`architecture.test.ts`) lee los archivos de `domain/` y `application/` y falla si alguno importa `next/*`, `@supabase/*`, `@/lib/supabase/*` o `@/lib/email/*`.

### SOLID, aterrizado

| Principio | Cómo se aplica aquí |
|---|---|
| **S**: responsabilidad única | Un caso de uso por decisión (`reviewProject`, `decideTalk`, …). Las acciones de Next solo traducen FormData ↔ resultado. Las RPCs solo hacen cumplir permisos y transacción. |
| **O**: abierto a extensión | Las colas del panel comparten la forma `ReviewQueue<Item, Decision>`. Una cola nueva (por ejemplo, reclamos de perfil) es un tipo, un puerto y un adaptador más, sin tocar los existentes. |
| **L**: sustitución | Todo adaptador cumple el contrato de su puerto, incluido el de error (`AdminResult`). Las pruebas usan adaptadores en memoria que se comportan igual que los de Supabase. |
| **I**: interfaces chicas | Un puerto por agregado: `ProjectReviewPort`, `TalkProposalPort`, `ReportPort`, `ModerationPort`, `OverviewPort`, `NotifierPort`. Ningún caso de uso recibe métodos que no usa. |
| **D**: inversión de dependencias | Los casos de uso reciben los puertos como parámetro (`reviewProject(ports, input)`). Solo `container.ts` conoce los adaptadores concretos. |

**Lo que no hacemos a propósito:**
- No usamos un contenedor de inyección ni clases: son funciones y objetos planos, con el mismo estilo que el resto del repo.
- No hay "repositorio genérico".
- No duplicamos entidades por capa: el dominio define los tipos y la infraestructura mapea filas a esos tipos.

### Seguridad, en capas

1. **`app/(home)/admin/layout.tsx`** llama `requireAdmin()`. Sin sesión, manda a `/entrar?next=/admin`. Si la persona no es admin, responde 404, no 403, para no revelar que el panel existe.
2. **Cada acción** vuelve a pedir la sesión: nunca confía en que el layout ya revisó.
3. **Cada RPC `admin_*`** revisa `private.is_admin()` y, si falla, responde `FORBIDDEN`. Las tablas privadas siguen sin permisos para `anon` y `authenticated`.
4. **Auditoría:** `private.admin_actions (id, admin_user_id, action, target_type, target_id, note, created_at)` se escribe dentro de la misma RPC. Una decisión sin registro no puede existir.
5. **Fotos de propuestas:** el bucket es privado. El adaptador pide URLs firmadas de 10 minutos con el cliente admin, solo dentro de páginas que ya pasaron por `requireAdmin`.
6. **Las páginas `/admin`** son dinámicas, con `noindex` y sin caché compartida.

## Datos

Una sola migración, `20261229120000_admin.sql`, idempotente, que termina con `insert into private.schema_log`.

- `private.admin_actions`: tabla nueva, la de la auditoría de arriba.
- `private.reports`: se agregan `resolved_at timestamptz`, `resolution text check in ('hidden','dismissed')` y `resolved_by uuid`.
- `public.projects`: se agrega `reviewed_at timestamptz`.
- `private.project_reviews (project_id, note, decided_by, decided_at)`: el último motivo de rechazo. El `review_note` de `private.project_submissions` es del flujo anónimo retirado y los proyectos de la red no tienen esa fila. El equipo lee su motivo con `my_rejection_notes()`.

**RPCs de lectura**, solo para admins; devuelven `jsonb` porque `private` no se expone por la API:

| Función | Qué devuelve |
|---|---|
| `admin_overview()` | Los conteos de inicio y los correos de hoy |
| `admin_projects_queue()` | Proyectos `pending`, con equipo, búsquedas y links |
| `admin_talk_proposals(p_status)` | Propuestas de charla por estado |
| `admin_reports(p_open boolean)` | Reportes abiertos o resueltos |
| `admin_search(p_query text)` | Perfiles, proyectos y comentarios que coinciden |
| `admin_history(p_limit int)` | Las últimas decisiones |

**RPCs de decisión:**

| Función | Qué hace |
|---|---|
| `admin_review_project(p_slug, p_decision 'publish'\|'reject', p_note)` | Publica o rechaza un proyecto |
| `admin_decide_talk(p_id, p_decision 'accept'\|'discard', p_note)` | Acepta o descarta una propuesta de charla |
| `admin_resolve_report(p_id, p_resolution 'hide'\|'dismiss')` | Al ocultar, también pone el comentario en `hidden` |
| `admin_moderate(p_type 'builder'\|'project'\|'comment', p_id, p_visible boolean)` | Oculta o vuelve a mostrar |

**Transiciones válidas** (las define el dominio y la RPC las repite):
- Proyecto: `pending → published | rejected`; `published ↔ hidden`.
- Propuesta: `nueva → aceptada | descartada`.
- Reporte: `abierto → hidden | dismissed`.
- Cualquier otra transición responde `CONFLICT`, por ejemplo si otra persona ya decidió.

**Correos.** Al publicar, el webhook `proyecto-publicado` ya manda "ya está publicado", así que el panel no manda nada nuevo. Al rechazar, el notificador manda un correo "Tu proyecto necesita cambios" con el motivo y el link a editarlo. Pasa por `claim_email` (cuenta para el tope de 80 al día) con la llave del registro de la decisión (`admin_actions.id`, porque `claim_email` recibe un `uuid`), así un reintento no lo duplica; si el tope ya se llenó, no se manda y el motivo sigue en "Mis proyectos". Sale después de guardar la decisión: si falla, la decisión no se revierte. Un segundo rechazo del mismo proyecto manda otro correo; Deshacer no manda nada. Nada sale desde un preview: ya lo cuida `canSendEmail`.

## Diseño de pantallas: celular primero

Mismo lenguaje visual que el sitio: fondo `#0f0a1e`, paneles violeta, menta `#5eead4` para la acción principal, Fraunces en títulos y Figtree en texto. El panel no es "otra app": es el sitio con herramientas.

- **Navegación:**
  - En celular, una barra fija abajo con 4 pestañas: Inicio, Proyectos, Charlas y Reportes, cada una con su conteo. Moderar e Historial van desde Inicio.
  - Desde 960px, un índice a la izquierda, igual que `/perfil`.
- **Tarjeta de revisión:**
  - Todo lo necesario para decidir cabe en la tarjeta, sin abrir otra página: título, una línea, problema (cortado con "ver más"), equipo, links y qué busca.
  - Las acciones van fijas abajo, de 56px de alto: Publicar (menta) y Rechazar (borde). Encima, una línea dice qué pasa al decidir ("Publicar lo muestra en /proyectos y le avisa a Lucía"), ligada al botón con `aria-describedby`.
  - Rechazar abre una hoja desde abajo con el motivo; el motivo es opcional para propuestas y obligatorio para proyectos. Si falta, un error visible con ícono y texto (no solo color), `aria-invalid` y `role="alert"`. Los motivos frecuentes son botones que llenan el campo.
- **Sin swipe para decidir.** Una decisión equivocada por un gesto es cara, y los botones explícitos son accesibles.
- **Confirmación sin modal y sin tiempo límite:** tras decidir, la tarjeta se cambia por un aviso (`role="status"`) con "Deshacer" y "Revisar el siguiente". El aviso no se va solo (WCAG 2.2.1); Deshacer aplica la transición inversa y también está en el historial.
- **Estados:**
  - Cola vacía: "No hay nada por revisar." más la fecha de la última decisión.
  - Error: el mensaje, con "Reintentar".
  - Cargando: esqueleto de la tarjeta.

### Accesibilidad (piso, no extra)

- Texto base 17px en celular; nada menor a 14px. Texto secundario `#d9cff2` (12:1 sobre los paneles).
- Bordes de botones y campos con `rgba(246,242,255,.55)`, 5:1 contra el fondo (WCAG 1.4.11). Foco visible: anillo menta de 3px con 3px de separación.
- Áreas táctiles de 44px como mínimo; las decisiones, 56px.
- Los conteos de la barra de abajo se leen en voz ("Proyectos, 2 por revisar"); el globito de color es `aria-hidden`. Cada categoría tiene nombre e ícono, el color solo acompaña.
- Los links externos dicen "(se abre en otra pestaña)" para lectores de pantalla. "Ver todo el texto" es un botón con `aria-expanded`.
- La hoja de rechazo es un `dialog` modal: el foco entra al campo, Escape cierra y el foco vuelve a Rechazar.
- En escritorio, link "Ir a la revisión" al inicio, y el detalle recibe el foco al elegir otro proyecto de la cola.
- Sin degradados ni animaciones de entrada; lo que se mueva respeta `prefers-reduced-motion`.
- Sin texto unido con "·": cada dato en su línea o en una frase.

## Entregas

1. **PR 1, base y proyectos:**
   - la migración;
   - dominio, aplicación e infraestructura de `overview` y `projects`;
   - `/admin` con el layout protegido, Inicio y Proyectos en revisión;
   - la prueba de arquitectura.
2. **PR 2, el resto de las colas:** charlas, reportes, moderar e historial, con los mismos patrones.

## Qué queda para quien construye

- Nombres internos de componentes y la forma exacta de los adaptadores en memoria de las pruebas.
- El texto de la interfaz que no fija este documento, en el tono del sitio y con voseo.

## Qué revisaríamos si crece

- Si se suman admins, roles por cola (`private.admins.role`) en vez de un solo "admin".
- Si los reportes crecen, agrupar por comentario y avisar a los organizadores con un resumen en vez de correo por reporte.
- Si hace falta editar contenido ajeno, sería un caso de uso nuevo con su propia auditoría, no un permiso más en las RPCs actuales.
