import type { Metadata } from "next"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { LegalText } from "@/components/legal/legal-text"
import { LEGAL_LABELS, LEGAL_UPDATED, LEGAL_UPDATED_ISO, type LegalBlock, type LegalDoc } from "@/content/legal"
import { projectsMetadata } from "@/lib/projects/seo"
import "@/components/projects/proyectos.css"
import "@/components/legal/legal.css"

/**
 * Metadata de /privacidad y /condiciones. Reusa la común de las páginas de la
 * red, pero estas dos se indexan siempre (Google las revisa para el acceso con
 * Google), aunque /proyectos siga con noindex hasta su lanzamiento.
 */
export function legalMetadata(doc: LegalDoc): Metadata {
  return {
    ...projectsMetadata({ title: doc.metaTitle, description: doc.description, path: doc.path }),
    robots: { index: true, follow: true },
  }
}

function Block({ block }: { block: LegalBlock }) {
  if (block.type === "p") {
    return (
      <p>
        <LegalText parts={block.parts} />
      </p>
    )
  }
  return (
    <ul>
      {block.items.map((item, i) => (
        <li key={i}>
          {item.term ? <strong>{item.term} </strong> : null}
          <LegalText parts={item.parts} />
        </li>
      ))}
    </ul>
  )
}

export function LegalPage({ doc }: { doc: LegalDoc }) {
  const titleId = "legal-title"
  return (
    <div className="pr lg">
      <HomeNav base="/" />
      <main id="inicio">
        <div className="hm-wrap lg-wrap">
          <header className="lg-head">
            <p className="hm-kicker">{doc.kicker}</p>
            <h1 id={titleId} className="hm-serif pr-title pr-title-detail">
              {doc.title}
            </h1>
            <p className="pr-lede">{doc.lede}</p>
            <p className="lg-updated">
              {LEGAL_LABELS.updated} <time dateTime={LEGAL_UPDATED_ISO}>{LEGAL_UPDATED}</time>
            </p>
          </header>

          <nav className="lg-toc" aria-labelledby="lg-toc-title">
            <h2 id="lg-toc-title" className="lg-toc-title">
              {LEGAL_LABELS.toc}
            </h2>
            <ol>
              {doc.sections.map((s) => (
                <li key={s.id}>
                  <a href={`#${s.id}`}>{s.heading}</a>
                </li>
              ))}
            </ol>
          </nav>

          <article className="lg-body" aria-labelledby={titleId}>
            {doc.sections.map((s) => (
              <section key={s.id} aria-labelledby={s.id}>
                <h2 id={s.id} className="hm-serif lg-h2">
                  {s.heading}
                </h2>
                {s.blocks.map((b, i) => (
                  <Block key={i} block={b} />
                ))}
              </section>
            ))}
          </article>
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
