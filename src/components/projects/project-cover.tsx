import type { ReactNode } from "react"
import { cn } from "@/lib/cn"

type Props = {
  title: string
  slug: string
  coverUrl: string | null
  className?: string
  children?: ReactNode
}

const TONES = ["brand", "teal", "deep"] as const

function toneFor(slug: string) {
  let hash = 0
  for (const char of slug) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return TONES[hash % TONES.length]
}

/** Portada subida por un organizador, o una portada tipográfica con el nombre. Nunca una imagen inventada. */
export function ProjectCover({ title, slug, coverUrl, className, children }: Props) {
  return (
    <div className={cn("project-cover", className)} data-tone={toneFor(slug)}>
      {coverUrl ? (
        // Imagen de Supabase Storage: sin optimizador para no configurar hosts remotos.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="project-cover-img" src={coverUrl} alt="" loading="lazy" decoding="async" />
      ) : (
        <span className="project-cover-mark" aria-hidden="true">
          {title}
        </span>
      )}
      {children}
    </div>
  )
}
