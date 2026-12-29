// Copy de /privacidad y /condiciones, y los enlaces legales del pie y de /entrar.
// Sin imports a propósito: se prueba con `npm test` (Node sin bundler).
// Antes de cambiar algo, revisá que siga siendo cierto en el código y en las
// migraciones (supabase/migrations), y actualizá LEGAL_UPDATED.

/* ---------- Rutas, fecha y contacto ---------- */

export const PRIVACY_PATH = "/privacidad"
export const TERMS_PATH = "/condiciones"
export const PROFILE_PATH = "/perfil"

/** Fecha visible en las dos páginas. */
export const LEGAL_UPDATED = "28 de diciembre de 2026"
/** La misma fecha, para el sitemap. */
export const LEGAL_UPDATED_ISO = "2026-12-28"

export const LEGAL_CONTACT_EMAIL = "aibuildersgt@gmail.com"
const MAILTO = `mailto:${LEGAL_CONTACT_EMAIL}`

/* ---------- Tipos ---------- */

export type LegalLink = { text: string; href: string }
/** Un pedazo de texto: texto plano o un enlace. */
export type LegalInline = string | LegalLink
export type LegalListItem = { term?: string; parts: LegalInline[] }
export type LegalBlock =
  | { type: "p"; parts: LegalInline[] }
  | { type: "ul"; items: LegalListItem[] }
export type LegalSection = { id: string; heading: string; blocks: LegalBlock[] }
/** Resumen al inicio. No reemplaza el texto: cada punto tiene que estar dicho en `sections`. */
export type LegalSummaryGroup = { heading: string; points: string[] }
export type LegalDoc = {
  path: string
  /** <title> de la página. */
  metaTitle: string
  description: string
  title: string
  lede: string
  summary: LegalSummaryGroup[]
  sections: LegalSection[]
}

const p = (...parts: LegalInline[]): LegalBlock => ({ type: "p", parts })
const ul = (...items: LegalListItem[]): LegalBlock => ({ type: "ul", items })
const item = (term: string | undefined, ...parts: LegalInline[]): LegalListItem =>
  term ? { term, parts } : { parts }
const link = (text: string, href: string): LegalLink => ({ text, href })
const email = link(LEGAL_CONTACT_EMAIL, MAILTO)

/* ---------- Textos compartidos ---------- */

export const LEGAL_LABELS = {
  updated: "Última actualización:",
  toc: "En esta página",
  docs: "Páginas legales",
  summary: "En corto",
  summaryNote: "Esto es un resumen. Lo que vale es el texto completo de abajo.",
  privacyShort: "Privacidad",
  termsShort: "Condiciones",
  privacyLong: "Política de privacidad",
  termsLong: "Condiciones de uso",
}

/** Enlaces legales del pie de página (todos los pies del sitio). */
export const LEGAL_LINKS: LegalLink[] = [
  { text: LEGAL_LABELS.privacyShort, href: PRIVACY_PATH },
  { text: LEGAL_LABELS.termsShort, href: TERMS_PATH },
]

/** Línea bajo las opciones para entrar en /entrar. */
export const SIGN_IN_NOTICE: LegalInline[] = [
  "Al entrar aceptás las ",
  link(LEGAL_LABELS.termsLong, TERMS_PATH),
  " y la ",
  link(LEGAL_LABELS.privacyLong, PRIVACY_PATH),
  ".",
]

/* ---------- Política de privacidad ---------- */

export const PRIVACY_SECTION_IDS = [
  "quienes-somos",
  "datos",
  "uso",
  "publico",
  "google-github",
  "compartir",
  "cookies",
  "conservacion",
  "derechos",
  "seguridad",
  "edad",
  "cambios",
  "contacto",
] as const

export const GOOGLE_USER_DATA_POLICY_URL = "https://developers.google.com/terms/api-services-user-data-policy"

export const privacyDoc: LegalDoc = {
  path: PRIVACY_PATH,
  metaTitle: "Política de privacidad · AI Builders GT",
  description:
    "Qué datos guarda AI Builders GT, para qué los usa, qué es público y cómo podés ver, corregir o borrar los tuyos.",
  title: "Política de privacidad",
  lede: "Qué guardamos, para qué, quién lo ve y qué podés hacer con tus datos. Sin letra pequeña.",
  summary: [
    {
      heading: "Lo ve cualquiera",
      points: ["Tu perfil publicado", "Tus proyectos publicados", "Tus comentarios y reacciones en proyectos", "Tu paso por la comunidad, como las charlas que diste"],
    },
    {
      heading: "No sale en público",
      points: ["Tu correo y tus contactos", "Tus propuestas de charla", "Tus proyectos en revisión"],
    },
    {
      heading: "Lo que no hacemos",
      points: ["Vender tus datos", "Mostrar anuncios", "Entrenar modelos de inteligencia artificial con tus datos"],
    },
  ],
  sections: [
    {
      id: "quienes-somos",
      heading: "Quiénes somos",
      blocks: [
        p(
          "Este sitio, aibuildersgt.com, es de AI Builders GT, una comunidad organizada por Eswin Poroj en Guatemala. Acá te contamos qué datos tuyos guardamos, para qué los usamos y qué podés hacer con ellos.",
        ),
        p("Si algo no queda claro, escribinos a ", email, "."),
      ],
    },
    {
      id: "datos",
      heading: "Qué datos guardamos",
      blocks: [
        p("Solo lo que necesitamos para que la red funcione. Depende de lo que hagás en el sitio:"),
        ul(
          item(
            "Tu cuenta.",
            "Tu correo. Si entrás con Google o GitHub, también tu nombre y tu foto de esa cuenta; si entrás con un enlace a tu correo, solo el correo. No hay contraseñas: se entra con Google, con GitHub o con un enlace que te llega al correo, así que nunca guardamos una.",
          ),
          item(
            "Tu perfil.",
            "Usuario, nombre, la línea de qué estás construyendo, tu presentación, departamento, los temas que te interesan, los libros que te marcaron, tus links (GitHub, LinkedIn, sitio web) y tu foto. También los contactos que elegís compartir cuando ofrecés o recibís una mano (correo, WhatsApp o LinkedIn) y tus preferencias de avisos por correo.",
          ),
          item(
            "Tus proyectos.",
            "Título, descripción (qué hace, qué problema resuelve y para quién), etapa, temas, modelos y herramientas, portada, links, equipo y lo que el proyecto busca.",
          ),
          item(
            "Tus reacciones y comentarios.",
            "Si en un proyecto marcás Lo probé o Lo usaría, comentás, respondés u ofrecés tu mano, lo guardamos con tu perfil y la fecha. Si reportás un comentario, guardamos el reporte y el motivo que escribiste.",
          ),
          item(
            "Formularios.",
            "Si proponés una charla: tu nombre, rol, presentación, foto, links, un contacto, el tema y las fechas que te quedan bien. Si registraste un equipo para un hackathon: el nombre del equipo, los nombres de quienes lo forman y un contacto.",
          ),
          item(
            "Seguridad.",
            "Para frenar el spam, en algunos formularios guardamos una huella cifrada (un hash) de tu dirección IP, que no permite saber cuál es. Tu IP tal cual no la guardamos nosotros.",
          ),
        ),
        p(
          "Algunos perfiles de speakers y builders los armamos nosotros con lo que la persona ya había compartido en una charla o en un evento de la comunidad. Si es el tuyo, escribinos y te ayudamos a quedártelo, cambiarlo o borrarlo.",
        ),
      ],
    },
    {
      id: "uso",
      heading: "Para qué los usamos",
      blocks: [
        ul(
          item(undefined, "Mostrar tu perfil y tus proyectos en el sitio: en la lista de builders, en la portada y en las páginas de cada proyecto."),
          item(
            undefined,
            "Mandarte los correos que tienen que ver con lo que hacés: el enlace para entrar, las invitaciones a un equipo, el aviso cuando tu proyecto se publica, el aviso cuando alguien te echa la mano y un resumen de los comentarios nuevos en tus proyectos (como mucho uno al día). Las invitaciones, las manos y los comentarios los podés apagar en ",
            link("tu perfil", PROFILE_PATH),
            ".",
          ),
          item(
            undefined,
            "Organizar charlas y eventos: revisar propuestas y coordinar con speakers y equipos. Si aceptamos tu charla, usamos tu nombre, rol, foto y presentación para anunciarla, y la grabación se publica en YouTube (eso lo aceptás en el formulario).",
          ),
          item(undefined, "Revisar proyectos antes de publicarlos, revisar los reportes, moderar y frenar el spam y los abusos."),
        ),
        p("No mostramos anuncios, no vendemos tus datos y no los usamos para entrenar modelos de inteligencia artificial."),
      ],
    },
    {
      id: "publico",
      heading: "Qué es público",
      blocks: [
        ul(
          item(
            undefined,
            "Tu perfil publicado (foto, nombre, usuario, línea, presentación, departamento, temas, libros y links) y los proyectos publicados los puede ver cualquiera, también los buscadores. En tu perfil también sale tu paso por la comunidad, como las charlas que diste o los proyectos que publicaste.",
          ),
          item(
            undefined,
            "Tus reacciones y comentarios en proyectos publicados los puede ver cualquiera, con tu nombre y tu foto. Cuando ofrecés tu mano, tu mensaje también es público.",
          ),
          item(
            undefined,
            "Tu correo y tus contactos no salen en público. Los que marcás para compartir solo se los pasamos al equipo del proyecto, por correo, cuando le ofrecés tu mano.",
          ),
          item(undefined, "Los reportes son privados: solo los ve quien organiza la comunidad."),
          item(undefined, "Un proyecto en revisión solo lo ve su equipo, y quienes organizamos la comunidad para revisarlo."),
          item(undefined, "Las propuestas de charla son privadas. Si la aceptamos, lo que se publica es el anuncio de la charla."),
          item(undefined, "En los hackathons, el nombre de tu equipo y cuántas personas lo forman salen en la lista pública de equipos."),
        ),
      ],
    },
    {
      id: "google-github",
      heading: "Si entrás con Google o GitHub",
      blocks: [
        p(
          "Cuando elegís entrar con Google o GitHub, recibimos solo tu correo, tu nombre y tu foto de perfil. Los usamos únicamente para crear tu cuenta y reconocerte cuando volvés.",
        ),
        p(
          "No pedimos acceso a nada más: no leemos tu Gmail, tu Drive, tus contactos, tu calendario ni tus repositorios. Tampoco compartimos esos datos con nadie fuera de los servicios que listamos en ",
          link("Con quién compartimos datos", "#compartir"),
          ".",
        ),
        p(
          "El uso y la transferencia a cualquier otra app que AI Builders GT hace de la información recibida de las APIs de Google se ajustan a la ",
          link("Política de Datos del Usuario de los Servicios de API de Google", GOOGLE_USER_DATA_POLICY_URL),
          " (Google API Services User Data Policy), incluidos los requisitos de Uso Limitado.",
        ),
        p("Podés quitarle el acceso a AI Builders GT cuando querás desde la configuración de tu cuenta de Google o de GitHub."),
      ],
    },
    {
      id: "compartir",
      heading: "Con quién compartimos datos",
      blocks: [
        p("No vendemos ni alquilamos tus datos. Para que el sitio funcione usamos estos servicios, que los procesan por nosotros:"),
        ul(
          item("Supabase:", "base de datos, cuentas y archivos (fotos y portadas). ", link("Su política de privacidad", "https://supabase.com/privacy"), "."),
          item(
            "Vercel:",
            "aloja el sitio y lo entrega a tu navegador. También cuenta las visitas con Vercel Web Analytics: qué páginas se ven, desde qué página llegaste, tu país y el tipo de dispositivo y navegador, todo en conjunto, sin cookies y sin saber quién sos. ",
            link("Su política de privacidad", "https://vercel.com/legal/privacy-policy"),
            ".",
          ),
          item("Resend:", "manda los correos del sitio. ", link("Su política de privacidad", "https://resend.com/legal/privacy-policy"), "."),
          item(
            "Google y GitHub:",
            "solo si entrás con ellos, para confirmar quién sos (ver arriba).",
          ),
          item(
            "YouTube y Google Maps:",
            "las miniaturas de las grabaciones vienen de YouTube, y el video (desde youtube-nocookie.com) solo se carga cuando le das play. En las páginas de eventos, el mapa del lugar viene de Google Maps. ",
            link("La política de privacidad de Google", "https://policies.google.com/privacy"),
            ".",
          ),
          item(
            "Open Library:",
            "las portadas de los libros que recomienda cada builder vienen de Open Library. Si el libro no tiene ISBN, nuestro servidor busca la portada por título y autor, sin datos de tu cuenta. Tu navegador después pide la imagen directamente. ",
            link("Los términos del Internet Archive", "https://archive.org/about/terms"),
            ".",
          ),
          item(
            "Luma:",
            "ahí publicamos el calendario de charlas y eventos. Cuando te inscribís a uno, lo hacés en Luma y aplica su política. ",
            link("La política de privacidad de Luma", "https://luma.com/privacy"),
            ".",
          ),
        ),
        p("Estos servicios pueden procesar los datos fuera de Guatemala, por ejemplo en Estados Unidos."),
        p("Fuera de eso, solo compartiríamos datos si una ley o una autoridad competente nos lo exige."),
      ],
    },
    {
      id: "cookies",
      heading: "Cookies",
      blocks: [
        p(
          "Usamos solo las cookies necesarias para mantener tu sesión abierta cuando entrás (y, en los hackathons, la del panel del jurado). No usamos cookies de publicidad ni de analítica. Para saber cuántas visitas tiene cada página usamos Vercel Web Analytics, que funciona sin cookies y no te sigue de un sitio a otro.",
        ),
        p("Si reproducís un video de YouTube o usás un mapa de Google, Google puede usar sus propias cookies según su política."),
      ],
    },
    {
      id: "conservacion",
      heading: "Cuánto tiempo los guardamos",
      blocks: [
        ul(
          item(undefined, "Tu cuenta y tu perfil se quedan mientras tengás la cuenta."),
          item(
            undefined,
            "Si borrás tu cuenta desde ",
            link("tu perfil", PROFILE_PATH),
            " («Borrar mi cuenta»), borramos tu perfil, tu foto, tus contactos, tus reacciones y tu usuario.",
          ),
          item(
            undefined,
            "Tus comentarios se quedan en la conversación para que se entienda lo que pasó, pero sin tu nombre ni tu foto: salen como «Cuenta eliminada». Si querés que borremos alguno, escribinos.",
          ),
          item(
            undefined,
            "Tus proyectos: si en el equipo queda alguien más, el proyecto sigue visible y su portada se queda, porque es del proyecto. Si eras la única persona del equipo, el proyecto queda oculto y nadie lo ve; si querés que lo borremos del todo, escribinos.",
          ),
          item(
            undefined,
            "Lo que mandaste en un formulario (una propuesta de charla o un registro de hackathon) lo guardamos mientras lo necesitemos para organizar el evento. Si querés que lo borremos antes, escribinos.",
          ),
          item(undefined, "Los correos que ya te mandamos se quedan en tu bandeja de entrada; esos no los podemos borrar nosotros."),
        ),
      ],
    },
    {
      id: "derechos",
      heading: "Tus derechos",
      blocks: [
        p("Podés ver, corregir y borrar tus datos cuando querás desde ", link("tu perfil", PROFILE_PATH), "."),
        p(
          "Para lo que no podás hacer ahí (pedir una copia de tus datos, borrar una propuesta de charla o cualquier otra cosa), escribinos a ",
          email,
          ". Te respondemos en un plazo razonable, normalmente menos de 15 días.",
        ),
      ],
    },
    {
      id: "seguridad",
      heading: "Seguridad",
      blocks: [
        p(
          "Cuidamos tus datos con medidas razonables: controles de acceso en la base de datos (cada persona solo puede cambiar lo suyo), conexiones cifradas y los datos sensibles, como tus contactos y lo que mandás en los formularios, guardados aparte y sin acceso público.",
        ),
        p("Ningún sistema es perfecto. Si pasa algo que afecte tus datos, te avisamos."),
      ],
    },
    {
      id: "edad",
      heading: "Edad mínima",
      blocks: [
        p(
          "Para tener cuenta tenés que tener al menos 13 años. Si tenés entre 13 y 17, necesitás el permiso de tu mamá, papá o encargado.",
        ),
        p("Si creés que una persona menor de 13 años nos dio sus datos, escribinos y los borramos."),
      ],
    },
    {
      id: "cambios",
      heading: "Cambios a esta política",
      blocks: [
        p(
          "Si cambiamos esta política, actualizamos la fecha de arriba. Si el cambio es importante, también te avisamos por correo o en el sitio.",
        ),
      ],
    },
    {
      id: "contacto",
      heading: "Contacto",
      blocks: [p("Para cualquier pregunta sobre tus datos, escribinos a ", email, ".")],
    },
  ],
}

/* ---------- Condiciones de uso ---------- */

export const TERMS_SECTION_IDS = [
  "que-es",
  "cuenta",
  "tu-contenido",
  "reglas",
  "moderacion",
  "enlaces",
  "garantias",
  "cambios",
  "ley",
  "contacto",
] as const

export const termsDoc: LegalDoc = {
  path: TERMS_PATH,
  metaTitle: "Condiciones de uso · AI Builders GT",
  description:
    "Las reglas para usar aibuildersgt.com: tu cuenta, tu contenido, lo que no se vale y cómo moderamos la red de builders.",
  title: "Condiciones de uso",
  lede: "Lo que aceptás al usar el sitio, en pocas palabras. Lo que subís sigue siendo tuyo.",
  summary: [
    {
      heading: "Lo tuyo es tuyo",
      points: ["Tu perfil, proyectos, fotos y textos siguen siendo tuyos", "Los mostramos en el sitio y en nuestros canales, siempre con tu crédito"],
    },
    {
      heading: "Lo que te pedimos",
      points: ["Una cuenta por persona, con datos reales", "Tener al menos 13 años, y permiso si tenés entre 13 y 17", "Subir solo lo que tenés derecho a publicar"],
    },
    {
      heading: "Lo que no se vale",
      points: ["Hacerte pasar por otra persona", "Spam, estafas y cuentas falsas", "Acoso, odio o amenazas"],
    },
  ],
  sections: [
    {
      id: "que-es",
      heading: "Qué es AI Builders GT",
      blocks: [
        p(
          "AI Builders GT es una comunidad gratuita para mostrar lo que la gente construye con inteligencia artificial en Guatemala: perfiles de builders, proyectos, charlas y eventos. La organiza Eswin Poroj.",
        ),
        p(
          "No es una tienda ni un mercado: no vendemos nada ni cobramos comisiones. Si dos builders se ponen de acuerdo en algo (un trabajo, una colaboración, una venta), ese acuerdo es entre ellos.",
        ),
        p("Al usar el sitio aceptás estas condiciones y nuestra ", link(LEGAL_LABELS.privacyLong, PRIVACY_PATH), "."),
      ],
    },
    {
      id: "cuenta",
      heading: "Tu cuenta",
      blocks: [
        ul(
          item(undefined, "Una cuenta por persona, con datos reales. No se vale crear cuentas a nombre de otra persona."),
          item(
            undefined,
            "Sos responsable de lo que se haga con tu cuenta. Cuidá el acceso a tu correo y a tus cuentas de Google o GitHub, que es con lo que entrás.",
          ),
          item(
            undefined,
            "Tenés que tener al menos 13 años. Si tenés entre 13 y 17, necesitás el permiso de tu mamá, papá o encargado.",
          ),
        ),
      ],
    },
    {
      id: "tu-contenido",
      heading: "Tu contenido",
      blocks: [
        p("Lo que subís (tu perfil, tus proyectos, tus comentarios, fotos, textos y links) sigue siendo tuyo."),
        p(
          "Al publicarlo, le das a AI Builders GT un permiso gratuito y no exclusivo para mostrarlo en el sitio y compartirlo en los canales de la comunidad, como nuestras redes y Builders en Vivo, siempre dándote el crédito.",
        ),
        p(
          "Ese permiso termina cuando lo borrás. Lo que ya se compartió antes en publicaciones o grabaciones puede seguir ahí.",
        ),
        p(
          "Al subir algo confirmás que tenés derecho a publicarlo: si sale otra persona en una foto, que te dio permiso; y si sumás gente a tu equipo, que está de acuerdo en aparecer.",
        ),
      ],
    },
    {
      id: "reglas",
      heading: "Lo que no se vale",
      blocks: [
        ul(
          item(undefined, "Hacerte pasar por otra persona o por una organización."),
          item(undefined, "Spam, cuentas falsas o publicidad engañosa."),
          item(undefined, "Contenido ilegal."),
          item(undefined, "Discursos de odio, discriminación, acoso o amenazas."),
          item(undefined, "Contenido sexual."),
          item(undefined, "Subir contenido de otras personas sin su permiso: fotos, textos, código o marcas."),
          item(undefined, "Links a malware, phishing o estafas."),
          item(undefined, "Sacar datos personales de otras personas del sitio de forma automática (scraping) o usarlos para escribirles sin que lo pidan."),
          item(undefined, "Intentar romper el sitio o entrar a donde no tenés acceso."),
        ),
      ],
    },
    {
      id: "moderacion",
      heading: "Moderación",
      blocks: [
        p("El primer proyecto de cada persona lo revisamos antes de publicarlo."),
        p(
          "Los comentarios se publican al momento. Cualquier persona con cuenta puede reportar un comentario, y el equipo de un proyecto puede ocultar los de su proyecto. Para frenar el spam hay un límite de comentarios y de manos ofrecidas por hora.",
        ),
        p(
          "Podemos ocultar contenido o cuentas que rompan estas reglas o el espíritu de la comunidad. Si no estás de acuerdo con una decisión, escribinos a ",
          email,
          " y la revisamos.",
        ),
      ],
    },
    {
      id: "enlaces",
      heading: "Enlaces a otros sitios",
      blocks: [
        p(
          "Los perfiles y proyectos tienen links a otros sitios. Cada link es responsabilidad de quien lo publica: nosotros no controlamos esos sitios ni respondemos por lo que pase en ellos.",
        ),
      ],
    },
    {
      id: "garantias",
      heading: "Sin garantías",
      blocks: [
        p(
          "El sitio se ofrece «tal cual» y gratis. Puede cambiar, tener fallas o dejar de funcionar, y no te prometemos que siempre esté disponible.",
        ),
        p(
          "En la medida en que la ley lo permita, AI Builders GT no responde por daños indirectos que vengan del uso del sitio, ni por lo que otras personas publiquen o acuerden entre ellas.",
        ),
      ],
    },
    {
      id: "cambios",
      heading: "Cambios a estas condiciones",
      blocks: [
        p(
          "Si cambiamos estas condiciones, actualizamos la fecha de arriba. Si el cambio es importante, también te avisamos por correo o en el sitio. Si seguís usando el sitio después, aceptás las condiciones nuevas.",
        ),
      ],
    },
    {
      id: "ley",
      heading: "Ley aplicable",
      blocks: [p("Estas condiciones se rigen por las leyes de la República de Guatemala.")],
    },
    {
      id: "contacto",
      heading: "Contacto",
      blocks: [p("Para cualquier pregunta sobre estas condiciones, escribinos a ", email, ".")],
    },
  ],
}
