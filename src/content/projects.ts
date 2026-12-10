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
  submitLabel: "Mandá tu proyecto",
  filtersLabel: "Filtrar proyectos",
  categoryLabel: "Categoría",
  modelLabel: "Modelo",
  all: "Todas",
  allModels: "Todos",
  empty: "Todavía no hay proyectos publicados.",
  emptyBody: "Mandá lo que construiste con IA y abrí la lista, con tu nombre.",
  emptyFiltered: "Todavía nadie ha mandado algo de esto.",
  emptyCta: "Mandá el tuyo",
  midHeading: "¿Construiste algo con IA?",
  midLede:
    "Repo, demo, video o nota de prensa: lo que tengás. Lo revisamos y lo publicamos con tu nombre. Los proyectos de aquí pueden llegar a Builders en Vivo los martes.",
  detail: {
    back: "Proyectos",
    problem: "El problema",
    inAction: "En acción",
    madeWith: "Con qué está hecho",
    who: "Quién lo hizo",
    stage: "Etapa",
    category: "Categoría",
    model: "Modelo",
    stack: "Stack",
    links: "Links",
    repo: "Repo",
    demo: "Demo",
    video: "Video",
    press: "Nota de prensa",
    edition: "Salió de",
  },
  builder: {
    eyebrow: "Builder",
    projectsOf: "Proyectos de",
    midHeading: "¿Y vos qué estás construyendo?",
    midLede: "Tu perfil aparece cuando publicamos tu primer proyecto. Sin cuenta, sin contraseña.",
  },
  form: {
    seoTitle: "Mandá tu proyecto · AI Builders GT",
    eyebrow: "Proyectos",
    heading: "Mandá tu proyecto",
    lede: "Toma unos 5 minutos.",
    ledeStrong: "Lo revisamos antes de publicarlo",
    ledeEnd: "y te avisamos. No necesitás cuenta.",
    projectLegend: "El proyecto",
    teamLegend: "El equipo",
    contactLegend: "Cómo te avisamos",
    privateNote: "Esto es privado. Solo lo ven los organizadores y nunca se publica.",
    consentPublish: "Autorizo que AI Builders GT publique este proyecto.",
    consentTeam: "Las personas que puse en el equipo saben que van a aparecer.",
    addMember: "+ Agregar persona",
    removeMember: "Quitar",
    submit: "Mandar proyecto",
    submitting: "Mandando…",
    successEyebrow: "Recibido",
    successHeading: "Listo, ya lo tenemos",
    successBody:
      "Lo revisamos y te escribimos al contacto que dejaste. Si algo cambia mientras tanto, avisanos en el grupo.",
    successBack: "Volver a proyectos",
  },
}
