import type { MetadataRoute } from "next"
import { SITE_URL } from "@/lib/site"

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      // El panel y las páginas de tu cuenta no tienen nada que buscar.
      { userAgent: "*", allow: "/", disallow: ["/jurados", "/admin", "/perfil"] },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  }
}
