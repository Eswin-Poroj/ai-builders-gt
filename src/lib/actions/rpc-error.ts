// Clasifica los errores de las funciones SQL (private.fail). Sin imports: lo
// corre `npm test`.

/** Los mensajes exactos que lanza `private.fail` (20261210120000_red_entrega_1.sql). */
export const RPC_ERROR = {
  conflict: "CONFLICT",
  rateLimit: "RATE_LIMIT",
  forbidden: "FORBIDDEN",
  validation: "VALIDATION",
} as const

/**
 * SQLSTATE de respaldo cuando el mensaje no es de `private.fail` (por ejemplo,
 * un índice único o un permiso de Postgres). P0001 no está: es el código de
 * cualquier `raise exception` y no dice nada por sí solo.
 */
const SQLSTATE = {
  uniqueViolation: "23505",
  insufficientPrivilege: "42501",
  invalidParameter: "22023",
} as const

export type RpcErrorKind = "conflict" | "rate" | "forbidden" | "validation" | "other"

/** Primero el mensaje de `private.fail`; después el SQLSTATE; si no, "other". */
export function rpcErrorKind(error: { code?: string; message?: string }): RpcErrorKind {
  const message = error.message ?? ""
  if (message.includes(RPC_ERROR.rateLimit)) return "rate"
  if (message.includes(RPC_ERROR.conflict)) return "conflict"
  if (message.includes(RPC_ERROR.forbidden)) return "forbidden"
  if (message.includes(RPC_ERROR.validation)) return "validation"
  if (error.code === SQLSTATE.uniqueViolation) return "conflict"
  if (error.code === SQLSTATE.insufficientPrivilege) return "forbidden"
  if (error.code === SQLSTATE.invalidParameter) return "validation"
  return "other"
}
