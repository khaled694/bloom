import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Play, Plus, Trash2 } from 'lucide-react'
import { db, uid } from '../db/db'
import { useCards, useGoals, useSubjects } from '../hooks/data'
import { DAY, daysUntil, isoDate, longDate } from '../lib/dates'
import { notify } from '../store/ui'
import { Modal } from '../components/ui'
import type { Goal } from '../db/types'

export default function Planner() {
  const goals = useGoals()
  const subjects = useSubjects()
  const cards = useCards()
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [sel, setSel] = useState(isoDate())
  const [editing, setEditing] = useState<Goal | 'new' | null>(null)

  const dueByDay = useMemo(() => {
    const m = new Map<string, number>()
    cards?.forEach((c) => { if (!c.suspended && c.mem.state !== 0) { const k = isoDate(Math.max(c.mem.due, Date.now())); m.set(k, (m.get(k) ?? 0) + 1) } })
    return m
  }, [cards])

  const first = month
  const offset = (first.getDay() + 6) % 7
  const daysIn = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const today = isoDate()
  const selGoals = goals?.filter((g) => g.date === sel) ?? []
  const selDue = dueByDay.get(sel) ?? 0
  const next = goals?.find((g) => daysUntil(g.date) >= 0)

  const plan = (g: Goal) => {
    const days = Math.max(1, daysUntil(g.date))
    const sc = cards?.filter((c) => c.subjectId === g.subjectId && !c.suspended) ?? []
    const fresh = sc.filter((c) => c.mem.state === 0).length
    return { days, fresh, perDay: Math.ceil(fresh / days), total: sc.length }
  }

  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow muted" style={{ marginBottom: 8 }}>Your learning space</div><h1>Study planner</h1><p>Give your goals a little structure.</p></div>
        <button className="btn" onClick={() => setEditing('new')}><Plus size={17} />Add exam or goal</button>
      </div>
      <div className="grid2" style={{ gridTemplateColumns: 'minmax(0, 1.5fr) minmax(280px, 1fr)', alignItems: 'start' }}>
        <div className="card">
          <div className="row between" style={{ marginBottom: 14 }}>
            <h2>{month.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h2>
            <div className="row" style={{ gap: 6 }}>
              <button className="iconbtn" aria-label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft size={18} /></button>
              <button className="iconbtn" aria-label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight size={18} /></button>
            </div>
          </div>
          <div className="calendar">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="small muted" style={{ textAlign: 'center' }}>{d}</div>)}
            {Array.from({ length: offset }, (_, i) => <div key={`b${i}`} />)}
            {Array.from({ length: daysIn }, (_, i) => {
              const iso = isoDate(new Date(first.getFullYear(), first.getMonth(), i + 1))
              const g = goals?.filter((x) => x.date === iso) ?? []
              const due = dueByDay.get(iso) ?? 0
              return (
                <button key={iso} className={`day${iso === today ? ' today' : ''}${iso === sel ? ' sel' : ''}`} onClick={() => setSel(iso)} aria-pressed={iso === sel} aria-label={`${iso}${g.length ? `, ${g.map((x) => x.name).join(', ')}` : ''}${due ? `, ${due} cards due` : ''}`}>
                  <strong style={{ color: iso < today ? 'var(--muted)' : undefined }}>{i + 1}</strong>
                  {g.map((x) => <span key={x.id} className="tag" style={{ background: 'var(--yellow)' }}>{x.name}</span>)}
                  {due > 0 && iso >= today && <span className="tag" style={{ background: 'var(--lilac)' }}>{due} {due === 1 ? 'card' : 'cards'}</span>}
                </button>
              )
            })}
          </div>
          <div className="row wrap small muted" style={{ marginTop: 14 }}>
            <span className="row" style={{ gap: 6 }}><span className="dot" style={{ background: 'var(--lilac)', borderRadius: 3 }} />Reviews due</span>
            <span className="row" style={{ gap: 6 }}><span className="dot" style={{ background: 'var(--yellow)', borderRadius: 3 }} />Exam or goal</span>
            <span className="row" style={{ gap: 6 }}><span className="dot" style={{ border: '2px solid var(--green)', borderRadius: 3 }} />Today</span>
          </div>
        </div>
        <div className="stack" style={{ gap: 16 }}>
          <div className="card soft" style={{ border: 0 }}>
            <div className="eyebrow">{sel === today ? 'Today · ' : ''}{longDate(new Date(sel + 'T12:00'))}</div>
            <h2 style={{ margin: '8px 0' }}>{selGoals[0]?.name ?? (selDue ? `${selDue} ${selDue === 1 ? 'card' : 'cards'} due` : 'Free day')}</h2>
            <p className="muted">{selGoals.length ? 'Light review only on exam day. You have prepared well.' : selDue ? 'Your reviews are waiting whenever you like.' : 'Nothing planned. Rest is part of learning.'}</p>
            {sel === today && <Link className="btn" to="/study" style={{ marginTop: 12 }}><Play size={16} />Start reviews</Link>}
          </div>
          {next && (() => {
            const p = plan(next)
            return (
              <div className="card">
                <h2>Your next milestone</h2>
                <p className="muted" style={{ marginTop: 4 }}>{next.name} · {next.date} · {p.days} days left</p>
                <p style={{ marginTop: 12 }}>{p.fresh ? <>To finish all {p.fresh} new cards in time, learn about <b>{p.perDay} new {p.perDay === 1 ? 'card' : 'cards'} a day</b>, plus your reviews.</> : <>Every card in this subject has been started. Keep up with your reviews and try a mock exam before the day.</>} Plan for about {next.minutesPerDay} minutes a day.</p>
                <div className="row wrap" style={{ marginTop: 12 }}>
                  <button className="ghost" onClick={() => setEditing(next)}>Edit goal</button>
                  <Link className="link" to={`/study?subject=${next.subjectId}`}>Study {subjects?.find((s) => s.id === next.subjectId)?.name}</Link>
                </div>
              </div>
            )
          })()}
          <div className="card list">
            <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--line)' }}><h3>All goals</h3></div>
            {!goals?.length && <p className="muted" style={{ padding: 18 }}>No goals yet.</p>}
            {goals?.map((g) => (
              <button key={g.id} className="listrow wide" style={{ border: 0, background: 'transparent', textAlign: 'left' }} onClick={() => setEditing(g)}>
                <span className="grow"><strong>{g.name}</strong><small>{g.date} · {subjects?.find((s) => s.id === g.subjectId)?.name}</small></span>
                <span className="small muted">{daysUntil(g.date) >= 0 ? `in ${daysUntil(g.date)} d` : 'done'}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
      {editing && <GoalDialog goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

function GoalDialog({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const subjects = useSubjects()
  const [name, setName] = useState(goal?.name ?? '')
  const [subjectId, setSubjectId] = useState(goal?.subjectId ?? '')
  const [date, setDate] = useState(goal?.date ?? isoDate(Date.now() + 14 * DAY))
  const [minutes, setMinutes] = useState(goal?.minutesPerDay ?? 25)
  const sid = subjectId || subjects?.[0]?.id || ''
  return (
    <Modal title={goal ? 'Edit goal' : 'New exam or goal'} onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        await db.goals.put({ id: goal?.id ?? uid(), name: name.trim(), subjectId: sid, date, minutesPerDay: minutes })
        notify('Goal saved'); onClose()
      }}>
        <label className="field"><span>Name</span><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. CCNA exam" /></label>
        <label className="field"><span>Subject</span><select value={sid} onChange={(e) => setSubjectId(e.target.value)}>{subjects?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="field"><span>Date</span><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
        <label className="field"><span>Time per day · {minutes} min</span><input type="range" min={5} max={120} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ padding: 0 }} /></label>
        <div className="row"><button className="btn grow" type="submit">Save goal</button>{goal && <button type="button" className="ghost danger" onClick={async () => { await db.goals.delete(goal.id); notify('Goal removed'); onClose() }}><Trash2 size={16} />Remove</button>}</div>
      </form>
    </Modal>
  )
}
