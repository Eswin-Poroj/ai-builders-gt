import { LegalPage, legalMetadata } from "@/components/legal/legal-page"
import { termsDoc } from "@/content/legal"

export const metadata = legalMetadata(termsDoc)

export default function CondicionesPage() {
  return <LegalPage doc={termsDoc} />
}
