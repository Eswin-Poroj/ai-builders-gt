# Diseño: Proyectos y perfiles de builders

**Fecha:** 2026-12-01 · **Estado:** propuesta, pendiente de aprobación · **Decisión de arquitectura:** [ADR-0001](../adr/0001-proyectos-y-perfiles-de-builders.md) · **Mockup navegable:** https://claude.ai/artifact/RsXu2X9o7v3wF6AW1cMNKq

## 1. Intención

Que lo que construye la comunidad tenga un lugar permanente, enlazable y fácil de mostrar. WhatsApp sigue siendo la conversación; el sitio es el **registro público** de lo construido.

Origen: en el grupo preguntaron "¿hay algún repo o website donde veamos lo que aquí en el grupo ha construido? ¿Y qué modelo usan?". Yeffri propuso compartir "el proyecto que más orgullo nos da" y arrancó con Hermes.

## 2. Para quién y qué hacen

| Visitante | Llega desde | Lo que quiere | Lo que hace después |
|---|---|---|---|
| Builder de la comunidad | Grupo de WhatsApp | Ver qué hacen los demás; que su proyecto se vea | Manda su proyecto |
| Curioso / estudiante | Instagram, link compartido | Saber qué se construye con IA en Guate | Entra al grupo |
| Empresa, aliado, prensa | Link directo a un proyecto o perfil | Evaluar a una persona o un producto | Va al LinkedIn/repo/demo del builder |

La decisión de si es más vitrina externa o directorio interno queda abierta (ver §10); el diseño sirve para ambas porque cada proyecto y cada perfil tiene URL propia y links de contacto.

## 3. Objetivos, no-objetivos, anti-objetivos

**Objetivos**
- Galería filtrable por categoría, modelo y etapa.
- Página por proyecto con problema, quién lo hizo, con qué (modelo + stack) y links.
- Perfil por builder con sus proyectos y links profesionales.
- Envío por formulario y publicación sin deploy.

**No-objetivos (v1)**
- Cuentas, login, edición propia del perfil.
- Likes, comentarios, feed, seguidores, mensajes.
- Panel de admin propio (se modera en Supabase Studio).
- Inglés.

**Anti-objetivos** (si pasa esto, fracasó aunque funcione)
- Publicar a alguien sin su consentimiento, o exponer su correo/teléfono.
- Abrir la pestaña con 1–2 proyectos y que se vea abandonada.
- Que el formulario se convierta en canal de spam o de links maliciosos.
- Que competir con WhatsApp se vuelva el objetivo.

## 4. Rutas

| Ruta | Render | Contenido |
|---|---|---|
| `/proyectos` | SSG + ISR, `revalidateTag("projects")` | Muro con título, filtros, grid de tarjetas, banda «Mandá tu proyecto» |
| `/proyectos/[slug]` | SSG + ISR, `generateStaticParams` | Detalle, equipo, "con qué está hecho", links, video, OG image propia |
| `/builders/[handle]` | SSG + ISR | Perfil: nombre, rol, ubicación, links, proyectos |
| `/proyectos/enviar` | Dinámica | Formulario (server action) + estado de éxito |
| `/api/revalidate` | Route handler, `POST` | Recibe el webhook de Supabase; valida secreto; `revalidateTag` |

Nav: **Comunidad · Charlas · Eventos · Proyectos**. En móvil la pestaña nueva cabe porque el wordmark ya se oculta bajo 800px.

Filtros por search params (`?categoria=pymes&modelo=claude`), aplicados en cliente sobre la lista estática (volumen esperado < 200). Sin paginación en v1.

## 5. Modelo de datos

```
builders
  id uuid pk
  handle text unique          -- slug, ^[a-z0-9-]{3,40}$
  display_name text           -- 2..80
  headline text               -- rol / organización, ≤ 80
  location text null          -- "Quetzaltenango", ≤ 60
  bio text null               -- ≤ 280
  avatar_path text null       -- Storage
  links jsonb                 -- {github, linkedin, website, x, instagram}; solo https
  status builder_status       -- pending | published | hidden
  auth_user_id uuid null unique  -- Fase 3: reclamar perfil con magic link
  created_at, updated_at

projects
  id uuid pk
  slug text unique
  title text                  -- 2..80
  one_liner text              -- ≤ 120, lo que se ve en la tarjeta
  problem text                -- ≤ 800, qué resuelve y para quién
  stage project_stage         -- idea | prototipo | en-uso | negocio
  categories text[]           -- lenguas-mayas | rural-agricola | pymes | salud-educacion | educacion | otro
  models text[]               -- normalizado a minúsculas: "claude", "gpt-4o", "llama-3", "gemini", "local"...
  stack text[]                -- "python", "arduino", "next.js"...
  repo_url, demo_url, video_url, press_url  text null  -- https; video solo YouTube
  cover_path text null
  edition_slug text null      -- "xela-2026" si salió del hackathon
  featured boolean default false
  status project_status       -- pending | published | rejected | hidden
  submitted_at, published_at

project_builders
  project_id fk, builder_id fk, role text null (≤ 40), position int
  pk (project_id, builder_id)

private.project_submissions      -- nunca expuesto
  project_id fk, contact text, consent_publish bool, consent_team bool,
  review_note text null, ip_hash text, created_at

private.submission_attempts      -- rate limit
  ip_hash, created_at
```

**RLS:** `anon` solo `select` en `projects`, `builders`, `project_builders` donde `status = 'published'` (en `project_builders`, ambos extremos publicados). Sin `insert/update/delete` para `anon`/`authenticated`. Todo envío pasa por `public.submit_project(...)` `security definer`, ejecutable solo por `service_role`, que valida longitudes, URLs `https://`, máximo 5 builders, y crea builders nuevos en `pending` o vincula existentes por `handle`.

**Rate limit:** 3 envíos por IP-hash por hora; mismo HMAC que jurados pero tabla propia.

**Portadas:** server action genera URL firmada de subida a `project-covers/pending/{uuid}`; JPG/PNG/WebP ≤ 2 MB. Al publicar, el organizador no mueve nada: la página lee `cover_path`. Sin portada → tarjeta tipográfica (título Barlow sobre tinte ink+brand), no una imagen inventada.

## 6. Flujos

**Enviar**
1. Builder abre `/proyectos/enviar` (desde la banda ámbar o desde el link en WhatsApp).
2. Llena: proyecto (título, una línea, problema, etapa, categorías, modelos, stack, links, portada opcional), equipo (1–5 personas: nombre, handle sugerido, rol, LinkedIn/GitHub), contacto privado (correo o WhatsApp), dos consentimientos.
3. Server action valida → RPC → `pending`. Pantalla de éxito: "Lo revisamos y te avisamos por [contacto]. Normalmente en una semana."
4. Campo honeypot oculto; si viene lleno, responde éxito y no guarda.

**Publicar (organizador)**
1. Supabase Studio → `projects` filtrado por `pending`.
2. Revisa links (que existan, que no sean maliciosos), consentimiento de equipo y que no haya PII en textos públicos.
3. Cambia `status` a `published` (y los builders nuevos también). Opcional: `featured = true`.
4. El webhook revalida; en segundos está en vivo. Avisar por el contacto privado.

**Rechazar:** `status = rejected` + `review_note` privada. Nunca se muestra.

## 7. Componentes de interfaz (siguen DESIGN.md)

- **Muro de proyectos:** `wall-ink`, título Barlow «PROYECTOS», lede mist, fila de chips de filtro (radio 2px; activo = chip-selected paper sobre ink).
- **Tarjeta de proyecto:** misma familia que `event-card` (tinte ink 74% + brand, radio 4px, hairline). Portada 16:9 arriba; chip de etapa; título Barlow uppercase; una línea Poppins mist; fila de modelos como chips outline; builders como iniciales/avatares + nombres. Toda la tarjeta enlaza.
- **Detalle:** hero sin foto cívica (eso es de la home): portada a sangre o bloque tipográfico, título display, una línea. Bloques: "El problema", "Quién lo hizo" (filas de builder como `speaker row` sin flip), "Con qué está hecho" (modelo/stack), links como chips, video con la fachada de YouTube existente.
- **Perfil:** marca 4.5rem (foto o iniciales Barlow, filete 2px teal), nombre Barlow, rol y ubicación mist, links chips, grid de sus proyectos.
- **Banda ámbar:** «Mandá tu proyecto» (única puerta de conversión en `/proyectos` y perfiles). En el detalle de un proyecto la banda apunta al repo/demo del proyecto, no al formulario.
- **Formulario:** inputs del sistema existente (`/registro-hackathon`): ink + paper, radio 2px, labels 0.82rem.

## 8. Copy base (voseo, sin corporativo)

- Título: **PROYECTOS** · Lede: "Lo que la comunidad está construyendo con IA en Guatemala. Hecho aquí, con nombre y apellido."
- Banda: «Mandá tu proyecto»
- Vacío por filtro: "Todavía nadie ha mandado algo de esto. ¿Sos el primero?" + link al formulario.
- Éxito: "Listo. Lo revisamos y te escribimos. Si algo cambia mientras tanto, avisanos en el grupo."
- Consentimientos: "Autorizo que AI Builders GT publique este proyecto." / "Las personas que puse en el equipo saben que van a aparecer."

## 9. Lanzamiento

1. Sembrar ≥6 proyectos con permiso escrito: Hermes (Yeffri ya dijo "compártalo"; confirmar qué modelo usa antes de publicar el dato), ganadores del GrokBot Hackathon que acepten, proyectos de speakers de Builders en Vivo.
2. Abrir la pestaña y lanzar el formulario en WhatsApp con la frase de Yeffri: "el proyecto que más orgullo te da".
3. Cada martes, Builders en Vivo puede invitar a un proyecto publicado. Es contenido para la charla y un motivo para mandar.

## 10. Preguntas abiertas (para Eswin)

1. **¿Vitrina externa o directorio interno?** Cambia el orden de la tarjeta (problema primero vs. builder primero) y si los perfiles llevan "Disponible para trabajo/consultoría".
2. **¿Quién modera?** Necesita acceso a Supabase Studio. ¿Solo vos o alguien más del comité?
3. **¿Solo Guatemala?** Propongo: cualquier miembro del grupo, aunque viva fuera.
4. **¿Proyectos de empresa?** (p. ej. algo hecho en el trabajo). Propongo: sí, si el autor tiene permiso de mostrarlo; la etapa `negocio` lo cubre.

## 11. Riesgos

| Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|
| Nadie manda proyectos | Media | Alto | Sembrar 6+ antes de abrir; ligar a Builders en Vivo |
| Spam / links maliciosos | Media | Medio | Moderación previa, honeypot, rate-limit, solo `https`, `rel="nofollow ugc noopener"` |
| Publicar a alguien sin permiso | Baja | Alto | Consentimiento de equipo obligatorio; organizador confirma con el contacto |
| Cola sin revisar | Alta | Medio | Revisión semanal fija (antes de Builders en Vivo, martes) |
| PII en textos públicos | Baja | Alto | Contacto solo en `private`; revisión antes de publicar |
| Webhook falla | Baja | Bajo | ISR de respaldo `revalidate: 3600` |

## 12. Qué decide el builder (implementación)

Nombres exactos de componentes, si los filtros usan `useSearchParams` o un componente cliente aislado, estructura de la migración, y validaciones de servidor (deben espejar las de la RPC). Leer `node_modules/next/dist/docs/` antes de escribir código (AGENTS.md): Next 16 cambia APIs de caché.
