import Link from "next/link"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { BuilderMark } from "@/components/projects/builder-mark"
import { buildersLaunch, projectsCopy } from "@/content/projects"
import { listPublicBuilders } from "@/lib/builders/data"
import { builderPath, PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"
import { projectsMetadata } from "@/lib/projects/seo"
import { TOPIC_LABEL } from "@/lib/topics"
import "@/components/projects/proyectos.css"

export const revalidate = 3600

export const metadata = projectsMetadata({
  title: "Builders · AI Builders GT",
  description: "Las personas de la comunidad AI Builders GT que construyen con inteligencia artificial en Guatemala.",
  path: "/builders",
  indexable: buildersLaunch.indexable,
})

export default async function BuildersPage() {
  const builders = await listPublicBuilders()

  return (
    <div className="pr">
      <HomeNav base="/" />
      <main id="inicio">
        <section className="hm-wrap pr-hero" aria-labelledby="builders-title">
          <div>
            <p className="hm-kicker">Hecho en Guatemala, con nombre y apellido</p>
            <h1 id="builders-title" className="hm-serif pr-title">
              Builders
            </h1>
            <p className="pr-lede">La gente de la comunidad que construye con IA en Guatemala.</p>
          </div>
          <Link className="hm-btn hm-btn-mint hm-btn-lg" href={PROJECTS_SUBMIT_PATH} data-cta="builders-head">
            {projectsCopy.submitLabel}
          </Link>
        </section>

        <section className="hm-wrap pr-list" aria-label="Lista de builders">
          {builders.length > 0 ? (
            <ul className="pr-grid pr-bgrid">
              {builders.map((b) => (
                <li key={b.handle}>
                  <Link href={builderPath(b.handle)} className="pr-card pr-bcard">
                    <BuilderMark name={b.name} avatarUrl={b.avatarUrl} size="lg" />
                    <span className="pr-card-body">
                      <span className="hm-serif pr-card-title">{b.name}</span>
                      {b.headline ? <span className="pr-card-line">{b.headline}</span> : null}
                      {b.topics.length > 0 ? (
                        <span className="hm-tags pr-card-tags">
                          {b.topics.map((t) => (
                            <span key={t} className="hm-tag">
                              {TOPIC_LABEL[t]}
                            </span>
                          ))}
                        </span>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hm-muted">Todavía no hay perfiles publicados. Pronto vas a ver a la comunidad acá.</p>
          )}
        </section>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
