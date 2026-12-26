import type { Metadata } from "next"
import Link from "next/link"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { LegalToc } from "@/components/legal/legal-toc"
import { LegalText } from "@/components/legal/legal-text"
import { LEGAL_LABELS, LEGAL_LINKS, LEGAL_UPDATED, LEGAL_UPDATED_ISO, type LegalBlock, type LegalDoc } from "@/content/legal"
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
  // Con término en cada punto («Tu cuenta», «Supabase») se lee mejor como ficha que como viñetas.
  if (block.items.every((item) => item.term)) {
    return (
      <dl className="lg-terms">
        {block.items.map((item) => (
          <div key={item.term}>
            <dt>{item.term?.replace(/[.:]$/, "")}</dt>
            <dd>
              <LegalText parts={item.parts} />
            </dd>
          </div>
        ))}
      </dl>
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
        <header className="hm-wrap lg-head">
          <nav className="lg-docs" aria-label={LEGAL_LABELS.docs}>
            {LEGAL_LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={l.href === doc.path ? "page" : undefined}>
                {l.text}
              </Link>
            ))}
          </nav>
          <h1 id={titleId} className="hm-serif pr-title pr-title-detail">
            {doc.title}
          </h1>
          <p className="pr-lede">{doc.lede}</p>

          <section className="lg-summary" aria-labelledby="legal-summary">
            <h2 id="legal-summary" className="hm-sr">
              {LEGAL_LABELS.summary}
            </h2>
            {doc.summary.map((group) => (
              <div key={group.heading} className="lg-summary-group">
                <h3 className="hm-serif">{group.heading}</h3>
                <ul>
                  {group.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
          <p className="lg-note">
            <span>{LEGAL_LABELS.summaryNote}</span>
            <span>
              {LEGAL_LABELS.updated} <time dateTime={LEGAL_UPDATED_ISO}>{LEGAL_UPDATED}</time>
            </span>
          </p>
        </header>

        <div className="lg-sheet">
          <div className="hm-wrap lg-grid">
            <LegalToc label={LEGAL_LABELS.toc} items={doc.sections.map(({ id, heading }) => ({ id, heading }))} />
            <article className="lg-body" aria-labelledby={titleId}>
              {doc.sections.map((s) => (
                <section key={s.id} id={s.id} aria-labelledby={`${s.id}-titulo`}>
                  <h2 id={`${s.id}-titulo`} className="hm-serif lg-h2">
                    {s.heading}
                  </h2>
                  {s.blocks.map((b, i) => (
                    <Block key={i} block={b} />
                  ))}
                </section>
              ))}
            </article>
          </div>
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
