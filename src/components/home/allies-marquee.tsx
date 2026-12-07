"use client"

import Image from "next/image"
import { useState } from "react"
import { ALLIES, type Ally } from "@/content/home"

function AllyItem({ ally, echo }: { ally: Ally; echo: boolean }) {
  const body = (
    <>
      <Image
        src={ally.logo}
        alt=""
        width={ally.width}
        height={ally.height}
        className={ally.badge ? "hm-ally-badge" : "hm-ally-mark"}
        style={ally.badge ? undefined : { height: ally.h, width: "auto" }}
      />
      <span>{ally.name}</span>
    </>
  )
  return (
    <li aria-hidden={echo || undefined}>
      {ally.href ? (
        <a href={ally.href} target="_blank" rel="noreferrer" tabIndex={echo ? -1 : undefined} className="hm-ally">
          {body}
        </a>
      ) : (
        <span className="hm-ally">{body}</span>
      )}
    </li>
  )
}

/** Carrusel de aliados con logo y nombre. Se puede pausar; respeta reduced-motion. */
export function AlliesMarquee() {
  const [paused, setPaused] = useState(false)
  return (
    <section className="hm-allies" aria-labelledby="hm-allies-title">
      <div className="hm-wrap hm-allies-head">
        <div>
          <h2 id="hm-allies-title" className="hm-serif hm-h2 hm-h2-sm">
            Construimos con
          </h2>
          <p className="hm-lede">Comunidades, empresas, universidades y medios que han hecho posible lo que hacemos.</p>
        </div>
        <button type="button" className="hm-btn hm-btn-ghost hm-btn-sm" aria-pressed={paused} onClick={() => setPaused(!paused)}>
          {paused ? "Reanudar" : "Pausar"}
        </button>
      </div>
      <div className="hm-marquee">
        <ul className="hm-track" data-paused={paused || undefined}>
          {[0, 1, 2, 3].flatMap((copy) =>
            ALLIES.map((a) => <AllyItem key={`${copy}-${a.name}`} ally={a} echo={copy > 0} />),
          )}
        </ul>
      </div>
    </section>
  )
}
