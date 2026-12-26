"use client"

import { useActionState, useState } from "react"
import { deleteAccount, type DeleteState } from "@/app/actions/profile"

/** /perfil/cuenta: salir y borrar la cuenta. */
export function AccountSection() {
  const [state, dispatch, pending] = useActionState<DeleteState, FormData>(deleteAccount, {})
  const [confirm, setConfirm] = useState("")
  const ready = confirm.trim().toUpperCase() === "BORRAR"

  return (
    <div className="pc-form">
      <form method="post" action="/salir" className="pc-account-row">
        <div>
          <h2 className="pc-account-title">Salir</h2>
          <p className="bv-help">Cierra tu sesión en este navegador.</p>
        </div>
        <button type="submit" className="hm-btn hm-btn-ghost">
          Salir
        </button>
      </form>

      <form id="borrar" action={dispatch} className="pc-danger" aria-labelledby="pc-delete-title">
        <h2 id="pc-delete-title" className="pc-account-title">
          Borrar mi cuenta
        </h2>
        <p className="bv-help">
          Se borran tu perfil, tus fotos, tus contactos y tu lugar en los equipos. No se puede deshacer. Los proyectos que
          queden sin nadie del equipo se ocultan.
        </p>
        <div className="bv-field">
          <label htmlFor="pc-confirm">Escribí BORRAR para confirmar</label>
          <input
            id="pc-confirm"
            name="confirm"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        {state.error ? (
          <p className="bv-error" role="alert">
            {state.error}
          </p>
        ) : null}
        <button type="submit" className="pf-danger-btn" disabled={!ready || pending}>
          {pending ? "Borrando…" : "Borrar mi cuenta para siempre"}
        </button>
      </form>
    </div>
  )
}
