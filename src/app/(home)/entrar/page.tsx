import Image from "next/image"
import type { Metadata } from "next"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { SignInPanel } from "@/components/auth/sign-in-panel"
import { event } from "@/content/event"
import { safeNextPath } from "@/lib/auth/next-path"
import "@/components/auth/entrar.css"

export const metadata: Metadata = {
  title: "Entrar | AI Builders GT",
  robots: { index: false, follow: false },
}

const FACES = [
  "cristian-lavarreda",
  "cristina-coutino",
  "diego-rosales",
  "giovanni-castillo",
  "jossemar-cordero",
  "julio-morales",
]

function errorMessage(code: string | undefined) {
  if (!code) return null
  if (code === "oculto") {
    return `Tu perfil está oculto. Escribinos a ${event.footer.contactEmail} para revisarlo.`
  }
  return "No pudimos completar tu entrada. El enlace pudo haber vencido: probá de nuevo."
}

export default async function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[]; error?: string | string[]; cuenta?: string | string[] }>
}) {
  const sp = await searchParams
  const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const next = safeNextPath(first(sp.next) ?? null)
  const message = errorMessage(first(sp.error))
  const deleted = first(sp.cuenta) === "borrada"

  return (
    <div className="en">
      <HomeNav base="/" />
      <main className="en-main">
        <div className="en-card">
          <section className="en-aside" aria-labelledby="en-title">
            <h1 id="en-title" className="hm-serif en-title">
              Entrá a la red de builders
            </h1>
            <p className="en-lede">Tu perfil, tus proyectos y la gente que construye con IA en Guatemala, en un solo lugar.</p>
            <ul className="en-faces" aria-hidden="true">
              {FACES.map((f) => (
                <li key={f}>
                  <Image src={`/home/builders/${f}.jpg`} alt="" width={96} height={96} />
                </li>
              ))}
            </ul>
          </section>
          <section className="en-panel">
            {deleted ? (
              <p className="en-note en-error-top" role="status">
                Tu cuenta y tu perfil se borraron. Gracias por haber sido parte de la red.
              </p>
            ) : null}
            {message ? (
              <p className="en-error en-error-top" role="alert">
                {message}
              </p>
            ) : null}
            <SignInPanel next={next} />
          </section>
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
