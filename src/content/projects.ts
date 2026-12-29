/**
 * Copy y bandera de lanzamiento de /proyectos.
 *
 * navVisible: false mientras haya menos de ~6 proyectos publicados (con
 * permiso de sus autores). Con false, las páginas existen pero llevan noindex,
 * no salen en el sitemap ni en la navegación. Pasarlo a true es el lanzamiento.
 */
export const projectsLaunch = {
  navVisible: false,
}

/**
 * Los perfiles de /builders se lanzan aparte de los proyectos: ya hay perfiles
 * reales aunque todavía no haya proyectos. Con true, /builders y cada perfil
 * salen en Google y en el sitemap; con false, llevan noindex.
 */
export const buildersLaunch = {
  indexable: true,
}

export const projectsCopy = {
  seo: {
    title: "Proyectos · AI Builders GT",
    description:
      "Lo que la comunidad AI Builders GT está construyendo con inteligencia artificial en Guatemala.",
  },
  eyebrow: "Hecho en Guatemala, con nombre y apellido",
  heading: "Proyectos",
  lede: "Lo que la comunidad está construyendo con IA en Guatemala.",
  ledeStrong: "Hecho aquí, con nombre y apellido.",
  submitLabel: "Subí tu proyecto",
  filtersLabel: "Filtrar proyectos",
  categoryLabel: "Tema",
  modelLabel: "Modelo",
  all: "Todas",
  helpLabel: "Ayuda",
  seeksHelp: "Buscan ayuda",
  seeks: "Busca:",
  allModels: "Todos",
  empty: "Todavía no hay proyectos publicados.",
  emptyBody: "Subí lo que construiste con IA y abrí la lista, con tu nombre.",
  emptyFiltered: "Todavía nadie ha mandado algo de esto.",
  emptyCta: "Subí el tuyo",
  midHeading: "¿Construiste algo con IA?",
  midLede:
    "Repo, demo, video o nota de prensa: lo que tengás. Entrás con tu cuenta y lo subís; el primero lo revisamos antes de publicarlo. Los proyectos de aquí pueden llegar a Builders en Vivo los martes.",
  detail: {
    back: "Proyectos",
    problem: "El problema",
    inAction: "En acción",
    madeWith: "Con qué está hecho",
    who: "Quién lo hizo",
    stage: "Etapa",
    category: "Temas",
    model: "Modelo",
    stack: "Stack",
    links: "Links",
    repo: "Repo",
    demo: "Demo",
    video: "Video",
    press: "Nota de prensa",
    edition: "Salió de",
    edit: "Editar",
    seeksHeading: "busca",
    seeksLede: "Si podés echar una mano, buscá a alguien del equipo en su perfil.",
  },
  builder: {
    eyebrow: "Builder",
    projectsOf: "Proyectos de",
    topics: "Temas",
    books: "Libros que recomienda",
    buyIn: (store: string) => `Conseguilo en ${store}`,
    trail: "Su paso por la comunidad",
    watchTalk: "Ver charla",
    midHeading: "¿Y vos qué estás construyendo?",
    midLede: "Entrá con Google, GitHub o un enlace a tu correo, armá tu perfil y subí lo tuyo. Sin contraseñas.",
  },
}
