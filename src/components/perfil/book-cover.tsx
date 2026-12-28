"use client"

import { useState } from "react"
import { bookCoverUrl } from "@/lib/builders/books"
import "./book-cover.css"

/**
 * Portada de Open Library: por ISBN, o la que se encontró por título y autor.
 * Si no hay (o Open Library responde 404 con default=false), queda la portada
 * tipográfica con el título.
 */
export function BookCover({ isbn, cover, title, size = "M" }: { isbn?: string; cover?: number; title: string; size?: "S" | "M" }) {
  const [failed, setFailed] = useState<string | null>(null)
  const url = bookCoverUrl({ isbn, cover }, size)
  const show = url && failed !== url
  return (
    <span className={size === "S" ? "pc-cover pc-cover-sm" : "pc-cover"} aria-hidden="true">
      {show ? (
        // eslint-disable-next-line @next/next/no-img-element -- portada externa de Open Library
        <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(url)} />
      ) : (
        <span className="hm-serif pc-cover-title">{title}</span>
      )}
    </span>
  )
}
