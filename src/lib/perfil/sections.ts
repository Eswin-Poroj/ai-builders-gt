// /perfil: un índice y una pantalla por sección. Sin imports a propósito: se
// prueba con `npm test` (Node sin bundler).

export const PERFIL_PATH = "/perfil"

export const PERFIL_SECTION = {
  datos: "datos",
  presentacion: "presentacion",
  temas: "temas",
  libros: "libros",
  links: "links",
  contacto: "contacto",
  cuenta: "cuenta",
} as const

export type PerfilSection = (typeof PERFIL_SECTION)[keyof typeof PERFIL_SECTION]

export const PERFIL_SECTIONS: readonly PerfilSection[] = Object.values(PERFIL_SECTION)

export function isPerfilSection(value: string): value is PerfilSection {
  return (PERFIL_SECTIONS as readonly string[]).includes(value)
}

export function perfilSectionPath(section: PerfilSection) {
  return `${PERFIL_PATH}/${section}`
}

/** Al guardar una sección se vuelve al índice con ?guardado=<sección>. */
export const SAVED_PARAM = "guardado"

export function perfilSavedPath(section: PerfilSection) {
  return `${PERFIL_PATH}?${SAVED_PARAM}=${section}`
}

export const PERFIL_SECTION_COPY: Record<PerfilSection, { title: string; saved: string }> = {
  datos: { title: "Foto, nombre y línea", saved: "Listo, guardamos tu foto, nombre y línea." },
  presentacion: { title: "Presentación", saved: "Listo, guardamos tu presentación." },
  temas: { title: "Temas", saved: "Listo, guardamos tus temas." },
  libros: { title: "Libros que te marcaron", saved: "Listo, guardamos tus libros." },
  links: { title: "Links", saved: "Listo, guardamos tus links." },
  contacto: { title: "Contacto y avisos", saved: "Listo, guardamos tus contactos y avisos." },
  cuenta: { title: "Tu cuenta", saved: "" },
}

/** Lo que ve la comunidad, en el orden del índice. */
export const PUBLIC_SECTIONS = [
  PERFIL_SECTION.datos,
  PERFIL_SECTION.presentacion,
  PERFIL_SECTION.temas,
  PERFIL_SECTION.libros,
  PERFIL_SECTION.links,
] as const

/** Solo lo ve la persona. */
export const PRIVATE_SECTIONS = [PERFIL_SECTION.contacto, PERFIL_SECTION.cuenta] as const

export type ProfileFacts = {
  hasPhoto: boolean
  name: string
  headline: string
  location: string
  bio: string
  topics: number
  books: number
  links: number
}

/** Las 8 partes que hacen un perfil completo, cada una con la sección que la arregla. */
export function profileChecklist(f: ProfileFacts): { label: string; done: boolean; section: PerfilSection }[] {
  return [
    { label: "tu foto", done: f.hasPhoto, section: PERFIL_SECTION.datos },
    { label: "tu nombre", done: f.name.trim().length > 0, section: PERFIL_SECTION.datos },
    { label: "qué estás construyendo", done: f.headline.trim().length > 0, section: PERFIL_SECTION.datos },
    { label: "tu departamento", done: f.location.trim().length > 0, section: PERFIL_SECTION.datos },
    { label: "tu presentación", done: f.bio.trim().length > 0, section: PERFIL_SECTION.presentacion },
    { label: "tus temas", done: f.topics > 0, section: PERFIL_SECTION.temas },
    { label: "un libro", done: f.books > 0, section: PERFIL_SECTION.libros },
    { label: "un link", done: f.links > 0, section: PERFIL_SECTION.links },
  ]
}
