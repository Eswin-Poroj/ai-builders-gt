import type { AdminResult } from "../domain/result.ts"
import type { QueueProject } from "../domain/types.ts"
import type { ProjectReviewPort } from "./ports.ts"

/** Los proyectos en revisión, del más viejo al más nuevo. */
export function listProjectQueue(ports: { reviews: ProjectReviewPort }): Promise<AdminResult<QueueProject[]>> {
  return ports.reviews.queue()
}
