import { bookStore } from "@/lib/builders/books"
import { BookCover } from "./book-cover"
import { linkList } from "@/lib/builders/links"
import type { PerfilProfile } from "@/lib/perfil/load"
import { TOPIC_LABEL } from "@/lib/topics"

/** Cómo ve la comunidad tu página, en chico (escritorio, al lado del índice). */
export function ProfilePreview({ profile }: { profile: PerfilProfile }) {
  const links = linkList(profile.links)
  return (
    <section className="pc-preview" aria-labelledby="pc-preview-title">
      <h2 id="pc-preview-title" className="pc-preview-label">
        Así te ve la comunidad
      </h2>
      <div className="pc-preview-card">
        <div className="pc-preview-top">
          <span className="pc-preview-photo">
            {profile.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- foto pública del bucket
              <img src={profile.avatarUrl} alt="" />
            ) : null}
          </span>
          <div>
            <p className="hm-serif pc-preview-name">{profile.name}</p>
            {profile.headline || profile.location ? (
              <p className="pc-preview-role">{[profile.headline, profile.location].filter(Boolean).join(", en ")}</p>
            ) : null}
          </div>
        </div>
        {profile.bio ? <p className="pc-preview-bio">{profile.bio}</p> : null}
        {profile.topics.length ? (
          <p className="hm-tags">
            {profile.topics.map((t) => (
              <span key={t} className="hm-tag">
                {TOPIC_LABEL[t]}
              </span>
            ))}
          </p>
        ) : null}
        {profile.books.length ? (
          <ul className="pc-preview-books" aria-label="Libros que te marcaron">
            {profile.books.map((b) => {
              const store = b.url ? bookStore(b.url) : null
              return (
                <li key={b.title}>
                  <BookCover isbn={b.isbn} cover={b.cover} title={b.title} size="S" />
                  <span>
                    {b.title}
                    {store ? <span className="pc-preview-store"> en {store.label}</span> : null}
                  </span>
                </li>
              )
            })}
          </ul>
        ) : null}
        {links.length ? (
          <p className="hm-tags">
            {links.map((l) => (
              <span key={l.key} className="hm-tag">
                {l.label}
              </span>
            ))}
          </p>
        ) : null}
      </div>
    </section>
  )
}
