import Link from "next/link"

/** Filtros de una cola como links (?estado=…): el actual lleva aria-current. */
export function Filters({ label, options }: { label: string; options: { href: string; label: string; current: boolean }[] }) {
  return (
    <nav aria-label={label}>
      <ul className="ad-filters">
        {options.map((o) => (
          <li key={o.href}>
            <Link href={o.href} aria-current={o.current ? "page" : undefined}>
              {o.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
