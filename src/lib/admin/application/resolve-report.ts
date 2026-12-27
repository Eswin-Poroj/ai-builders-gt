import { ADMIN_ERROR, isReportResolution, type ReportOutcome } from "../domain/constants.ts"
import { fail, ok, type AdminResult } from "../domain/result.ts"
import type { ReportPort } from "./ports.ts"

export type ResolveReportInput = { id: string; resolution: string }

/** Oculta lo reportado, descarta el reporte o lo reabre. */
export async function resolveReport(
  ports: { reports: ReportPort },
  input: ResolveReportInput,
): Promise<AdminResult<{ resolution: ReportOutcome | null }>> {
  const id = input.id.trim()
  if (!id || !isReportResolution(input.resolution)) return fail(ADMIN_ERROR.validation)
  const result = await ports.reports.resolve(id, input.resolution)
  return result.ok ? ok({ resolution: result.value.resolution }) : result
}
