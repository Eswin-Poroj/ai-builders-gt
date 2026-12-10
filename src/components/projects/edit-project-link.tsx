"use client"

import Link from "next/link"
import { useEffect, useState } from "react"
import { projectEditPath } from "@/lib/projects/constants"

/**
 * "Editar" solo para miembros del proyecto. La página es estática: la sesión se
 * consulta ya montado el cliente y, sin sesión o con error, no se pinta nada.
 */
export function EditProjectLink({ slug, label }: { slug: string; label: string }) {
  const [member, setMember] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    fetch(`/api/proyectos/${encodeURIComponent(slug)}/miembro`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { member?: boolean } | null) => setMember(body?.member === true))
      .catch(() => {})
    return () => controller.abort()
  }, [slug])

  if (!member) return null
  return (
    <Link className="hm-btn pr-edit" href={projectEditPath(slug)} data-cta="proyecto-editar">
      {label}
    </Link>
  )
}
