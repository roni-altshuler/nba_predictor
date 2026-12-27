import fs from 'node:fs'
import path from 'node:path'

import type { GameForecasts } from './artifacts'
import { ingestionHealth } from './freshness'
import { compareTime, timestamp } from './trackRecord'

export { ingestionHealth }

/** Use this forecast's embedded receipt, never a later pipeline run. */
export function publicationOf(data: GameForecasts) {
  const health = ingestionHealth(data.ingestion, new Date(data.generated_at))
  const last = health.last_success_at
  const lastSuccess = timestamp(last) && compareTime(last, data.generated_at) <= 0 ? last : null
  const cutoff = data.trained_through
  return {
    generated: data.generated_at, version: data.model_version?.trim() ?? '', lastSuccess,
    resultsThrough: timestamp(cutoff) && compareTime(cutoff, lastSuccess ?? data.generated_at) <= 0 ? cutoff : null,
    sourceStatus: health.status,
  }
}

export type Publication = ReturnType<typeof publicationOf>

export function getIngestionHealth() {
  try {
    const file = path.join(process.cwd(), 'backend/data/diagnostics/ingestion_status.json')
    return ingestionHealth(JSON.parse(fs.readFileSync(file, 'utf8')))
  } catch {
    return ingestionHealth(null)
  }
}
