"use client"

import { useEffect, useRef, useState } from "react"

type Props = { label: string; items: { id: string; heading: string }[] }

/** Alto desde arriba de la ventana donde una sección cuenta como la actual. */
const READING_LINE = 140

/**
 * Índice de las páginas legales. En escritorio queda fijo a la izquierda; en
 * celular es una tira que se desliza. Sin JavaScript siguen siendo anclas.
 */
export function LegalToc({ label, items }: Props) {
  const listRef = useRef<HTMLOListElement>(null)
  const [active, setActive] = useState<string | null>(null)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      let current: string | null = null
      for (const { id } of items) {
        const top = document.getElementById(id)?.getBoundingClientRect().top
        if (top !== undefined && top <= READING_LINE) current = id
      }
      setActive(atEnd ? (items.at(-1)?.id ?? null) : current)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
    }
  }, [items])

  // En la tira del celular, mantiene a la vista la sección actual sin mover la página.
  useEffect(() => {
    const list = listRef.current
    const link = list?.querySelector<HTMLElement>("[aria-current]")
    if (!list || !link || list.scrollWidth <= list.clientWidth) return
    const offset = link.getBoundingClientRect().left - list.getBoundingClientRect().left
    list.scrollTo({ left: list.scrollLeft + offset - (list.clientWidth - link.offsetWidth) / 2 })
  }, [active])

  return (
    <nav className="lg-toc" aria-labelledby="lg-toc-title">
      <h2 id="lg-toc-title" className="lg-toc-title">
        {label}
      </h2>
      <ol ref={listRef}>
        {items.map(({ id, heading }) => (
          <li key={id}>
            <a href={`#${id}`} aria-current={id === active ? "location" : undefined}>
              {heading}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}
