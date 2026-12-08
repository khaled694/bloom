import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, FileText, Play, Sprout } from 'lucide-react'
import { GardenArt, HeroArt } from '../components/Art'
import { Progress, SubjectTile } from '../components/ui'
import { useDue, useGoals, useLogs, useSubjectStats } from '../hooks/data'
import { resolvedDark, useSettings } from '../store/settings'
import { dayStart, DAY, daysUntil } from '../lib/dates'

const MODE_LABEL = { focus: 'Focus mode', balanced: 'Balanced mode', playful: 'Playful mode' } as const
const NEXT_MODE = { focus: 'balanced', balanced: 'playful', playful: 'focus' } as const

export default function Dashboard() {
  const { mode, set, theme } = useSettings()
  const due = useDue()
  const stats = useSubjectStats()
  const logs = useLogs()
  const goals = useGoals()
  const goal = goals?.find((g) => daysUntil(g.date) >= 0)
  const goalStats = stats?.find((s) => s.subject.id === goal?.subjectId)

  const today = dayStart()
  const doneToday = logs?.filter((l) => l.reviewedAt >= today).length ?? 0
  const total = (due?.total ?? 0) + doneToday
  const week = useMemo(() => {
    const start = today - 6 * DAY
    return Array.from({ length: 7 }, (_, i) => {
      const d = start + i * DAY
      const n = logs?.filter((l) => l.reviewedAt >= d && l.reviewedAt < d + DAY).length ?? 0
      return { d, n, label: new Date(d).toLocaleDateString('en-GB', { weekday: 'narrow' }) }
    })
  }, [logs, today])
  const weekTotal = week.reduce((a, b) => a + b.n, 0)
  const max = Math.max(5, ...week.map((w) => w.n))
  const barColors = ['#a992e3', '#f1ad79', '#88bba0']
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <>
      <div className="pagehead">
        <div>
          <div className="eyebrow muted" style={{ marginBottom: 8 }}>Your learning space</div>
          <h1>Make today count.</h1>
          <p>{greeting}. A little curiosity goes a long way.</p>
        </div>
        <button className="chip" onClick={() => set({ mode: NEXT_MODE[mode] })} title="Switch between Focus, Balanced and Playful"><Sprout size={16} aria-hidden />{MODE_LABEL[mode]}</button>
      </div>

      <div className="dash-top">
        <div className="hero">
          <div className="hero-content">
            <div className="eyebrow">Your daily mission</div>
            {due === undefined ? <h2>&nbsp;<br />&nbsp;</h2> : due.total > 0 ? (
              <h2>{due.total} {due.total === 1 ? 'card' : 'cards'}<br />ready to grow.</h2>
            ) : (
              <h2>All caught up.<br />Lovely work.</h2>
            )}
            <p>{due?.total ? `${due.review} to review · ${due.fresh} new${due.learning ? ` · ${due.learning} learning` : ''}. One small session, a stronger memory.` : 'Nothing is due right now. Add new cards or practise with a quiz.'}</p>
            <div style={{ maxWidth: 190, marginBottom: 16 }}><Progress value={total ? (doneToday / total) * 100 : 100} label="Today’s progress" /></div>
            {due?.total ? (
              <Link to="/study" className="btn"><Play size={17} aria-hidden />Start studying</Link>
            ) : (
              <Link to="/practice" className="btn"><Play size={17} aria-hidden />Practise anyway</Link>
            )}
          </div>
          <HeroArt />
        </div>
        <div className="card challenge">
          <div className="row between"><span className="eyebrow">Next challenge</span><FileText size={20} aria-hidden /></div>
          {goal ? (
            <>
              <div>
                <h2>{goal.name}</h2>
                <p className="muted">{goal.date} · {daysUntil(goal.date) === 0 ? 'today' : `in ${daysUntil(goal.date)} days`} · {goalStats?.ev.progress ?? 0}% covered</p>
              </div>
              <Progress value={goalStats?.ev.progress ?? 0} label="Exam readiness" color="#b88927" />
              <Link to="/planner" className="link">See your study plan <ArrowRight size={17} /></Link>
            </>
          ) : (
            <>
              <div><h2>No exam planned</h2><p className="muted">Add an exam date and Bloom will pace your reviews.</p></div>
              <Link to="/planner" className="link">Plan an exam <ArrowRight size={17} /></Link>
            </>
          )}
        </div>
      </div>

      <section className="section">
        <div className="section-title"><h2>Your subjects</h2><Link to="/library" className="link">View library <ArrowRight size={17} /></Link></div>
        <div className="grid3">
          {stats?.slice(0, 3).map((s) => <SubjectTile key={s.subject.id} subject={s.subject} due={s.due} fresh={s.fresh} progress={s.ev.progress} />)}
        </div>
      </section>

      <section className="section dash-bottom">
        <div className="card">
          <div className="section-title"><h2>Learning rhythm</h2><span className="chip">This week</span></div>
          <div className="row between">
            <div><strong style={{ fontSize: 28, fontFamily: 'var(--font-head)' }}>{weekTotal}</strong><div className="small muted">cards reviewed</div></div>
            <div className="small muted">{doneToday ? `${doneToday} today` : 'Rest days never cost progress'}</div>
          </div>
          <div className="chart" role="img" aria-label={`Cards reviewed per day: ${week.map((w) => `${new Date(w.d).toLocaleDateString('en-GB', { weekday: 'short' })} ${w.n}`).join(', ')}`}>
            {week.map((w, i) => (
              <div className="barcol" key={w.d}>
                <i style={{ height: `${Math.max(4, (w.n / max) * 100)}px`, background: w.n ? barColors[i % 3] : 'var(--track)' }} />
                <span>{w.label}</span>
              </div>
            ))}
          </div>
        </div>
        <Link to="/garden" className="card garden-preview hide-focus">
          <GardenArt dark={resolvedDark(theme)} plants={(stats ?? []).map((s) => ({ id: s.subject.id, name: s.subject.name, color: s.subject.color, stage: s.ev.stage }))} />
          <div className="garden-text">
            <div><h3>Your knowledge garden</h3><span className="small muted">Every concept is a new leaf.</span></div>
            <span className="link">Explore <ArrowRight size={17} /></span>
          </div>
        </Link>
      </section>
    </>
  )
}
