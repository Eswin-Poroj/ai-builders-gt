"use client"

import Image from "next/image"
import Link from "next/link"
import { useId, useMemo, useState } from "react"
import { HOME_LINKS } from "@/content/home"
import { MOBILE_LIMIT } from "@/lib/builders/constellation"
import type { Builder } from "@/lib/builders/types"
import { TOPICS, TOPIC_LABEL, type Topic } from "@/lib/topics"

const label = (t: string) => TOPIC_LABEL[t as Topic] ?? t
const firstName = (b: Builder) => b.name.split(" ")[0]

function matchesQuery(b: Builder, q: string) {
  if (!q) return true
  return (
    b.tags.some((t) => {
      const l = label(t).toLowerCase()
      return t.includes(q) || q.includes(t) || l.includes(q) || q.includes(l)
    }) || b.name.toLowerCase().includes(q)
  )
}

/** Hero con buscador y constelación, más la ficha del builder elegido. */
export function BuildersMap({ builders: items, total }: { builders: Builder[]; total: number }) {
  const [query, setQuery] = useState("")
  const [selId, setSelId] = useState(items[0]?.id ?? "")
  const inputId = useId()
  const q = query.trim().toLowerCase()

  const matches = items.filter((b) => matchesQuery(b, q))
  const idx = Math.max(0, items.findIndex((b) => b.id === selId))
  // Con la base vacía no hay ficha: la constelación queda sin estrellas.
  const sel: Builder | undefined = items[idx]
  const go = (d: number) => setSelId(items[(idx + d + items.length) % items.length].id)
  const related = sel ? items.filter((b) => b.id !== sel.id && b.tags.some((t) => sel.tags.includes(t))) : []

  const lines = useMemo(() => {
    const out: { key: string; d: string; lit: boolean; extra: boolean }[] = []
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i]
        const b = items[j]
        if (!a.tags.some((t) => b.tags.includes(t))) continue
        const lit = q
          ? matchesQuery(a, q) && matchesQuery(b, q)
          : a.id === selId || b.id === selId
        const mx = (a.x + b.x) / 2
        const my = (a.y + b.y) / 2
        const k = (i + j) % 2 ? 0.22 : -0.22
        const cx = (mx - (b.y - a.y) * k).toFixed(1)
        const cy = (my + (b.x - a.x) * k).toFixed(1)
        out.push({
          key: `${a.id}-${b.id}`,
          d: `M${a.x} ${a.y} Q${cx} ${cy} ${b.x} ${b.y}`,
          lit,
          extra: i >= MOBILE_LIMIT || j >= MOBILE_LIMIT,
        })
      }
    }
    return out
  }, [items, q, selId])

  const summary = !q
    ? "Tocá una cara para conocer a esa persona."
    : matches.length
      ? `${matches.length === 1 ? "1 persona anda" : `${matches.length} personas andan`} en eso: ${matches.map(firstName).join(", ")}.`
      : "Nadie todavía. Podés ser la primera persona en mandar algo de esto."

  return (
    <>
      <section id="builders" className="hm-hero" aria-labelledby="hm-hero-title">
        <div className="hm-hero-copy">
          <p className="hm-kicker">Comunidad de builders de IA en Guatemala</p>
          <h1 id="hm-hero-title" className="hm-serif hm-hero-title">
            ¿Qué querés construir?
          </h1>
          <p className="hm-hero-lede">Elegí un tema y te mostramos quién en la comunidad ya anda en eso.</p>
          <div className="hm-search">
            <label htmlFor={inputId} className="hm-sr">
              Tema
            </label>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              id={inputId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="robots, agentes, educación…"
              autoComplete="off"
            />
            {query && (
              <button type="button" onClick={() => setQuery("")} aria-label="Borrar" className="hm-search-clear">
                ×
              </button>
            )}
          </div>
          <div className="hm-topics">
            {TOPICS.map((t) => {
              const text = TOPIC_LABEL[t].toLowerCase()
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={q === text}
                  className="hm-chip"
                  onClick={() => setQuery(q === text ? "" : text)}
                >
                  {TOPIC_LABEL[t]}
                </button>
              )
            })}
          </div>
          <p className="hm-summary" aria-live="polite">
            {summary}
          </p>
        </div>

        <div className="hm-sky-wrap">
        <div className="hm-sky">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="hm-sky-lines">
            {lines.map((l) => (
              <path key={l.key} d={l.d} data-lit={l.lit || undefined} data-extra={l.extra || undefined} vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {items.map((b, i) => {
            const dim = !matchesQuery(b, q)
            const glow = (q && !dim) || b.id === selId
            return (
              <button
                key={b.id}
                type="button"
                className="hm-star"
                aria-label={b.name}
                data-rank={i}
                data-extra={i >= MOBILE_LIMIT || undefined}
                aria-pressed={b.id === selId}
                data-dim={dim || undefined}
                data-glow={glow || undefined}
                onClick={() => {
                  setSelId(b.id)
                  // En celular la ficha queda lejos: la traemos a la vista.
                  if (window.matchMedia("(max-width: 720px)").matches) {
                    document.getElementById("ficha")?.scrollIntoView({ behavior: "smooth", block: "start" })
                  }
                }}
                style={{
                  left: `${b.x}%`,
                  top: `${b.y}%`,
                  width: b.size,
                  height: b.size,
                  animationDuration: `${6 + (i % 3)}s`,
                  animationDelay: `${i * 0.5}s`,
                }}
              >
                {b.photo ? (
                  <Image src={b.photo} alt="" width={b.size * 2} height={b.size * 2} sizes={`${b.size}px`} fetchPriority={i < 3 ? "high" : undefined} unoptimized={b.photo.startsWith("http")} />
                ) : (
                  <span className="hm-serif hm-initial" aria-hidden="true">
                    {b.name[0]}
                  </span>
                )}
              </button>
            )
          })}
        </div>
        <Link href="/builders" className="hm-sky-all">
          Ver a todos los builders{total > 0 ? ` (${total})` : ""}
        </Link>
        </div>
      </section>

      <svg className="hm-wave" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0,60 C240,10 480,90 760,48 C1040,6 1240,70 1440,30 L1440,90 L0,90 Z" />
      </svg>

      {sel && (
      <section id="ficha" className="hm-dossier" aria-label="Ficha del builder">
        <div className="hm-wrap hm-dossier-grid">
          <div className="hm-dossier-face">
            {sel.photo ? (
              <Image src={sel.photo} alt="" width={440} height={440} sizes="220px" className="hm-dossier-photo" unoptimized={sel.photo.startsWith("http")} />
            ) : (
              <span className="hm-serif hm-dossier-photo hm-initial" aria-hidden="true">
                {sel.name[0]}
              </span>
            )}
            <div className="hm-dossier-nav">
              <button type="button" onClick={() => go(-1)} aria-label="Builder anterior" className="hm-round">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <path d="M15 6l-6 6 6 6" />
                </svg>
              </button>
              <span>
                {idx + 1} de {items.length}
              </span>
              <button type="button" onClick={() => go(1)} aria-label="Builder siguiente" className="hm-round">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <path d="M9 6l6 6-6 6" />
                </svg>
              </button>
            </div>
          </div>

          <div className="hm-dossier-main">
            <h2 className="hm-serif hm-dossier-name" aria-live="polite">
              <Link href={`/builders/${sel.handle}`} className="hm-dossier-link">
                {sel.name}
              </Link>
            </h2>
            <p className="hm-dossier-role">{sel.role}</p>
            <div className="hm-tags">
              {sel.tags.map((t) => (
                <span key={t} className="hm-tag">
                  {label(t)}
                </span>
              ))}
              {sel.links.map((l) => (
                <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className="hm-tag hm-tag-link">
                  {l.label}
                </a>
              ))}
            </div>
            <h3 className="hm-h3">Su paso por la comunidad</h3>
            <ol className="hm-trail">
              {sel.trail.map((t) => (
                <li key={t.when + t.what}>
                  <span className="hm-trail-dot" aria-hidden="true" />
                  <span>
                    <span className="hm-trail-when">{t.when}</span>
                    <span className="hm-trail-what">{t.what}</span>
                  </span>
                </li>
              ))}
            </ol>
            {sel.books.length > 0 && (
              <>
                <h3 className="hm-h3">Libros que recomendó</h3>
                <ul className="hm-books">
                  {sel.books.map((b) => (
                    <li key={b} className="hm-serif">
                      {b}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>

          <div className="hm-dossier-side">
            <div>
              <h3 className="hm-h3 hm-h3-top">Lo que construye</h3>
              {sel.project ? (
                <Link href={sel.project.href} className="hm-project">
                  <span className="hm-serif hm-project-title">{sel.project.title}</span>
                  <span className="hm-project-line">{sel.project.line}</span>
                </Link>
              ) : (
                <Link href={HOME_LINKS.submitProject} className="hm-project-empty">
                  <strong>Todavía sin proyecto publicado</strong>
                  <span>Si sos vos, mandalo y aparece acá.</span>
                </Link>
              )}
            </div>
            <div>
              <h3 className="hm-h3 hm-h3-top">También andan en esto</h3>
              <div className="hm-related">
                {related.map((r) => (
                  <button key={r.id} type="button" onClick={() => setSelId(r.id)} className="hm-related-chip">
                    {r.photo ? (
                      <Image src={r.photo} alt="" width={84} height={84} sizes="42px" unoptimized={r.photo.startsWith("http")} />
                    ) : (
                      <span className="hm-serif hm-initial hm-related-initial" aria-hidden="true">
                        {r.name[0]}
                      </span>
                    )}
                    {firstName(r)}
                  </button>
                ))}
                {related.length === 0 && <p className="hm-muted">Nadie más por ahora en estos temas.</p>}
              </div>
            </div>
          </div>
        </div>
      </section>
      )}
    </>
  )
}
