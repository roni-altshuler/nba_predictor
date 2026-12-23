export const competitions = {
  regular: 'Regular season', cup: 'NBA Cup', playin: 'Play-in', playoffs: 'Playoffs',
  finals: 'NBA Finals', preseason: 'Preseason', allstar: 'All-Star',
}
export type Competition = keyof typeof competitions

export const seasonLabel = (year: number) => `${year - 1}–${String(year).slice(-2)}`

export function competition(type = 2, phase?: string | null): Competition {
  if (type === 1) return 'preseason'
  if (type === 4) return 'allstar'
  if (type === 5) return 'playin'
  if (type === 3) return /^(?:NBA )?Finals\b/i.test(phase ?? '') ? 'finals' : 'playoffs'
  return /NBA Cup|In-Season Tournament/i.test(phase ?? '') ? 'cup' : 'regular'
}

export function includesGame(filter: string, stage: Competition, phase = '') {
  return !filter || filter === stage || (filter === 'playoffs' && stage === 'finals')
    || (filter === 'regular' && stage === 'cup' && !/championship/i.test(phase))
}

export interface ResultRow {
  id: string
  day: string
  home: string
  away: string
  h: number
  a: number
  ot: number
  stage: Competition
  phase: string
  p?: number
  source?: 'Published' | 'Original' | 'Backtest'
}

export function upset(row: ResultRow) {
  return row.p !== undefined && (row.h > row.a ? row.p : 1 - row.p) < 0.35
}
