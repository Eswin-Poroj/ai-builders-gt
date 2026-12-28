// Rutas del panel. Sin imports: las usan páginas, acciones y pruebas.
export const ADMIN_PATH = "/admin"
export const ADMIN_PROJECTS_PATH = "/admin/proyectos"
export const ADMIN_TALKS_PATH = "/admin/charlas"
export const ADMIN_REPORTS_PATH = "/admin/reportes"
export const ADMIN_MODERATE_PATH = "/admin/moderar"
export const ADMIN_HISTORY_PATH = "/admin/historial"

/** Parámetro de la cola en escritorio: qué proyecto se está revisando. */
export const ADMIN_SELECTED_PARAM = "p"

/** El campo de cada formulario de las colas que dice qué se decidió. */
export const ADMIN_DECISION_FIELD = "decision"

/** Filtros por parámetro (?estado=) de Charlas y Reportes, y la búsqueda (?q=) de Moderar. */
export const ADMIN_FILTER_PARAM = "estado"
export const ADMIN_QUERY_PARAM = "q"
/** La pestaña de Charlas que muestra los próximos martes (?estado=temporada). */
export const SEASON_FILTER = "temporada"
export const REPORT_FILTER = { open: "abiertos", resolved: "resueltos" } as const
