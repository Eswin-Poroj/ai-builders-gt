import { redirect } from "next/navigation"
import { entrarNextPath } from "@/lib/auth/entry"
import { PROJECTS_SUBMIT_PATH } from "@/lib/projects/constants"

// El formulario sin cuenta ya no existe: se sube el proyecto con sesión.
export default function SubmitProjectRedirect() {
  redirect(entrarNextPath(PROJECTS_SUBMIT_PATH))
}
