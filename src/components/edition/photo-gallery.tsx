"use client"

import Image from "next/image"
import { useId, useRef, useState, type KeyboardEvent } from "react"
import type { RecapPhoto } from "@/content/types"

const isLandscape = (p: RecapPhoto) => p.width > p.height

/** Rejilla de fotos; cada una se abre en grande y se recorre con las flechas. */
export function PhotoGallery({ photos, label }: { photos: RecapPhoto[]; label: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const captionId = useId()
  const [index, setIndex] = useState<number | null>(null)
  const current = index === null ? undefined : photos[index]

  const open = (i: number) => {
    setIndex(i)
    dialogRef.current?.showModal()
  }
  const step = (delta: number) => setIndex((i) => ((i ?? 0) + delta + photos.length) % photos.length)
  const close = () => dialogRef.current?.close()
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "ArrowRight") step(1)
    if (event.key === "ArrowLeft") step(-1)
  }

  return (
    <>
      <ul className="ev-photos" aria-label={label}>
        {photos.map((photo, i) => (
          <li key={photo.id} data-landscape={isLandscape(photo) || undefined}>
            <button type="button" onClick={() => open(i)} aria-label={`Ver en grande: ${photo.alt}`}>
              <Image
                src={photo.src}
                alt=""
                width={photo.width}
                height={photo.height}
                sizes={isLandscape(photo) ? "(min-width: 760px) 560px, 100vw" : "(min-width: 760px) 280px, 50vw"}
              />
              {photo.caption ? <span className="ev-photo-caption">{photo.caption}</span> : null}
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialogRef}
        className="ev-dialog"
        aria-labelledby={captionId}
        onKeyDown={onKeyDown}
        onClose={() => setIndex(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) close()
        }}
      >
        {current ? (
          <figure>
            <Image key={current.id} src={current.src} alt={current.alt} width={current.width} height={current.height} sizes="92vw" />
            <figcaption id={captionId}>{current.caption ?? current.alt}</figcaption>
          </figure>
        ) : null}
        <div className="ev-dialog-nav">
          <button type="button" className="hm-btn hm-btn-ghost hm-btn-sm" onClick={() => step(-1)}>
            Anterior
          </button>
          <button type="button" className="hm-btn hm-btn-mint hm-btn-sm" onClick={close}>
            Cerrar
          </button>
          <button type="button" className="hm-btn hm-btn-ghost hm-btn-sm" onClick={() => step(1)}>
            Siguiente
          </button>
        </div>
      </dialog>
    </>
  )
}
