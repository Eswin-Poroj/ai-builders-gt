import { COMMUNITY_WHATSAPP_URL } from "@/content/community"
import type { SeasonConfig } from "@/lib/charlas/feed"

/* ---------- Enlaces ---------- */

export const HOME_LINKS = {
  proposeTalk: "/charlas/proponer",
  submitProject: "/proyectos/nuevo",
  recordings: "https://www.youtube.com/@AIBuildersGT",
  whatsapp: COMMUNITY_WHATSAPP_URL,
}

/** El nombre de la serie de charlas, para Google (eventos en src/lib/seo). */
export const TALK_SERIES_NAME = "Builders en Vivo"

/* ---------- ¿Por dónde empezás? ---------- */

export const SHOW_PATH = {
  title: "Quiero mostrar lo que hice",
  body: "Entrá con Google, GitHub o un enlace a tu correo, armá tu perfil con foto y subí tu proyecto. El primero lo revisamos antes de publicarlo.",
  cta: "Subí tu proyecto",
}

/* ---------- Charlas ---------- */

/** Pausas y fechas apartadas de Builders en Vivo. Editar cada temporada. */
export const CHARLAS_SEASON: SeasonConfig = {
  reserved: [{ date: "2026-12-15", label: "Cierre de temporada" }],
  breaks: [
    { from: "2026-12-16", to: "2027-01-04", label: "Pausa de fin de año. Volvemos el martes 5 de enero." },
  ],
}

/* ---------- Aliados ---------- */

export type Ally = {
  name: string
  href: string | null
  logo: string
  width: number
  height: number
  /** Altura a la que se muestra el logo, en px. */
  h: number
  badge?: boolean
}

export const ALLIES: Ally[] = [
  { name: "Universidad Mesoamericana", href: null, logo: "/home/allies/mesoamericana.png", width: 161, height: 160, h: 52 },
  { name: "Arduino Guatemala", href: "https://www.facebook.com/ArduinoGuatemala", logo: "/home/allies/arduino.png", width: 196, height: 160, h: 52 },
  { name: "Python Guatemala", href: "https://www.meetup.com/python-guatemala/", logo: "/home/allies/python.png", width: 160, height: 160, h: 60, badge: true },
  { name: "SpaceX", href: "https://www.spacex.com", logo: "/home/allies/spacex.png", width: 480, height: 59, h: 20 },
  { name: "SMOPS", href: "https://smops.ai/", logo: "/home/allies/smops.png", width: 480, height: 105, h: 30 },
  { name: "Carla Money", href: "https://carla.money", logo: "/home/allies/carla.png", width: 480, height: 172, h: 44 },
  { name: "CREABOT", href: "https://www.creabot.us/", logo: "/home/allies/creabot.png", width: 480, height: 74, h: 24 },
  // La Voz de Xela: fuera del carrusel por ahora. Para volver a mostrarla, quitá el comentario.
  // { name: "La Voz de Xela", href: null, logo: "/home/allies/vozxela.png", width: 480, height: 140, h: 42 },
]

/* ---------- Preguntas ---------- */

export const FAQ: [string, string][] = [
  ["¿Cuánto cuesta?", "Nada. Las charlas, el grupo y los eventos que organizamos hasta ahora han sido gratis."],
  ["¿Tengo que saber programar?", "No para entrar ni para escuchar las charlas."],
  [
    "¿Dónde son los eventos?",
    "Builders en Vivo es en línea por Google Meet, los martes a las 6:00 pm. Los presenciales, como Xela 2026, se anuncian primero en el grupo.",
  ],
  ["¿Cómo doy una charla?", "Proponela en el formulario de charlas: contás el tema, quién sos y qué martes te quedan bien. Armamos la agenda por temporadas."],
  ["¿Cómo aparezco en el mapa?", "Entrá con Google, GitHub o tu correo y armá tu perfil con foto. Ahí ya quedás en la lista de builders; en el mapa de la portada caben 24 en computadora y 14 en celular."],
]
