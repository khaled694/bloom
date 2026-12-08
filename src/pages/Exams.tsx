import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarDays, Clock, Flag, Play } from 'lucide-react'
import { db } from '../db/db'
import type { Card, ExamResult, Subject } from '../db/types'
import { useExams, useGoals, useSubjectStats } from '../hooks/data'
import { buildQuiz, type Question } from '../lib/quiz'
import { daysUntil, formatDuration, shortDate } from '../lib/dates'
import { Empty, Progress } from '../components/ui'

export function ExamsHub() {
  const [params] = useSearchParams()
  const stats = useSubjectStats()
  const goals = useGoals()
  const exams = useExams()
  const nav = useNavigate()
  const [subject, setSubject] = useState(params.get('subject') ?? '')
  const [count, setCount] = useState(20)
  const [minutes, setMinutes] = useState(30)
  const [open, setOpen] = useState<number | null>(null)
  const upcoming = goals?.filter((g) => daysUntil(g.date) >= 0) ?? []
  const name = (id: string) => stats?.find((s) => s.subject.id === id)?.subject.name ?? 'Mixed'
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow muted" style={{ marginBottom: 8 }}>Your learning space</div><h1>Exams</h1><p>Build confidence before the real thing.</p></div>
        <Link className="btn" to="/planner"><CalendarDays size={17} />Plan an exam</Link>
      </div>
      <div className="grid2">
        <div className="card yellow" style={{ border: 0 }}>
          <div className="row between"><span className="eyebrow">Upcoming</span><CalendarDays size={20} aria-hidden /></div>
          {upcoming.length ? upcoming.slice(0, 2).map((g) => {
            const ev = stats?.find((s) => s.subject.id === g.subjectId)?.ev
            return (
              <div key={g.id} style={{ marginTop: 14 }}>
                <h2 style={{ fontSize: 28 }}>{g.name}</h2>
                <p className="muted">{g.date} · {daysUntil(g.date) === 0 ? 'today' : `in ${daysUntil(g.date)} days`} · {name(g.subjectId)}</p>
                <div style={{ margin: '12px 0' }}><Progress value={ev?.progress ?? 0} label="Readiness" color="#b88927" /></div>
              </div>
            )
          }) : <p style={{ marginTop: 14 }}>No exam dates yet. Add one in the planner and Bloom will pace you.</p>}
          <Link className="btn" to="/planner" style={{ marginTop: 8 }}>View study plan</Link>
        </div>
        <div className="card lav" style={{ border: 0 }}>
          <div className="row between"><span className="eyebrow">Practice exam</span><Clock size={20} aria-hidden /></div>
          <h2 style={{ fontSize: 28, margin: '14px 0 6px' }}>Mock exam</h2>
          <p className="muted">Timed, no hints, results after you submit. Doesn’t change your card schedule.</p>
          <div className="row wrap" style={{ margin: '14px 0' }}>
            <select className="input" style={{ width: 200 }} aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="">All subjects</option>{stats?.map((s) => <option key={s.subject.id} value={s.subject.id}>{s.subject.name}</option>)}
            </select>
            <select className="input" style={{ width: 140 }} aria-label="Questions" value={count} onChange={(e) => setCount(Number(e.target.value))}>{[10, 20, 30, 50].map((n) => <option key={n} value={n}>{n} questions</option>)}</select>
            <select className="input" style={{ width: 130 }} aria-label="Time limit" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>{[0, 10, 20, 30, 45, 60, 90].map((n) => <option key={n} value={n}>{n ? `${n} min` : 'Untimed'}</option>)}</select>
          </div>
          <button className="btn" onClick={() => nav(`/exams/run?n=${count}&min=${minutes}${subject ? `&subject=${subject}` : ''}`)}><Play size={17} />Start mock exam</button>
        </div>
      </div>
      <section className="section card list">
        <div className="row between" style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)' }}><h2>Exam history</h2><span className="small muted">Open a result for its topic report</span></div>
        {!exams?.length && <p className="muted" style={{ padding: 20 }}>No mock exams yet.</p>}
        {exams?.map((x) => {
          const pct = Math.round((x.correct / Math.max(1, x.total)) * 100)
          return (
            <div key={x.id} style={{ borderBottom: '1px solid var(--line)' }}>
              <button className="listrow wide" style={{ border: 0, background: 'transparent', textAlign: 'left' }} aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id!)}>
                <span className={`sub-icon ${pct >= 70 ? 'mint' : 'peach'}`} style={{ width: 52, height: 52, fontWeight: 800, fontFamily: 'var(--font-head)' }}>{pct}%</span>
                <span className="grow"><strong>{x.name}</strong><small>{shortDate(x.takenAt)} · {x.correct} of {x.total} correct · {formatDuration(x.durationMs)}</small></span>
                <span className="link">{open === x.id ? 'Hide report' : 'Topic report'}</span>
              </button>
              {open === x.id && (
                <div className="grid3" style={{ padding: '0 20px 18px 86px' }}>
                  {x.topics.map((t) => (
                    <div key={t.name}><div className="row between small"><span>{t.name}</span><b>{t.correct}/{t.total}</b></div><Progress value={(t.correct / t.total) * 100} label={t.name} color={t.correct / t.total < 0.65 ? 'var(--again)' : 'var(--good)'} /></div>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </section>
    </>
  )
}

export function ExamRun() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const subjectId = params.get('subject')
  const n = Number(params.get('n') ?? 20)
  const limit = Number(params.get('min') ?? 30) * 60_000
  const [data, setData] = useState<{ qs: Question[]; subjects: Subject[] } | null>(null)
  const [i, setI] = useState(0)
  const [answers, setAnswers] = useState<Record<number, number>>({})
  const [flags, setFlags] = useState<number[]>([])
  const [now, setNow] = useState(Date.now())
  const [result, setResult] = useState<ExamResult | null>(null)
  const [leaving, setLeaving] = useState(false)
  const started = useRef(Date.now())

  useEffect(() => {
    Promise.all([db.cards.toArray(), db.subjects.toArray()]).then(([all, subjects]) => {
      const cards: Card[] = subjectId ? all.filter((c) => c.subjectId === subjectId) : all
      setData({ qs: buildQuiz(cards, n, cards.length >= 4 ? cards : all), subjects })
      started.current = Date.now()
    })
  }, [subjectId, n])
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])

  const left = limit ? Math.max(0, limit - (now - started.current)) : 0
  const submit = async () => {
    if (!data || result) return
    const correct = data.qs.filter((q, k) => answers[k] === q.correct).length
    const by = new Map<string, { correct: number; total: number }>()
    data.qs.forEach((q, k) => {
      const topic = q.card.tags[0] ?? data.subjects.find((s) => s.id === q.card.subjectId)?.name ?? 'General'
      const t = by.get(topic) ?? { correct: 0, total: 0 }
      t.total++; if (answers[k] === q.correct) t.correct++
      by.set(topic, t)
    })
    const res: ExamResult = {
      name: `${subjectId ? data.subjects.find((s) => s.id === subjectId)?.name : 'Mixed'} mock exam`,
      subjectId: subjectId ?? 'mixed', takenAt: Date.now(), correct, total: data.qs.length, durationMs: Date.now() - started.current,
      topics: [...by.entries()].map(([name, v]) => ({ name, ...v })),
    }
    res.id = (await db.exams.add(res)) as number
    setResult(res)
  }
  useEffect(() => { if (limit && left === 0 && data && !result) submit() })
  const qs = useMemo(() => data?.qs ?? [], [data])

  if (!data) return null
  if (qs.length < 2) return <div className="studywrap"><Empty>You need at least 4 cards for a mock exam. <Link className="link" to="/add">Add cards</Link></Empty></div>
  if (result) {
    const pct = Math.round((result.correct / result.total) * 100)
    return (
      <div className="studywrap" style={{ maxWidth: 900 }}>
        <div className="card" style={{ padding: 30 }}>
          <div className="eyebrow muted">Mock exam report</div>
          <h1 style={{ margin: '10px 0' }}>{result.correct} of {result.total} correct · {pct}%</h1>
          <p className="muted">Time: {formatDuration(result.durationMs)}</p>
          <div className="stack section">
            {qs.map((q, k) => {
              const ok = answers[k] === q.correct
              return (
                <div key={k} className="card flat" style={{ borderLeft: 0 }}>
                  <div className="row between"><strong>{k + 1}. {q.card.front}</strong><span className={ok ? 'chip' : 'chip danger'} style={ok ? undefined : { background: 'var(--peach)' }}>{ok ? 'Correct' : answers[k] === undefined ? 'Not answered' : 'Incorrect'}</span></div>
                  {!ok && <p className="small" style={{ marginTop: 6 }}>Correct answer: {q.options[q.correct]}{answers[k] !== undefined ? ` · You chose: ${q.options[answers[k]]}` : ''}</p>}
                </div>
              )
            })}
          </div>
          <div className="row section"><Link className="btn" to="/exams">Back to exams</Link><Link className="ghost" to="/study">Review due cards</Link></div>
        </div>
      </div>
    )
  }
  const q = qs[i]
  const mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000)
  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)' }}>
      <header className="row wrap" style={{ padding: '14px 28px', borderBottom: '1px solid var(--line)', background: 'var(--paper)' }}>
        <div className="grow"><strong>Mock exam</strong><div className="small muted">{qs.length} questions · results after you submit</div></div>
        {limit > 0 && <div role="timer" aria-label={`Time remaining ${mm} minutes`} className="ghost mono"><Clock size={16} />{String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}</div>}
        {leaving ? (<><span className="small">Leave? Answers will be lost.</span><button className="ghost danger" onClick={() => nav('/exams')}>Yes, leave</button><button className="ghost" onClick={() => setLeaving(false)}>Stay</button></>) : <button className="ghost" onClick={() => setLeaving(true)}>Leave</button>}
        <button className="btn" onClick={submit}>Submit exam</button>
      </header>
      <div className="row wrap" style={{ alignItems: 'flex-start', gap: 28, padding: 32, maxWidth: 1200, margin: '0 auto' }}>
        <main className="grow" style={{ minWidth: 300 }}>
          <div className="row between small muted"><span>Question {i + 1} of {qs.length}</span><span>{Object.keys(answers).length} answered · {flags.length} flagged</span></div>
          <h1 style={{ fontSize: 26, fontWeight: 700, margin: '16px 0' }}>{q.card.front}</h1>
          {q.card.code && <pre className="code">{q.card.code}</pre>}
          {q.card.imageFront && <img src={q.card.imageFront} alt="" style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 12 }} />}
          <div role="radiogroup" aria-label="Answer options">
            {q.options.map((o, k) => (
              <button key={k} role="radio" aria-checked={answers[i] === k} className="answer" style={answers[i] === k ? { borderColor: 'var(--green)', background: 'var(--soft)' } : undefined} onClick={() => setAnswers((a) => ({ ...a, [i]: k }))}>
                <span className="letter" style={{ background: answers[i] === k ? 'var(--green)' : undefined, color: answers[i] === k ? 'var(--on)' : undefined }}>{'ABCD'[k]}</span><span className="grow">{o}</span>
              </button>
            ))}
          </div>
          <div className="row wrap" style={{ marginTop: 14 }}>
            <button className="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>Previous</button>
            <button className="btn" disabled={i === qs.length - 1} onClick={() => setI(i + 1)}>Next question</button>
            <div className="grow" />
            <button className="ghost" aria-pressed={flags.includes(i)} onClick={() => setFlags((f) => (f.includes(i) ? f.filter((x) => x !== i) : [...f, i]))} style={flags.includes(i) ? { background: 'var(--yellow)' } : undefined}><Flag size={16} />{flags.includes(i) ? 'Flagged' : 'Flag for review'}</button>
          </div>
        </main>
        <aside className="card" aria-label="Question navigator" style={{ width: 280 }}>
          <strong>Questions</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginTop: 12 }}>
            {qs.map((_, k) => {
              const ans = answers[k] !== undefined
              return (
                <button key={k} aria-label={`Question ${k + 1}${ans ? ', answered' : ', not answered'}${flags.includes(k) ? ', flagged' : ''}`} aria-current={k === i ? 'step' : undefined} onClick={() => setI(k)}
                  style={{ height: 42, borderRadius: 10, border: `2px solid ${k === i ? 'var(--easy)' : ans ? 'var(--green)' : 'var(--line)'}`, background: ans ? 'var(--green)' : 'var(--paper)', color: ans ? 'var(--on)' : 'var(--ink)', fontWeight: 600, position: 'relative' }}>
                  {k + 1}{flags.includes(k) && <span style={{ position: 'absolute', top: 1, right: 4, fontSize: 10 }}>⚑</span>}
                </button>
              )
            })}
          </div>
          <p className="small muted" style={{ marginTop: 12 }}>Filled = answered · outline = not answered · ⚑ = flagged. No animations, sounds or rewards in exam view.</p>
        </aside>
      </div>
    </div>
  )
}
