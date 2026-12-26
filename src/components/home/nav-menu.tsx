"use client"

import { usePathname } from "next/navigation"
import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react"

/**
 * Secciones del menú. En escritorio es una fila normal; en celular (home.css)
 * es un panel que abre el botón. Se cierra al elegir, al tocar afuera, al salir
 * con el teclado y con Escape.
 */
export function NavMenu({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  // Guarda en qué página se abrió: al navegar deja de coincidir y queda cerrado.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn !== null && openOn === pathname

  useEffect(() => {
    if (!open) return
    const close = () => setOpenOn(null)
    const onOutside = (event: Event) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) close()
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return
      close()
      buttonRef.current?.focus()
    }
    document.addEventListener("pointerdown", onOutside)
    document.addEventListener("focusin", onOutside)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onOutside)
      document.removeEventListener("focusin", onOutside)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const onNavClick = (event: MouseEvent) => {
    if (event.target instanceof Element && event.target.closest("a")) setOpenOn(null)
  }

  return (
    <div ref={rootRef} className="hm-menu">
      <button
        ref={buttonRef}
        type="button"
        className="hm-menu-button"
        aria-label="Menú"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpenOn(open ? null : pathname)}
      >
        <span aria-hidden="true" />
      </button>
      <nav id={id} aria-label="Secciones" data-open={open || undefined} onClick={onNavClick}>
        {children}
      </nav>
    </div>
  )
}
