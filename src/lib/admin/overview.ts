import "server-only"
// Los conteos del panel, una vez por request: los piden el layout (el índice)
// y las páginas de inicio y de proyectos.
import { cache } from "react"
import { adminApp } from "@/lib/admin/container"
import { ADMIN_PATH } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"

export const getAdminOverview = cache(async () => {
  const { supabase } = await requireAdmin(ADMIN_PATH)
  return adminApp(supabase).getOverview()
})
