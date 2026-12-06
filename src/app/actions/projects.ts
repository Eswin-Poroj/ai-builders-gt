"use server"

import { readRequestIpHash } from "@/lib/projects/secret"
import { parseSubmission } from "@/lib/projects/validate"
import { createAdminClient } from "@/lib/supabase/admin"

export type SubmitProjectState =
  | { status: "idle" }
  | { status: "error"; message: string; field?: string }
  | { status: "success" }

const SEND_ERROR =
  "No se pudo mandar el proyecto. Probá de nuevo o escribinos en el grupo de WhatsApp."
const RATE_LIMIT_ERROR =
  "Ya mandaste varios proyectos en la última hora. Probá más tarde."

export async function submitProject(
  _prev: SubmitProjectState,
  formData: FormData,
): Promise<SubmitProjectState> {
  const parsed = parseSubmission(formData)
  if (!parsed.ok) {
    return { status: "error", message: parsed.message, field: parsed.field }
  }

  try {
    const admin = createAdminClient()
    const ipHash = await readRequestIpHash()
    const { error } = await admin.rpc("submit_project", {
      p_ip_hash: ipHash,
      p_project: parsed.data.project,
      p_team: parsed.data.team,
      p_contact: parsed.data.contact,
    })

    if (error) {
      if (error.message?.includes("RATE_LIMIT")) {
        return { status: "error", message: RATE_LIMIT_ERROR }
      }
      console.error("[proyectos] submit_project falló", error.code, error.message)
      return { status: "error", message: SEND_ERROR }
    }
  } catch (error) {
    console.error("[proyectos] envío falló", error)
    return { status: "error", message: SEND_ERROR }
  }

  return { status: "success" }
}
