import type { Metadata } from "next"
import { HomeFooter, HomeNav } from "@/components/home/home-sections"
import { SignInPanel } from "@/components/auth/sign-in-panel"
import { LegalText } from "@/components/legal/legal-text"
import { event } from "@/content/event"
import { SIGN_IN_NOTICE } from "@/content/legal"
import { safeNextPath } from "@/lib/auth/next-path"
import { listPublicBuilders } from "@/lib/builders/data"
import "@/components/auth/entrar.css"
import { ACCOUNT_DELETED, ENTRY_ERROR, isEntryError, type EntryError } from "@/lib/auth/entry"

export const metadata: Metadata = {
  title: "Entrar | AI Builders GT",
  robots: { index: false, follow: false },
}

/** Hasta 6 caras de la red, con foto, desde la base (las mismas de /builders). */
async function faces(): Promise<{ handle: string; photo: string }[]> {
  try {
    const cards = await listPublicBuilders()
    return cards
      .filter((c): c is typeof c & { avatarUrl: string } => Boolean(c.avatarUrl))
      .slice(0, 6)
      .map((c) => ({ handle: c.handle, photo: c.avatarUrl }))
  } catch {
    // Si la base no responde, /entrar sigue sirviendo para entrar, sin caras.
    return []
  }
}

const ERROR_MESSAGES: Record<EntryError, string> = {
  [ENTRY_ERROR.failed]: "No pudimos completar tu entrada. El enlace pudo haber vencido: probá de nuevo.",
  [ENTRY_ERROR.hidden]: `Tu perfil está oculto. Escribinos a ${event.footer.contactEmail} para revisarlo.`,
}

function errorMessage(code: string | undefined) {
  if (!code) return null
  return ERROR_MESSAGES[isEntryError(code) ? code : ENTRY_ERROR.failed]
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
  const deleted = first(sp.cuenta) === ACCOUNT_DELETED
  const people = await faces()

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
            {people.length > 0 ? (
              <ul className="en-faces" aria-hidden="true">
                {people.map((p) => (
                  <li key={p.handle}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- fotos del bucket de Supabase o de public/, igual que en /builders */}
                    <img src={p.photo} alt="" width={96} height={96} loading="lazy" decoding="async" />
                  </li>
                ))}
              </ul>
            ) : null}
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
            <p className="en-legal">
              <LegalText parts={SIGN_IN_NOTICE} />
            </p>
          </section>
        </div>
      </main>
      <HomeFooter base="/" />
    </div>
  )
}
