import type { Metadata } from "next"
import Link from "next/link"
import type { ReactNode } from "react"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { PerfilHeader } from "@/components/perfil/perfil-header"
import { PerfilNav, PerfilShell, type PerfilNavGroup } from "@/components/perfil/perfil-nav"
import { linkList } from "@/lib/builders/links"
import { loadPerfil, type PerfilData } from "@/lib/perfil/load"
import {
  PERFIL_PATH,
  PERFIL_SECTION,
  PERFIL_SECTION_COPY,
  PRIVATE_SECTIONS,
  PUBLIC_SECTIONS,
  perfilSectionPath,
  type PerfilSection,
} from "@/lib/perfil/sections"
import { TOPIC_LABEL } from "@/lib/topics"
import "@/components/auth/bienvenida.css"
import "@/components/auth/perfil.css"
import "@/components/perfil/perfil.css"

export const metadata: Metadata = {
  title: "Mi perfil | AI Builders GT",
  robots: { index: false, follow: false },
}

const clip = (text: string, max = 60) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text)

/** Lo que dice cada fila del índice: el valor de hoy o qué falta. */
function summaryOf(section: PerfilSection, data: PerfilData): { summary: string; missing: boolean } {
  const p = data.profile
  switch (section) {
    case PERFIL_SECTION.datos:
      return p.headline ? { summary: clip(p.headline), missing: false } : { summary: "Contá qué estás construyendo", missing: true }
    case PERFIL_SECTION.presentacion:
      return p.bio ? { summary: clip(p.bio), missing: false } : { summary: "Agregá unas líneas sobre vos", missing: true }
    case PERFIL_SECTION.temas:
      return p.topics.length
        ? { summary: p.topics.map((t) => TOPIC_LABEL[t]).join(", "), missing: false }
        : { summary: "Elegí hasta 3", missing: true }
    case PERFIL_SECTION.libros:
      return p.books.length
        ? { summary: clip(p.books.map((b) => b.title).join(", ")), missing: false }
        : { summary: "Agregá uno", missing: true }
    case PERFIL_SECTION.links: {
      const list = linkList(p.links)
      return list.length
        ? { summary: clip(list.map((l) => l.label).join(", ")), missing: false }
        : { summary: "Agregá tu LinkedIn o GitHub", missing: true }
    }
    case PERFIL_SECTION.contacto: {
      const s = data.settings
      if (!s) return { summary: "Correo, WhatsApp y avisos", missing: false }
      const shared = [s.share_email && "Correo", s.share_whatsapp && "WhatsApp", s.share_linkedin && "LinkedIn"].filter(Boolean)
      return { summary: `Compartís: ${shared.join(", ")}`, missing: false }
    }
    case PERFIL_SECTION.cuenta:
      return { summary: "Salir o borrar tu cuenta", missing: false }
  }
}

function navGroups(data: PerfilData): PerfilNavGroup[] {
  const row = (section: PerfilSection) => ({
    href: perfilSectionPath(section),
    title: PERFIL_SECTION_COPY[section].title,
    ...summaryOf(section, data),
  })
  return [
    { title: "Lo que ve la comunidad", rows: PUBLIC_SECTIONS.map(row) },
    { title: "Solo lo ves vos", rows: PRIVATE_SECTIONS.map(row) },
  ]
}

function Unavailable() {
  return (
    <main className="bv-main bv-center">
      <div className="bv-card bv-card-narrow">
        <h1 className="hm-serif bv-title">No pudimos abrir tu perfil</h1>
        <p className="bv-lede">Algo falló de nuestro lado. Probá de nuevo en un momento.</p>
        <Link href={PERFIL_PATH} className="hm-btn hm-btn-mint">
          Reintentar
        </Link>
      </div>
    </main>
  )
}

export default async function PerfilLayout({ children }: { children: ReactNode }) {
  const data = await loadPerfil()
  return (
    <div className="bv">
      <HomeNav base="/" />
      {data ? (
        <PerfilShell
          aside={
            <>
              <PerfilHeader
                name={data.profile.name}
                handle={data.profile.handle}
                avatarUrl={data.profile.avatarUrl}
                checklist={data.checklist}
              />
              <PerfilNav groups={navGroups(data)} />
            </>
          }
        >
          {children}
        </PerfilShell>
      ) : (
        <Unavailable />
      )}
      <HomeFooter base="/" />
    </div>
  )
}
