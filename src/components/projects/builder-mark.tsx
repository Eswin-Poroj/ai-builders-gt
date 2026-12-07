import { cn } from "@/lib/cn"

type Props = {
  name: string
  avatarUrl?: string | null
  size?: "sm" | "md" | "lg"
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("")
}

/** Foto redonda del builder, o sus iniciales si todavía no tiene foto. */
export function BuilderMark({ name, avatarUrl, size = "md" }: Props) {
  return (
    <span className={cn("pr-mark", `pr-mark-${size}`, !avatarUrl && "pr-mark-initials")} aria-hidden="true">
      {avatarUrl ? (
        // Imagen de Supabase Storage: sin optimizador para no configurar hosts remotos.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatarUrl} alt="" loading="lazy" decoding="async" />
      ) : (
        initials(name)
      )}
    </span>
  )
}
