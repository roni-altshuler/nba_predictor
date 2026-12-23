import { redirect } from 'next/navigation'
import { getSeasonsIndex } from '@/lib/history'

export default function LatestResults() {
  const season = getSeasonsIndex()?.seasons[0]?.season
  redirect(season ? `/seasons/${season}/games` : '/seasons')
}
