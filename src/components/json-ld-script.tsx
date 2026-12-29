import { jsonLdHtml } from "@/lib/seo/structured-data"

/** Un bloque JSON-LD para Google, con < y > escapados (src/lib/seo/structured-data.ts). */
export function JsonLdScript({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdHtml(data) }} />
}
