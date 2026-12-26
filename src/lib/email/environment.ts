// Sin imports: lo prueba `node --test`.

const PRODUCTION = "production"
const ALLOW_PREVIEW = "1"

/**
 * Los previews de Vercel usan la misma base y el mismo Resend que producción:
 * probar ahí mandaría correos reales a personas reales. Solo se manda en
 * producción, o en un preview con `EMAIL_ALLOW_PREVIEW=1` a propósito.
 */
export function canSendEmail(env: { VERCEL_ENV?: string; EMAIL_ALLOW_PREVIEW?: string }): boolean {
  return env.VERCEL_ENV === PRODUCTION || env.EMAIL_ALLOW_PREVIEW === ALLOW_PREVIEW
}
