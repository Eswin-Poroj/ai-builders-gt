import { notFound } from "next/navigation"
import { AccountSection } from "@/components/perfil/account-section"
import { BioForm, TopicsForm } from "@/components/perfil/bio-topics-forms"
import { BooksForm } from "@/components/perfil/books-form"
import { ContactForm } from "@/components/perfil/contact-form"
import { IdentityForm } from "@/components/perfil/identity-form"
import { LinksForm } from "@/components/perfil/links-form"
import { SectionFrame } from "@/components/perfil/section-frame"
import { loadPerfil, type PerfilData } from "@/lib/perfil/load"
import { PERFIL_SECTION, PERFIL_SECTION_COPY, isPerfilSection, type PerfilSection } from "@/lib/perfil/sections"

type PageProps = { params: Promise<{ seccion: string }> }

const LEDE: Record<PerfilSection, string> = {
  datos: "Lo primero que ve alguien de vos, en la constelación y en tu página.",
  presentacion: "Dos o tres líneas para que alguien sepa en qué te puede pedir ayuda y en qué vos podés echarle la mano.",
  temas: "Con ellos te encuentran en la constelación de la home.",
  libros: "Hasta 5. Con el ISBN aparece la portada; el enlace de compra es opcional.",
  links: "Dónde más te pueden encontrar. Cada red se revisa con su dirección.",
  contacto: "Esto no sale en tu página: se lo pasamos por correo a quien te ofrece o recibe una mano.",
  cuenta: "",
}

function SectionBody({ section, data }: { section: PerfilSection; data: PerfilData }) {
  const p = data.profile
  switch (section) {
    case PERFIL_SECTION.datos:
      return (
        <IdentityForm
          userId={data.userId}
          initial={{ name: p.name, handle: p.handle, headline: p.headline, location: p.location, avatarUrl: p.avatarUrl }}
        />
      )
    case PERFIL_SECTION.presentacion:
      return <BioForm initial={p.bio} name={p.name} />
    case PERFIL_SECTION.temas:
      return <TopicsForm initial={p.topics} />
    case PERFIL_SECTION.libros:
      return <BooksForm initial={p.books} />
    case PERFIL_SECTION.links:
      return <LinksForm initial={p.links} contactLinkedin={p.links.linkedin ? "" : (data.settings?.linkedin_url ?? "")} />
    case PERFIL_SECTION.contacto: {
      const s = data.settings
      if (!s) {
        return (
          <p className="bv-error" role="alert">
            No pudimos cargar tus contactos y avisos. Recargá la página para intentar de nuevo.
          </p>
        )
      }
      return (
        <ContactForm
          initial={{
            email: data.email,
            whatsapp: s.whatsapp ?? "",
            linkedinUrl: s.linkedin_url ?? "",
            shareEmail: s.share_email,
            shareWhatsapp: s.share_whatsapp,
            shareLinkedin: s.share_linkedin,
            notifyInvites: s.notify_invites,
          }}
        />
      )
    }
    case PERFIL_SECTION.cuenta:
      return <AccountSection />
  }
}

export default async function PerfilSectionPage({ params }: PageProps) {
  const { seccion } = await params
  if (!isPerfilSection(seccion)) notFound()
  const data = await loadPerfil()
  if (!data) return null
  return (
    <SectionFrame title={PERFIL_SECTION_COPY[seccion].title} lede={LEDE[seccion] || undefined}>
      <SectionBody section={seccion} data={data} />
    </SectionFrame>
  )
}
