import { LegalPage, legalMetadata } from "@/components/legal/legal-page"
import { privacyDoc } from "@/content/legal"

export const metadata = legalMetadata(privacyDoc)

export default function PrivacidadPage() {
  return <LegalPage doc={privacyDoc} />
}
