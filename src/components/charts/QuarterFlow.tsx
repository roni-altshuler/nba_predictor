'use client'

import { useState } from 'react'

export function QuarterFlow({ away, home, a, h, finalA, finalH, ot }: {
  away: string; home: string; a: number[]; h: number[]; finalA: number; finalH: number; ot: number
}) {
  const [selected, setSelected] = useState(ot ? 4 : 3)
  if (a.length !== 4 || h.length !== 4 || ![...a,...h].every(n => Number.isInteger(n) && n >= 0)) return null
  const sum = (scores: number[], i: number) => scores.slice(0,i+1).reduce((s,n) => s+n,0)
  const scores = a.map((_,i) => ({ name: `Q${i+1}`, away: sum(a,i), home: sum(h,i) }))
  if (ot) {
    if (scores[3].away !== scores[3].home || finalA < scores[3].away || finalH < scores[3].home) return null
    scores.push({ name: ot === 1 ? 'OT' : `${ot}OT`, away: finalA, home: finalH })
  } else if (scores[3].away !== finalA || scores[3].home !== finalH) return null
  const focus = scores[selected]
  const max = Math.max(...scores.map(s => Math.abs(s.home - s.away)), 1)
  return <section className="card mb-4 p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg">Lead by period</h2>
      <strong className="text-sm tabular-nums" aria-live="polite">End of {focus.name} · {away} {focus.away} – {focus.home} {home}</strong>
    </div>
    <div className="flex gap-1.5">
      {scores.map((s,i) => {
        const gap = s.away - s.home
        return <button key={i} className="period" aria-pressed={selected === i} onClick={() => setSelected(i)}>
          <span>{s.name}</span>
          <span className="relative my-1 block h-20 border-[var(--border-hover)] before:absolute before:inset-x-0 before:top-1/2 before:border-t before:border-inherit">
            <span className="absolute inset-x-1/4 rounded-sm" style={{height: `${48*Math.abs(gap)/max}%`, [gap > 0 ? 'bottom' : 'top']: '50%', background: gap > 0 ? 'var(--viz-model)' : 'var(--accent-info)'}}/>
          </span>
          {gap ? `${gap > 0 ? away : home} +${Math.abs(gap)}` : 'Tied'}
        </button>
      })}
    </div>
  </section>
}
