# ADR-0006: Perfil del speaker desde su propuesta de charla

**Estado:** aceptado · **Fecha:** 2026-12-28 · **Decide:** Eswin

## Contexto

Al aceptar una charla, Eswin crea el perfil del speaker a mano: descarga la foto del bucket privado `talk-proposal-photos`, la sube a `builder-avatars/speakers/`, inserta en `builders` y carga su correo en `builder_claims`. Son cuatro pasos en Studio por speaker, cada semana, y el panel ya tiene todos los datos.

Una restricción técnica decide el diseño: Postgres no puede copiar archivos de Storage. Una función SQL no mueve la foto de un bucket a otro.

## Decisión

Un caso de uso (`createSpeakerProfile`) en dos pasos:

1. La app copia la foto con el cliente de servicio: descarga y vuelve a subir.
2. Llama a `admin_speaker_profile`, que en una transacción crea o liga el perfil, carga el claim, liga la propuesta y lo anota en `admin_actions`.

Si la copia falla, el perfil se crea sin foto y el aviso lo dice.

## Opciones

### A. La app copia la foto y una RPC hace el resto (elegida)

| Dimensión | Evaluación |
|---|---|
| Complejidad | Baja: un puerto de fotos y una RPC |
| Costo | Ninguno: Storage y Postgres que ya están |
| Familiaridad | El mismo patrón que `signedPhotoUrls` |

**A favor:** las reglas y el registro quedan en la base, en una transacción; la foto es el único paso afuera.
**En contra:** si la RPC falla después de copiar, queda una foto huérfana en `speakers/`. Se sobrescribe la próxima vez que se intente con el mismo usuario.

### B. Edge Function de Supabase que hace todo

**A favor:** un solo lugar.
**En contra:** otro runtime para desplegar y mantener solo por esto, y las reglas quedan fuera de las pruebas SQL.

### C. Seguir con Studio

**A favor:** cero código.
**En contra:** cuatro pasos manuales por semana, sin registro, y es fácil equivocarse con el claim (un correo mal escrito le da el perfil a otra persona o deja a la persona con uno vacío).

## Consecuencias

- Crear un perfil desde el panel es un toque; el claim sale del contacto que la persona escribió en su propuesta.
- Si el contacto no es un correo, el panel lo dice y el claim sigue siendo a mano.
- Fecha y perfil no necesitan un agente ni un modelo: son reglas fijas (martes libre, usuario único, contacto es correo). Es un flujo de código con una persona que decide en cada paso.
