import type { AdminResult } from "../domain/result.ts"
import type { Overview } from "../domain/types.ts"
import type { OverviewPort } from "./ports.ts"

/** Los conteos del inicio del panel. */
export function getOverview(ports: { overview: OverviewPort }): Promise<AdminResult<Overview>> {
  return ports.overview.overview()
}
