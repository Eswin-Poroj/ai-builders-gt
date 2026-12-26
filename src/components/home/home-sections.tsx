import Image from "next/image"
import Link from "next/link"
import { event } from "@/content/event"
import { pastCommunityEvents } from "@/content/events"
import { FAQ, HOME_LINKS, SHOW_PATH } from "@/content/home"
import { LEGAL_LINKS } from "@/content/legal"
import { AccountButton } from "@/components/home/account-button"
import { NavMenu } from "@/components/home/nav-menu"

/** En la home los links son anclas; en las demás páginas (base "/") llevan a la home. */
export function HomeNav({ base = "" }: { base?: "" | "/" }) {
  return (
    <header className="hm-nav-wrap">
      <div className="hm-nav">
        <Link href="/" className="hm-brand">
          <Image src="/brand/logo-mark-knockout.png" alt="" width={64} height={64} />
          <span className="hm-serif">AI Builders GT</span>
        </Link>
        {/* En celular «Unite» queda fuera del menú, siempre a la vista. */}
        <a href={`${base}#grupo`} className="hm-nav-cta hm-nav-cta-bar">
          Unite
        </a>
        <NavMenu>
          <a href={`${base}#builders`}>Builders</a>
          <a href={`${base}#charlas`}>Charlas</a>
          <a href={`${base}#eventos-pasados`}>Eventos</a>
          <a href={`${base}#grupo`} className="hm-nav-cta">
            Unite
          </a>
          <AccountButton />
        </NavMenu>
      </div>
    </header>
  )
}

export function Paths() {
  return (
    <section className="hm-paths" aria-labelledby="hm-paths-title">
      <div className="hm-wrap">
        <h2 id="hm-paths-title" className="hm-serif hm-h2">
          ¿Por dónde empezás?
        </h2>
        <div className="hm-paths-grid">
          <a href="#charlas" className="hm-path hm-path-learn">
            <span className="hm-serif hm-path-title">Quiero aprender</span>
            <span>Entrá a un Builders en Vivo o mirá las grabaciones. Gente que ya construye cuenta cómo lo hizo.</span>
            <span className="hm-path-cta">Ver charlas</span>
          </a>
          <Link href={HOME_LINKS.submitProject} className="hm-path hm-path-show">
            <span className="hm-serif hm-path-title">{SHOW_PATH.title}</span>
            <span>{SHOW_PATH.body}</span>
            <span className="hm-path-cta">{SHOW_PATH.cta}</span>
          </Link>
          <Link href={HOME_LINKS.proposeTalk} className="hm-path hm-path-talk">
            <span className="hm-serif hm-path-title">Quiero dar una charla</span>
            <span>Armamos la agenda por temporadas. La Temporada 2 arranca el 5 de enero.</span>
            <span className="hm-path-cta">Proponer una charla</span>
          </Link>
        </div>
      </div>
    </section>
  )
}

export function InPerson() {
  const items = pastCommunityEvents().filter((e) => e.format === "presencial")
  if (items.length === 0) return null
  return (
    <section id="eventos-pasados" className="hm-inperson" aria-labelledby="hm-inperson-title">
      <div className="hm-wrap">
        <h2 id="hm-inperson-title" className="hm-serif hm-h2 hm-h2-sm">
          Lo que hicimos en persona
        </h2>
        <ul className="hm-inperson-list">
          {items.map((e) => {
            const body = (
              <>
                <span className="hm-inperson-date">{e.dateDisplay}</span>
                <span className="hm-serif hm-inperson-title">{e.title}</span>
                {e.topic && <span className="hm-muted">{e.topic}</span>}
                {e.recapHref && <span className="hm-path-cta">Ver el recap</span>}
              </>
            )
            return (
              <li key={e.id}>
                {e.recapHref ? (
                  <Link href={e.recapHref} className="hm-inperson-card">
                    {body}
                  </Link>
                ) : (
                  <div className="hm-inperson-card">{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

export function Faq() {
  return (
    <section className="hm-faq" aria-labelledby="hm-faq-title">
      <div className="hm-wrap hm-faq-grid">
        <h2 id="hm-faq-title" className="hm-serif hm-h2">
          Preguntas que nos hacen
        </h2>
        <div className="hm-faq-list">
          {FAQ.map(([q, a], i) => (
            <details key={q} className="hm-faq-item" open={i === 0}>
              <summary>
                <span>{q}</span>
                <span className="hm-faq-icon" aria-hidden="true">
                  +
                </span>
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}

export function JoinCta({ faces = [] }: { faces?: string[] }) {
  return (
    <section id="grupo" className="hm-join-wrap" aria-labelledby="hm-join-title">
      <div className="hm-join">
        <div>
          <h2 id="hm-join-title" className="hm-serif hm-join-title">
            Todo se anuncia primero en el grupo
          </h2>
          <p>
            Charlas, hackathons, co-works y lo que la gente está construyendo. Antes que en redes, sale en el WhatsApp. Entrar es
            gratis.
          </p>
        </div>
        <div className="hm-join-side">
          {faces.length > 0 && (
            <div className="hm-faces" aria-hidden="true">
              {faces.slice(0, 6).map((src) => (
                <Image key={src} src={src} alt="" width={104} height={104} sizes="52px" unoptimized={src.startsWith("http")} />
              ))}
            </div>
          )}
          <a href={HOME_LINKS.whatsapp} target="_blank" rel="noreferrer" className="hm-btn hm-btn-mint hm-btn-lg">
            Unite a la comunidad
          </a>
        </div>
      </div>
    </section>
  )
}

export function HomeFooter({ base = "" }: { base?: "" | "/" }) {
  return (
    <footer className="hm-footer">
      <span className="hm-serif">AI Builders GT, hecho en Guatemala</span>
      <span className="hm-footer-links">
        <a href={HOME_LINKS.whatsapp} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
        <a href={HOME_LINKS.recordings} target="_blank" rel="noreferrer">
          YouTube
        </a>
        <a href={event.footer.instagramUrl} target="_blank" rel="noreferrer">
          Instagram
        </a>
        <a href={`${base}#eventos-pasados`}>Eventos pasados</a>
        <a href={`mailto:${event.footer.contactEmail}`}>Correo</a>
        {LEGAL_LINKS.map((l) => (
          <Link key={l.href} href={l.href}>
            {l.text}
          </Link>
        ))}
      </span>
    </footer>
  )
}
