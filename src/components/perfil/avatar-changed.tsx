"use client"

import { useEffect } from "react"
import { AVATAR_CHANGED_EVENT } from "@/lib/builders/avatar"

/** Avisa al botón de cuenta del encabezado que vuelva a pedir la foto. */
export function AvatarChanged() {
  useEffect(() => {
    window.dispatchEvent(new Event(AVATAR_CHANGED_EVENT))
  }, [])
  return null
}
