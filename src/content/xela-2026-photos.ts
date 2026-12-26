import type { RecapPhoto } from "./types"

/** Momentos del fin de semana. Cada uno es un bloque de fotos en la página. */
export const RECAP_MOMENT = {
  summit: "summit",
  hackathon: "hackathon",
  awards: "awards",
} as const
export type RecapMoment = (typeof RECAP_MOMENT)[keyof typeof RECAP_MOMENT]

const DIR = "/recap/xela-2026"
const LANDSCAPE = { width: 1600, height: 1200 }
const PORTRAIT = { width: 1200, height: 1600 }

/** Foto grupal del encabezado. */
export const XELA_GROUP_PHOTO: RecapPhoto = {
  id: "grupo",
  src: `${DIR}/grupo.jpg`,
  alt: "Participantes, speakers y organizadores de AI Builders Xela, de pie frente a la pizarra del aula",
  width: 1600,
  height: 700,
}

/*
 * Fotos reales del evento, sin metadatos (los originales traen ubicación GPS).
 * El orden importa: la rejilla llena filas de 4 columnas; una foto horizontal
 * ocupa 2 y una vertical 1. En celular, las verticales van de dos en dos.
 */
export const XELA_PHOTOS: Record<RecapMoment, RecapPhoto[]> = {
  [RECAP_MOMENT.summit]: [
    { id: "summit-aula", src: `${DIR}/summit-aula.jpg`, ...LANDSCAPE, alt: "Asistentes con sus laptops en el aula durante una charla", caption: "El aula, a media mañana" },
    { id: "charla-humanoides", src: `${DIR}/charla-humanoides.jpg`, ...PORTRAIT, alt: "Yeffri Salazar en el auditorio, junto a una diapositiva que dice «IA local y humanoides»", caption: "IA local y humanoides" },
    { id: "charla-geoportales", src: `${DIR}/charla-geoportales.jpg`, ...PORTRAIT, alt: "Un speaker señala en la pantalla el diagrama de arquitectura de un geoportal", caption: "Geoportales con IA" },
    { id: "charla-startups-gato", src: `${DIR}/charla-startups-gato.jpg`, ...PORTRAIT, alt: "Charla sobre startups; un gato blanco y negro cruza el pasillo del aula", caption: "También llegó un gato" },
    { id: "charla-grokbot", src: `${DIR}/charla-grokbot.jpg`, ...PORTRAIT, alt: "Un speaker presenta «GrokBot in Action» frente al aula", caption: "GrokBot in Action" },
    { id: "charla-aula", src: `${DIR}/charla-aula.jpg`, ...PORTRAIT, alt: "Una charla vista desde las mesas del fondo del aula" },
    { id: "grokbot-banner", src: `${DIR}/grokbot-banner.jpg`, ...PORTRAIT, alt: "Cuatro personas con gafete sonríen junto al banner de Grok Bot", caption: "Al cierre del sábado" },
  ],
  [RECAP_MOMENT.hackathon]: [
    { id: "equipos-mesa", src: `${DIR}/equipos-mesa.jpg`, ...LANDSCAPE, alt: "Un equipo alrededor de una mesa larga con laptops y pizza; más equipos trabajan al fondo", caption: "El laboratorio, al mediodía" },
    { id: "equipo-saludo", src: `${DIR}/equipo-saludo.jpg`, ...LANDSCAPE, alt: "Cuatro integrantes de un equipo saludan a la cámara desde su mesa" },
    { id: "equipo-codigo", src: `${DIR}/equipo-codigo.jpg`, ...LANDSCAPE, alt: "Un equipo de cuatro con sus laptops abiertas; varios hacen señas a la cámara" },
    { id: "equipo-pizarra", src: `${DIR}/equipo-pizarra.jpg`, ...LANDSCAPE, alt: "El equipo print(\"Hola Mundo\") trabaja junto a una pizarra con el flujo de su idea", caption: "La idea de print(\"Hola Mundo\"), en la pizarra" },
    { id: "equipo-dos", src: `${DIR}/equipo-dos.jpg`, ...LANDSCAPE, alt: "Dos participantes sonríen detrás de sus laptops llenas de stickers" },
    { id: "equipo-pizza", src: `${DIR}/equipo-pizza.jpg`, ...LANDSCAPE, alt: "Un equipo programa y come pizza en una mesa alta", caption: "Código y pizza" },
    { id: "pausa-pizza", src: `${DIR}/pausa-pizza.jpg`, ...LANDSCAPE, alt: "Dos participantes en la pausa del almuerzo" },
    { id: "demo-pantalla", src: `${DIR}/demo-pantalla.jpg`, ...PORTRAIT, alt: "Dos personas presentan en el escenario del auditorio con un mapa proyectado", caption: "Demo Day" },
    { id: "demo-atril", src: `${DIR}/demo-atril.jpg`, width: 900, height: 1600, alt: "Un participante presenta desde el atril del auditorio" },
  ],
  [RECAP_MOMENT.awards]: [
    { id: "premiacion-2", src: `${DIR}/premiacion-2.jpg`, ...LANDSCAPE, alt: "El equipo No’j Code con su premio en el escenario, junto a jurado y organizadores; uno de ellos posa agachado al frente", caption: "No’j Code, primer lugar" },
    { id: "premiacion-1", src: `${DIR}/premiacion-1.jpg`, ...LANDSCAPE, alt: "El equipo Fatal3ye.inc con su premio en el escenario, junto a jurado y organizadores", caption: "Fatal3ye.inc, segundo lugar" },
  ],
}
