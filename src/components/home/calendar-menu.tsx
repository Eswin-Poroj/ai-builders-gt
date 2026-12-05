"use client"

import { useEffect, useId, useRef, useState } from "react"

/** "Agregar a mi calendario": suscripción al iCal público de Luma. */
export function CalendarMenu({ icsUrl }: { icsUrl: string }) {
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState(false)
  const menuId = useId()
  const rootRef = useRef<HTMLDivElement>(null)

  const webcal = icsUrl.replace(/^https:\/\//, "webcal://")
  const links = [
    { label: "Google Calendar", href: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}` },
    { label: "iPhone o Mac", href: webcal },
    {
      label: "Outlook",
      href: `https://outlook.live.com/calendar/0/addfromweb?url=${encodeURIComponent(icsUrl)}&name=${encodeURIComponent("AI Builders GT")}`,
    },
  ]

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("keydown", onKey)
    document.addEventListener("mousedown", onClick)
    return () => {
      document.removeEventListener("keydown", onKey)
      document.removeEventListener("mousedown", onClick)
    }
  }, [open])

  async function copy() {
    try {
      await navigator.clipboard.writeText(icsUrl)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="hm-cal" ref={rootRef}>
      <button
        type="button"
        className="hm-btn hm-btn-mint"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => {
          setOpen(!open)
          setCopied(false)
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2zM5 9h14v11H5zm6 2v3H8v2h3v3h2v-3h3v-2h-3v-3z"
          />
        </svg>
        Agregar a mi calendario
      </button>
      {open && (
        <div id={menuId} className="hm-cal-menu">
          <p className="hm-cal-title">Recibí cada martes en tu calendario</p>
          <p className="hm-cal-note">Te suscribís una vez. Cuando publicamos una charla nueva, aparece sola.</p>
          {links.map((l) => (
            <a key={l.label} href={l.href} target="_blank" rel="noreferrer" className="hm-cal-link">
              {l.label}
              <span aria-hidden="true">+</span>
            </a>
          ))}
          <button type="button" onClick={copy} className="hm-cal-copy">
            {copied ? "Link copiado" : "Copiar link para otra app"}
          </button>
          <span className="hm-sr" aria-live="polite">
            {copied ? "Link copiado" : ""}
          </span>
        </div>
      )}
    </div>
  )
}
