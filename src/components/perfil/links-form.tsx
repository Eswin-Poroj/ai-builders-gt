"use client"

import { startTransition, useActionState, useState, type FormEvent } from "react"
import { saveLinks, type SectionState } from "@/app/actions/profile"
import {
  LINK_LIMITS,
  LINK_NETWORKS,
  OTHERS_KEY,
  WEBSITE_KEY,
  WEBSITE_LABEL,
  validateLinks,
  type NetworkKey,
  type ProfileLinks,
} from "@/lib/builders/links"
import { SaveBar } from "./section-frame"

/** Las que se muestran siempre; el resto se agrega desde "Agregar otra red". */
const ALWAYS: readonly NetworkKey[] = ["linkedin", "github", "x", "instagram"]

type Other = { key: number; label: string; url: string }
let nextKey = 0

/** /perfil/links: redes conocidas (cada una con su dominio), tu sitio y hasta 3 links con nombre. */
export function LinksForm({ initial, contactLinkedin }: { initial: ProfileLinks; contactLinkedin: string }) {
  const [state, dispatch, pending] = useActionState<SectionState, FormData>(saveLinks, {})
  const [values, setValues] = useState<Record<string, string>>(() => {
    const v: Record<string, string> = {}
    for (const n of LINK_NETWORKS) v[n.key] = initial[n.key] ?? ""
    v[WEBSITE_KEY] = initial.website ?? ""
    return v
  })
  const [shown, setShown] = useState<NetworkKey[]>(() =>
    LINK_NETWORKS.map((n) => n.key).filter((k) => ALWAYS.includes(k) || Boolean(initial[k])),
  )
  const [others, setOthers] = useState<Other[]>(() => (initial.otros ?? []).map((o) => ({ key: nextKey++, ...o })))
  const [local, setLocal] = useState<{ field?: string; error: string } | null>(null)

  const hidden = LINK_NETWORKS.filter((n) => !shown.includes(n.key))
  const set = (key: string, value: string) => setValues((cur) => ({ ...cur, [key]: value }))

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (pending) return
    const input = { networks: values, others: others.map(({ label, url }) => ({ label, url })) }
    const check = validateLinks(input)
    if (!check.ok) {
      setLocal({ field: check.field, error: check.error })
      return
    }
    setLocal(null)
    const fd = new FormData()
    fd.set("links", JSON.stringify(input))
    startTransition(() => dispatch(fd))
  }

  const fieldError = (key: string) => (local?.field === key ? local.error : state.fieldErrors?.[key])

  return (
    <form className="pc-form" onSubmit={onSubmit} noValidate>
      <div className="pc-links">
        {LINK_NETWORKS.filter((n) => shown.includes(n.key)).map((n) => (
          <div key={n.key} className="bv-field" data-bad={fieldError(n.key) ? "" : undefined}>
            <label htmlFor={`pc-link-${n.key}`}>{n.label}</label>
            <input
              id={`pc-link-${n.key}`}
              type="url"
              inputMode="url"
              placeholder={n.example}
              value={values[n.key]}
              onChange={(e) => set(n.key, e.target.value)}
              aria-invalid={fieldError(n.key) ? true : undefined}
            />
            {n.key === "linkedin" && !values.linkedin.trim() && contactLinkedin ? (
              <span className="bv-help">
                En tu contacto tenés {contactLinkedin}.{" "}
                <button type="button" className="bv-link" onClick={() => set("linkedin", contactLinkedin)}>
                  Usar ese
                </button>
              </span>
            ) : n.key === "linkedin" ? (
              <span className="bv-help">Es el que compartís en Contacto y avisos.</span>
            ) : null}
            {fieldError(n.key) ? <span className="bv-field-error">{fieldError(n.key)}</span> : null}
          </div>
        ))}

        <div className="bv-field" data-bad={fieldError(WEBSITE_KEY) ? "" : undefined}>
          <label htmlFor="pc-link-website">{WEBSITE_LABEL}</label>
          <input
            id="pc-link-website"
            type="url"
            inputMode="url"
            placeholder="https://tusitio.com"
            value={values[WEBSITE_KEY]}
            onChange={(e) => set(WEBSITE_KEY, e.target.value)}
          />
          {fieldError(WEBSITE_KEY) ? <span className="bv-field-error">{fieldError(WEBSITE_KEY)}</span> : null}
        </div>

        {hidden.length > 0 ? (
          <div className="bv-field">
            <label htmlFor="pc-link-add">Agregar otra red</label>
            <select
              id="pc-link-add"
              value=""
              onChange={(e) => {
                const key = e.target.value as NetworkKey
                if (key) setShown((cur) => [...cur, key])
              }}
            >
              <option value="">Elegí una red</option>
              {hidden.map((n) => (
                <option key={n.key} value={n.key}>
                  {n.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
      </div>

      <fieldset className="bv-fieldset" data-bad={fieldError(OTHERS_KEY) ? "" : undefined}>
        <legend>
          Otros links <span className="bv-req">(hasta {LINK_LIMITS.othersMax}, con el nombre que quieras)</span>
        </legend>
        {others.map((o, i) => (
          <div key={o.key} className="pc-other">
            <input
              type="text"
              aria-label={`Nombre del link ${i + 1}`}
              placeholder="Mi blog"
              maxLength={LINK_LIMITS.labelMax}
              value={o.label}
              onChange={(e) => setOthers((cur) => cur.map((x) => (x.key === o.key ? { ...x, label: e.target.value } : x)))}
            />
            <input
              type="url"
              inputMode="url"
              aria-label={`Dirección del link ${i + 1}`}
              placeholder="https://…"
              value={o.url}
              onChange={(e) => setOthers((cur) => cur.map((x) => (x.key === o.key ? { ...x, url: e.target.value } : x)))}
            />
            <button
              type="button"
              className="bv-link"
              onClick={() => setOthers((cur) => cur.filter((x) => x.key !== o.key))}
              aria-label={`Quitar el link ${i + 1}`}
            >
              Quitar
            </button>
          </div>
        ))}
        {others.length < LINK_LIMITS.othersMax ? (
          <button type="button" className="pc-add" onClick={() => setOthers((cur) => [...cur, { key: nextKey++, label: "", url: "" }])}>
            Agregar un link
          </button>
        ) : null}
        {fieldError(OTHERS_KEY) ? <span className="bv-field-error">{fieldError(OTHERS_KEY)}</span> : null}
      </fieldset>

      <SaveBar label="Guardar links" busy={pending} error={state.error} />
    </form>
  )
}
