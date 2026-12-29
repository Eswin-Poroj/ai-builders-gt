import Script from "next/script"

/**
 * Vercel Web Analytics sin el paquete npm: el script que sirve Vercel en
 * /_vercel/insights cuenta visitas sin cookies y sigue los cambios de página
 * del navegador. Solo en producción, para que los previews no cuenten.
 * Hay que activarlo en Vercel → Analytics; sin eso el script responde 404 y no pasa nada.
 * Lo que mide está en la política de privacidad (src/content/legal.ts).
 */
export function WebAnalytics() {
  if (process.env.VERCEL_ENV !== "production") return null
  return (
    <>
      <Script id="vercel-analytics-queue" strategy="afterInteractive">
        {"window.va=window.va||function(){(window.vaq=window.vaq||[]).push(arguments)}"}
      </Script>
      <Script src="/_vercel/insights/script.js" strategy="afterInteractive" />
    </>
  )
}
