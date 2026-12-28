"use client"

import { startTransition, useActionState, useState, type FormEvent } from "react"
import { saveBooks, type SectionState } from "@/app/actions/profile"
import { BOOK_LIMITS, BOOK_STORES, bookStore, cleanIsbn, validateBooks, type Book, type BookInput } from "@/lib/builders/books"
import { BookCover } from "./book-cover"
import { SaveBar } from "./section-frame"

/** `cover` es la portada guardada; se olvida al cambiar el título o el autor (el servidor la vuelve a buscar). */
type Draft = Required<BookInput> & { key: number; cover?: number }

let nextKey = 0
const draftOf = (b?: Book): Draft => ({
  key: nextKey++,
  title: b?.title ?? "",
  author: b?.author ?? "",
  isbn: b?.isbn ?? "",
  url: b?.url ?? "",
  cover: b?.cover,
})

const STORE_NAMES = [...new Set(BOOK_STORES.map((s) => s.label.replace(/ (México|España)$/, "")))].join(", ")

/** /perfil/libros: hasta 5, con portada (por ISBN) y enlace de compra opcional. */
export function BooksForm({ initial }: { initial: Book[] }) {
  const [state, dispatch, pending] = useActionState<SectionState, FormData>(saveBooks, {})
  const [books, setBooks] = useState<Draft[]>(() => (initial.length ? initial.map(draftOf) : [draftOf()]))
  const [localError, setLocalError] = useState("")

  const set = (key: number, field: keyof BookInput, value: string) =>
    setBooks((cur) =>
      cur.map((b) =>
        b.key === key ? { ...b, [field]: value, cover: field === "title" || field === "author" ? undefined : b.cover } : b,
      ),
    )

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (pending) return
    const input = books.map(({ title, author, isbn, url }) => ({ title, author, isbn, url }))
    const check = validateBooks(input)
    if (!check.ok) {
      setLocalError(check.error)
      return
    }
    setLocalError("")
    const fd = new FormData()
    fd.set("books", JSON.stringify(check.value))
    startTransition(() => dispatch(fd))
  }

  const error = localError || state.fieldErrors?.books

  return (
    <form className="pc-form" onSubmit={onSubmit} noValidate>
      <ol className="pc-books">
        {books.map((b, i) => {
          const isbn = cleanIsbn(b.isbn)
          const store = b.url.trim() ? bookStore(b.url.trim()) : null
          return (
            <li key={b.key} className="pc-book">
              <BookCover isbn={isbn || undefined} cover={b.cover} title={b.title || "Libro"} />
              <div className="pc-book-fields">
                <div className="bv-field">
                  <label htmlFor={`pc-book-title-${b.key}`}>Título</label>
                  <input
                    id={`pc-book-title-${b.key}`}
                    type="text"
                    value={b.title}
                    maxLength={BOOK_LIMITS.titleMax}
                    onChange={(e) => set(b.key, "title", e.target.value)}
                  />
                </div>
                <div className="bv-field">
                  <label htmlFor={`pc-book-author-${b.key}`}>
                    Autor <span className="bv-req">(opcional)</span>
                  </label>
                  <input
                    id={`pc-book-author-${b.key}`}
                    type="text"
                    value={b.author}
                    maxLength={BOOK_LIMITS.authorMax}
                    onChange={(e) => set(b.key, "author", e.target.value)}
                  />
                </div>
                <div className="bv-field" data-bad={b.isbn.trim() && isbn === null ? "" : undefined}>
                  <label htmlFor={`pc-book-isbn-${b.key}`}>
                    ISBN <span className="bv-req">(opcional: sin ISBN, buscamos la portada por título y autor)</span>
                  </label>
                  <input
                    id={`pc-book-isbn-${b.key}`}
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    value={b.isbn}
                    placeholder="978…"
                    onChange={(e) => set(b.key, "isbn", e.target.value)}
                  />
                </div>
                <div className="bv-field" data-bad={b.url.trim() && !store ? "" : undefined}>
                  <label htmlFor={`pc-book-url-${b.key}`}>
                    Dónde comprarlo <span className="bv-req">(opcional)</span>
                  </label>
                  <input
                    id={`pc-book-url-${b.key}`}
                    type="url"
                    inputMode="url"
                    value={b.url}
                    placeholder="https://…"
                    onChange={(e) => set(b.key, "url", e.target.value)}
                    aria-describedby={`pc-book-url-help-${b.key}`}
                  />
                  <span id={`pc-book-url-help-${b.key}`} className="bv-help">
                    {store ? `Enlace de ${store.label}.` : `Solo de ${STORE_NAMES}.`}
                  </span>
                </div>
                <button
                  type="button"
                  className="bv-link pc-book-remove"
                  onClick={() => setBooks((cur) => (cur.length > 1 ? cur.filter((x) => x.key !== b.key) : [draftOf()]))}
                  aria-label={`Quitar el libro ${i + 1}`}
                >
                  Quitar
                </button>
              </div>
            </li>
          )
        })}
      </ol>
      {books.length < BOOK_LIMITS.max ? (
        <button type="button" className="pc-add" onClick={() => setBooks((cur) => [...cur, draftOf()])}>
          Agregar otro libro
        </button>
      ) : null}
      {error ? (
        <p className="bv-field-error" role="alert">
          {error}
        </p>
      ) : null}
      <SaveBar label="Guardar libros" busy={pending} error={state.error} />
    </form>
  )
}
