import type { Metadata } from "next"
import type { ReactNode } from "react"
import { AdminShell, type AdminCounts } from "@/components/admin/admin-shell"
import { adminCopy as copy } from "@/content/admin"
import { adminApp } from "@/lib/admin/container"
import { ADMIN_PATH } from "@/lib/admin/paths"
import { requireAdmin } from "@/lib/admin/require-admin"
import "@/components/admin/admin.css"

// Datos privados y por persona: nunca en caché compartida.
export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: copy.meta.title,
  robots: { index: false, follow: false },
}

/** Sin sesión manda a /entrar; sin ser admin, 404. Cada página y acción lo vuelve a revisar. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { supabase } = await requireAdmin(ADMIN_PATH)
  const overview = await adminApp(supabase).getOverview()
  const counts: AdminCounts = overview.ok
    ? { projects: overview.value.projectsPending, talks: overview.value.talksNew, reports: overview.value.reportsOpen }
    : null
  return <AdminShell counts={counts}>{children}</AdminShell>
}
