import { adminCopy as copy } from "@/content/admin"

/** Mientras llega la cola: el esqueleto de la tarjeta. */
export default function Loading() {
  return (
    <div className="ad-review" aria-busy="true">
      <h1 className="ad-title">{copy.projects.title}</h1>
      <div className="ad-skeleton" />
    </div>
  )
}
