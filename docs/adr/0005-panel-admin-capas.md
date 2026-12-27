# ADR-0005: Capas del panel de administración

**Estado:** propuesto · **Fecha:** 2026-12-27 · **Decide:** Eswin
**Diseño:** [panel /admin](../superpowers/specs/2026-12-27-panel-admin-design.md)

## Contexto

El panel decide estados que cambian lo que ve todo el mundo: publicar un proyecto, ocultar un comentario, aceptar una charla. Las reglas (qué transición vale, quién puede hacerla, que quede registrada) tienen que ser fáciles de probar y no pueden depender de Next ni de Supabase, que ya cambiaron de API dos veces en este repo. El resto del sitio mezcla lógica y llamadas a Supabase dentro de las server actions. Funciona, pero se prueba poco: solo las funciones puras sin imports tienen pruebas.

Eswin pidió una arquitectura con principios SOLID y clean architecture.

## Decisión

Clean architecture **liviana**, solo dentro de `src/lib/admin/`, en cuatro capas:

- **`domain/`:** tipos, transiciones válidas y validación. Sin imports.
- **`application/`:** un caso de uso por decisión o lectura. Recibe puertos (interfaces chicas) por parámetro y devuelve `AdminResult<T>`, que es `{ ok: true, value } | { ok: false, error: AdminError }`.
- **`infrastructure/`:** adaptadores que implementan los puertos con RPCs `admin_*` de Supabase, y el correo con Resend.
- **`container.ts`:** arma los casos de uso con los adaptadores reales en cada petición.

La presentación (páginas y server actions en `app/`) solo llama al contenedor. Los permisos se revisan en el layout, en la acción y en la RPC. La auditoría se escribe en la RPC, en la misma transacción que el cambio.

## Opciones

### A. Capas liviana en `lib/admin` (elegida)

| Dimensión | Evaluación |
|---|---|
| Complejidad | Media: unos 15 archivos chicos en vez de 5 grandes |
| Pruebas | Altas: dominio y casos de uso se prueban con `node --test` y adaptadores en memoria, sin bundler ni base |
| Familiaridad | Media: el repo no tenía puertos; el patrón (funciones con dependencias por parámetro) es simple |
| Costo | Ninguno |

**A favor:**
- Las reglas se prueban sin red.
- Cambiar Supabase o Resend toca un archivo.
- La prueba de arquitectura impide que la lógica se vuelva a mezclar con Next.

**En contra:**
- Más archivos.
- Es un patrón distinto al del resto del sitio, que podría sentirse inconsistente.

### B. Igual que el resto del sitio: server actions que llaman RPCs directo

| Dimensión | Evaluación |
|---|---|
| Complejidad | Baja |
| Pruebas | Bajas: solo SQL; la lógica de presentación no se prueba |
| Familiaridad | Alta |

**A favor:** rápido, consistente con lo que ya hay.
**En contra:** no cumple lo que se pidió, y las reglas del panel quedan repartidas entre SQL y acciones.

### C. Clean architecture completa: clases, inyección de dependencias y entidades por capa

| Dimensión | Evaluación |
|---|---|
| Complejidad | Alta |
| Pruebas | Altas |
| Familiaridad | Baja en este repo |

**A favor:** separación máxima.
**En contra:** para 6 pantallas es ceremonia: mapeos entre capas, un contenedor de inyección y clases en un repo de funciones.

## Consecuencias

- **Más fácil:**
  - Probar cada decisión del panel.
  - Sumar una cola nueva (tipo, puerto, adaptador y caso de uso).
  - Saber quién decidió qué.
- **Más difícil:** quien llega al repo ve dos estilos. El de `lib/admin` está documentado aquí y en el diseño.
- **A revisar:** si el patrón funciona bien, se puede llevar a `lib/projects` y `lib/builders` cuando se toquen por otra razón. No se reescribe nada ya hecho solo por esto.
