import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCards, useLogs, useSubjectStats } from '../hooks/data'
import { dayStart, DAY, formatDuration } from '../lib/dates'
import { DOT } from '../components/Art'
import { Progress } from '../components/ui'

type Range = 7 | 30 | 365

export default function Insights() {
  const logs = useLogs()
  const cards = useCards()
  const stats = useSubjectStats()
  const [range, setRange] = useState<Range>(7)
  const today = dayStart()
  const from = today - (range - 1) * DAY
  const inRange = useMemo(() => logs?.filter((l) => l.reviewedAt >= from) ?? [], [logs, from])
  const graded = inRange.filter((l) => !l.wasNew)
  const recall = graded.length ? Math.round((graded.filter((l) => l.rating > 1).length / graded.length) * 100) : null
  const studyDays = new Set(inRange.map((l) => dayStart(l.reviewedAt))).size
  const time = inRange.reduce((a, l) => a + l.durationMs, 0)

  const buckets = useMemo(() => {
    const n = range === 7 ? 7 : range === 30 ? 30 : 12
    return Array.from({ length: n }, (_, i) => {
      let start: number, end: number, label: string
      if (range === 365) {
        const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - (n - 1 - i))
        start = d.getTime(); const e = new Date(d); e.setMonth(e.getMonth() + 1); end = e.getTime()
        label = d.toLocaleDateString('en-GB', { month: 'short' })
      } else {
        start = from + i * DAY; end = start + DAY
        label = range === 7 ? new Date(start).toLocaleDateString('en-GB', { weekday: 'short' }) : String(new Date(start).getDate())
      }
      const ls = logs?.filter((l) => l.reviewedAt >= start && l.reviewedAt < end) ?? []
      return { label, ok: ls.filter((l) => l.rating > 1).length, miss: ls.filter((l) => l.rating === 1).length }
    })
  }, [logs, range, from])
  const max = Math.max(5, ...buckets.map((b) => b.ok + b.miss))

  const forecast = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const s = today + i * DAY, e = s + DAY
    const n = cards?.filter((c) => !c.suspended && c.mem.state !== 0 && (i === 0 ? c.mem.due < e : c.mem.due >= s && c.mem.due < e)).length ?? 0
    return { label: i === 0 ? 'Today' : new Date(s).toLocaleDateString('en-GB', { weekday: 'short' }), n }
  }), [cards, today])
  const fmax = Math.max(5, ...forecast.map((f) => f.n))

  const hardest = useMemo(() => {
    const m = new Map<string, number>()
    logs?.filter((l) => l.reviewedAt >= today - 30 * DAY && l.rating === 1).forEach((l) => m.set(l.cardId, (m.get(l.cardId) ?? 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({ card: cards?.find((c) => c.id === id), n })).filter((x) => x.card)
  }, [logs, cards, today])

  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow muted" style={{ marginBottom: 8 }}>Your learning space</div><h1>Your insights</h1><p>Measure progress, not perfection.</p></div>
        <div className="seg" role="group" aria-label="Time range">
          {([[7, 'This week'], [30, '30 days'], [365, 'Year']] as [Range, string][]).map(([r, l]) => <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}>{l}</button>)}
        </div>
      </div>
      <div className="grid4">
        <div className="card mint" style={{ border: 0 }}><span>Cards reviewed</span><strong style={{ display: 'block', fontSize: 30 }}>{inRange.length}</strong><span className="small muted">{inRange.filter((l) => l.wasNew).length} were new</span></div>
        <div className="card lav" style={{ border: 0 }}><span>True recall rate</span><strong style={{ display: 'block', fontSize: 30 }}>{recall === null ? '—' : `${recall}%`}</strong><span className="small muted">Remembered when due</span></div>
        <div className="card yellow" style={{ border: 0 }}><span>Study days</span><strong style={{ display: 'block', fontSize: 30 }}>{studyDays}</strong><span className="small muted">Rest days never cost progress</span></div>
        <div className="card peach" style={{ border: 0 }}><span>Time learning</span><strong style={{ display: 'block', fontSize: 30 }}>{formatDuration(time)}</strong><span className="small muted">{inRange.length ? `about ${Math.round(time / inRange.length / 1000)} s per card` : 'thinking time only'}</span></div>
      </div>
      <div className="grid2 section">
        <div className="card">
          <div className="row between"><h2>Review activity</h2><span className="small muted"><span className="dot" style={{ background: '#88bba0' }} /> remembered · <span className="dot" style={{ background: '#f1ad79' }} /> forgot</span></div>
          <div className="chart" style={{ height: 170 }} role="img" aria-label={`Reviews: ${buckets.map((b) => `${b.label} ${b.ok + b.miss}`).join(', ')}`}>
            {buckets.map((b, i) => (
              <div className="barcol" key={i}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, width: '70%', maxWidth: 28 }}>
                  {b.miss > 0 && <i style={{ width: '100%', height: `${(b.miss / max) * 140}px`, background: '#f1ad79' }} />}
                  <i style={{ width: '100%', height: `${Math.max(3, (b.ok / max) * 140)}px`, background: b.ok ? '#88bba0' : 'var(--track)', borderRadius: b.miss ? '2px 2px 3px 3px' : undefined }} />
                </div>
                {(range !== 30 || i % 5 === 0) && <span>{b.label}</span>}
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h2>Subject progress</h2>
          <div className="stack section" style={{ marginTop: 14 }}>
            {stats?.map((s) => (
              <div key={s.subject.id}>
                <div className="row between"><span className="row" style={{ gap: 8 }}><span className="dot" style={{ background: DOT[s.subject.color] }} /><strong>{s.subject.name}</strong></span><span className="muted small">{s.ev.progress}% · {s.ev.stage}</span></div>
                <div style={{ marginTop: 6 }}><Progress value={s.ev.progress} label={s.subject.name} /></div>
              </div>
            ))}
          </div>
          <p className="small muted" style={{ marginTop: 12 }}>Progress counts cards you’ve started and cards kept in memory for 21+ days (FSRS stability).</p>
        </div>
      </div>
      <div className="grid2 section">
        <div className="card">
          <h2>Cards that need love</h2>
          <p className="small muted">Forgotten most often in the last 30 days.</p>
          {!hardest.length && <p className="muted" style={{ marginTop: 14 }}>Nothing yet. Keep reviewing and they’ll show here.</p>}
          {hardest.map(({ card, n }) => (
            <Link key={card!.id} to={`/card/${card!.id}`} className="listrow" style={{ padding: '10px 0', textDecoration: 'none' }}>
              <span className="grow"><strong>{card!.front}</strong><small>forgot {n} {n === 1 ? 'time' : 'times'}</small></span><span className="link">Edit</span>
            </Link>
          ))}
        </div>
        <div className="card">
          <h2>Coming up</h2>
          <p className="small muted">Reviews due over the next 7 days, so no day is a surprise.</p>
          <div className="chart" style={{ height: 140 }} role="img" aria-label={`Due: ${forecast.map((f) => `${f.label} ${f.n}`).join(', ')}`}>
            {forecast.map((f, i) => (
              <div className="barcol" key={f.label}>
                <span>{f.n}</span>
                <i style={{ height: `${Math.max(3, (f.n / fmax) * 100)}px`, background: i === 0 ? 'var(--green)' : '#a7dcc5' }} />
                <span>{f.label}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
