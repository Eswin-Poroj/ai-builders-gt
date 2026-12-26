# ADR-0002: Menú en el flujo de la página y plantilla de lectura

**Status:** Propuesto
**Fecha:** 2026-12-26
**Deciders:** Eswin Poroj

## Contexto

El menú de la red era `position: absolute` y cada página reservaba su propio espacio arriba (88, 104, 120, 132, 148 o 224px). En celular el menú se partía en dos o tres filas (hasta 170px) y tapaba el `h1` de `/proyectos/nuevo` y `/perfil`, y parte del de `/entrar`. Sin sesión era peor: «Entrar» es más ancho que la foto.

`/privacidad` y `/condiciones` eran una sola columna angosta a la izquierda, con todo el texto al mismo nivel y el índice lejos al bajar.

## Decisión

1. El menú va en el flujo (`position: relative`). Si crece, empuja el contenido.
2. Hasta 680px es una sola fila: marca, «Unite» y un botón que abre un panel con las secciones y la cuenta.
3. Solo la home sube su hero con `--nav-space`, para que el fondo pase por debajo del menú. Si el menú crece, el contenido baja igual.
4. Las páginas legales usan una plantilla de lectura: resumen, índice que sigue la lectura y texto a 42rem.

## Opciones consideradas

| Opción | A favor | En contra |
|---|---|---|
| **En flujo, una fila y panel (elegida)** | No tapa contenido; «Unite» siempre visible; caben más secciones | Las secciones quedan a un toque; agrega estado y JavaScript |
| En flujo, dos filas | Todo a la vista; sin JavaScript | Ocupa 116px y se ve cargado; no cabe un quinto enlace (se probó y se descartó) |
| Subir el padding de cada página | Cambio mínimo | Se rompe con el próximo enlace o con texto más grande |

## Consecuencias

- Una página nueva no tiene que saber cuánto mide el menú.
- Agregar secciones al menú no cambia el alto del encabezado en celular.
- El resumen legal es copy aparte. Si cambia una sección, hay que revisar `summary` en `src/content/legal.ts`.

## Pendiente

- [ ] Prueba de navegador a 320, 360, 390 y 768px que falle si el menú tapa el `h1` (necesita Playwright como dependencia).
- [x] Pasar `/eventos/[slug]` al sistema `.hm`.
- [ ] Pasar `/registro-hackathon` al sistema `.hm`.
