import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import { ProposeTalkForm } from "@/components/charlas/propose-talk-form"
import { CHARLAS_SEASON } from "@/content/home"
import { dayLabel, openTuesdays } from "@/lib/charlas/feed"
import { getTalks } from "@/lib/charlas/luma-feed"
import { getScheduledDates } from "@/lib/charlas/scheduled-dates"
import { getSpeakerPhotos } from "@/lib/charlas/speaker-photos"
import "@/components/charlas/proponer.css"

export const metadata: Metadata = {
  title: "Proponer una charla | Builders en Vivo",
  description:
    "Contá cómo construiste algo con IA en Builders en Vivo, la charla en línea de AI Builders GT cada martes a las 6:00 pm.",
  alternates: { canonical: "/charlas/proponer" },
}

// Los martes libres salen del calendario de Luma y de los asignados en /admin;
// se recalculan cada hora, o al ponerle fecha a una charla en el panel.
export const revalidate = 3600

export default async function ProponerCharlaPage() {
  const [talks, photos, scheduled] = await Promise.all([getTalks(), getSpeakerPhotos(), getScheduledDates()])
  const tuesdays = openTuesdays(talks, new Date(), CHARLAS_SEASON, 8, scheduled).map((dateKey) => ({ dateKey, ...dayLabel(dateKey) }))
  const faces = Object.entries(photos)

  return (
    <div className="pc">
      <header className="pc-top">
        <Link href="/" className="hm-brand">
          <Image src="/brand/logo-mark-knockout.png" alt="" width={64} height={64} />
          <span className="hm-serif">AI Builders GT</span>
        </Link>
        <Link href="/#charlas" className="pc-back">
          Volver a charlas
        </Link>
      </header>
      <main id="inicio" className="pc-main">
        <aside className="pc-aside">
          <h1 className="hm-serif pc-title">Contá cómo lo construiste</h1>
          <p>
            Builders en Vivo es una charla en línea, cada martes a las 6:00 pm por Google Meet. Gente que ya construye con IA cuenta qué hizo, qué le
            salió mal y qué aprendió.
          </p>
          <ul className="pc-facts">
            <li>Dura entre una hora y hora y media, con preguntas.</li>
            <li>Se graba y se sube al canal de YouTube.</li>
            <li>La Temporada 2 arranca el martes 5 de enero.</li>
          </ul>
          <p className="pc-faces-label">Ya pasaron por aquí</p>
          <div className="pc-faces">
            {faces.map(([slug, src]) => (
              <Image key={slug} src={src} alt="" width={104} height={104} sizes="52px" unoptimized={src.startsWith("http")} />
            ))}
          </div>
        </aside>
        <section className="pc-card" aria-label="Formulario para proponer una charla">
          {tuesdays.length > 0 ? (
            <ProposeTalkForm tuesdays={tuesdays} />
          ) : (
            <p>Por ahora no hay martes libres. Escribinos en el grupo y te avisamos cuando abramos la agenda.</p>
          )}
        </section>
      </main>
    </div>
  )
}
