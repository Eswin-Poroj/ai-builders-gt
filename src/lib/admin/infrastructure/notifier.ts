import "server-only"
import type { NotifierPort } from "@/lib/admin/application/ports"
import { notifyProjectRejected } from "@/lib/email/notify"

/** Los correos del panel, por Resend (src/lib/email). */
export const resendNotifier: NotifierPort = {
  projectRejected: (actionId) => notifyProjectRejected(actionId),
}
