"use client"

import { useState } from "react"
import { COUNTRY_OPTIONS, joinWhatsapp, splitWhatsapp } from "@/lib/builders/whatsapp"

/**
 * País + número local. Devuelve con `onChange` el número completo como se
 * guarda ("+502 55555555"), o "" si el número está vacío. Si alguien pega el
 * número con "+código", se separa solo.
 */
export function WhatsappField({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  invalid?: boolean
}) {
  const [initial] = useState(() => splitWhatsapp(value))
  const [iso, setIso] = useState(initial.iso)
  const [local, setLocal] = useState(initial.local)

  function changeCountry(next: string) {
    setIso(next)
    onChange(joinWhatsapp(next, local))
  }

  function changeNumber(raw: string) {
    if (raw.trim().startsWith("+")) {
      const parts = splitWhatsapp(raw)
      setIso(parts.iso)
      setLocal(parts.local)
      onChange(joinWhatsapp(parts.iso, parts.local))
      return
    }
    setLocal(raw)
    onChange(joinWhatsapp(iso, raw))
  }

  return (
    <div className="bv-phone">
      <select
        id={`${id}-country`}
        className="bv-sub"
        aria-label="País de tu número de WhatsApp"
        value={iso}
        onChange={(e) => changeCountry(e.target.value)}
      >
        {COUNTRY_OPTIONS.map((c) => (
          <option key={c.iso} value={c.iso}>
            {c.name} (+{c.dial})
          </option>
        ))}
      </select>
      <input
        id={id}
        className="bv-sub"
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        aria-label="Tu número de WhatsApp, sin el código del país"
        placeholder="5555 5555"
        value={local}
        onChange={(e) => changeNumber(e.target.value)}
        aria-invalid={invalid ? true : undefined}
      />
    </div>
  )
}
