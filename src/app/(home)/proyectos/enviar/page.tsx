import { redirect } from "next/navigation"
import { PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"

// El formulario sin cuenta ya no existe: se sube el proyecto con sesión.
export default function SubmitProjectRedirect() {
  redirect(`/entrar?next=${encodeURIComponent(PROJECTS_SUBMIT_PATH)}`)
}
