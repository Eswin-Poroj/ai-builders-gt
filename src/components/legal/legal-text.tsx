import Link from "next/link"
import { Fragment } from "react"
import type { LegalInline } from "@/content/legal"

const isExternal = (href: string) => href.startsWith("http")
const isInternalPage = (href: string) => href.startsWith("/")

/** Texto con enlaces del contenido legal: rutas del sitio con Link, externos en otra pestaña. */
export function LegalText({ parts }: { parts: LegalInline[] }) {
  return (
    <>
      {parts.map((part, i) => {
        if (typeof part === "string") return <Fragment key={i}>{part}</Fragment>
        if (isInternalPage(part.href)) {
          return (
            <Link key={i} href={part.href}>
              {part.text}
            </Link>
          )
        }
        return isExternal(part.href) ? (
          <a key={i} href={part.href} target="_blank" rel="noreferrer">
            {part.text}
          </a>
        ) : (
          <a key={i} href={part.href}>
            {part.text}
          </a>
        )
      })}
    </>
  )
}
