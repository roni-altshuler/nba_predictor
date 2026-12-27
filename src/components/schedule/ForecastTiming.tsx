'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import type { Publication } from '@/lib/ingestion'
import { easternDay } from '@/lib/courtside'
import { stamp } from '@/lib/format'
import { ingestionMaxAge } from '@/lib/freshness'

// No global clock subscription. On a client-side return, render the correct
// number of cards before the router restores the player's scroll position.
const subscribe = () => () => {}
const client = () => true
const server = () => false

/** The static HTML describes the saved publication. Only the browser knows
 * which starts have passed. Wake at the next boundary, without fetching data. */
export function useScheduleClock(tips: number[], publication?: Publication) {
  const mounted = useSyncExternalStore(subscribe, client, server)
  const [now, setNow] = useState(Date.now)
  const last = publication?.lastSuccess
  useEffect(() => {
    let wake: ReturnType<typeof setTimeout>
    const refresh = () => {
      clearTimeout(wake)
      const time = Date.now()
      setNow(time)
      const boundary = last ? Date.parse(last) + ingestionMaxAge + 1 : 0
      const next = tips.reduce((min, tip) => tip > time ? Math.min(tip, min) : min,
        boundary > time ? boundary : Infinity)
      if (!Number.isFinite(next)) return
      // New York midnight falls at 04:00 or 05:00 UTC. Check the local
      // date at the earlier candidate so the score filter survives DST.
      const day = easternDay(new Date(time).toISOString())
      const early = Date.parse(day + 'T04:00:00Z') + 86400000
      const midnight = early + (easternDay(new Date(early).toISOString()) === day ? 3600000 : 0)
      wake = setTimeout(refresh, Math.min(next, midnight) - time)
    }
    refresh()
    window.addEventListener('pageshow', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(wake)
      window.removeEventListener('pageshow', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [tips, last])
  return mounted ? now : null
}

export function ForecastTiming({ publication, now }: { publication: Publication; now: number | null }) {
  const { generated, lastSuccess, resultsThrough, sourceStatus, version } = publication
  const unknown = !lastSuccess || sourceStatus === 'unknown' || !resultsThrough || !version ||
    (now !== null && Date.parse(generated) > now)
  const stale = sourceStatus === 'stale' ||
    (lastSuccess && now !== null && now - Date.parse(lastSuccess) > ingestionMaxAge)
  return <div className="my-3 text-xs leading-relaxed text-[var(--text-secondary)]" data-forecast-timing>
    <p>Saved estimates · Win chance including overtime · As of <time dateTime={generated}>{stamp(generated)}</time></p>
    <p className="break-words">Model {version || 'version unavailable'} · {lastSuccess
      ? <>ESPN schedule and results synced <time dateTime={lastSuccess}>{stamp(lastSuccess)}</time></>
      : 'Source refresh time unknown'}</p>
    <p>Results through {stamp(resultsThrough ?? undefined)}. Only the first eligible pick counts toward the record.</p>
    {sourceStatus === 'unavailable' || unknown || stale
      ? <p className="mt-1 font-medium text-[var(--accent-warn)]">
          {sourceStatus === 'unavailable' ? 'Latest sync unavailable.' : stale
            ? 'Saved snapshot · last sync over 36 hours ago.' : 'Freshness unverified.'}
          {' '}For reference only. Starts or results may have changed.
        </p> : null}
  </div>
}

export function MatchupTiming({ publication, start }: { publication: Publication; start: string }) {
  const tips = useMemo(() => [Date.parse(start)], [start])
  const now = useScheduleClock(tips, publication)
  return <>
    <p className="mt-2 text-xs text-[var(--text-secondary)]">Listed start · <time dateTime={start}>{stamp(start)}</time></p>
    {now !== null && Date.parse(start) <= now && <p className="mt-2 text-sm">
      Listed start passed. The saved prediction stays fixed. <Link href="/results" className="underline">Check results</Link>
    </p>}
    <ForecastTiming publication={publication} now={now} />
  </>
}
