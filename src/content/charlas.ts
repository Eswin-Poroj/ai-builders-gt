// Textos de /charlas y /charlas/<fecha>-<tema>.

export const charlasCopy = {
  index: {
    title: "Builders en Vivo",
    seoTitle: "Builders en Vivo: charlas de builders con IA en Guatemala",
    lede: "Cada martes a las 6:00 pm, por Google Meet, alguien de la comunidad cuenta qué construyó con IA, qué le salió mal y qué aprendió.",
    seoDescription:
      "Las charlas de Builders en Vivo, de AI Builders GT: cada martes a las 6:00 pm, builders de Guatemala cuentan qué construyeron con IA. Todas las grabaciones.",
    upcoming: "Próximas",
    past: "Ya pasaron",
    empty: "Todavía no hay charlas publicadas en el calendario.",
    recorded: "Con grabación",
    propose: "Proponer una charla",
    channel: "Canal de YouTube",
  },
  talk: {
    back: "Charlas",
    upcomingPill: "Próxima",
    with: "con",
    where: "En línea por Google Meet, gratis. Te anotás en Luma y te llega el link.",
    register: "Anotarme en Luma",
    watchOn: "Verla en YouTube",
    noRecording: "La grabación todavía no está en YouTube. Mientras tanto, en el canal están las demás.",
    channel: "Ir al canal",
    speakersHeading: (count: number) => (count > 1 ? "Quiénes la dan" : "Quién la da"),
    pastSpeakersHeading: (count: number) => (count > 1 ? "Quiénes la dieron" : "Quién la dio"),
    seeProfile: "Ver su perfil",
    prev: "Charla anterior",
    next: "Siguiente charla",
    all: "Todas las charlas",
    joinHeading: "¿Y vos qué contarías?",
    joinLede: "Si construiste algo con IA, aunque sea chiquito, tu charla le sirve a alguien. Contanos el tema y elegí un martes.",
  },
}
