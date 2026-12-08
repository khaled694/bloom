import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Layers, Shapes, Sparkles, Timer, Volume2 } from 'lucide-react'
import { db } from '../db/db'
import type { Card, ReviewLog, Subject } from '../db/types'
import { useSubjectStats } from '../hooks/data'
import { buildQuiz, shortAnswer, shuffle } from '../lib/quiz'
import { Empty, Progress, SubjectTile } from '../components/ui'
import { canSpeak, speak, subjectLang } from '../lib/speech'

function useSubjectCards(subjectId: string | null) {
  const [data, setData] = useState<{ cards: Card[]; all: Card[]; logs: ReviewLog[]; subject?: Subject } | null>(null)
  useEffect(() => {
    Promise.all([db.cards.toArray(), subjectId ? db.subjects.get(subjectId) : Promise.resolve(undefined), db.logs.toArray()]).then(([all, subject, logs]) => {
      setData({ all, subject, logs, cards: subjectId ? all.filter((c) => c.subjectId === subjectId) : all })
    })
  }, [subjectId])
  return data
}

function SubjectPicker({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const stats = useSubjectStats()
  return (
    <select className="input" style={{ width: 240 }} aria-label="Subject" value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">All subjects</option>
      {stats?.map((s) => <option key={s.subject.id} value={s.subject.id}>{s.subject.name}</option>)}
    </select>
  )
}

export function PracticeHub() {
  const stats = useSubjectStats()
  const nav = useNavigate()
  const [subject, setSubject] = useState<string | null>(null)
  const q = subject ? `?subject=${subject}` : ''
  const games = [
    { n: 'Flashcards', t: 'Review what’s due with spaced repetition.', icon: Layers, c: 'lav', to: `/study${q}` },
    { n: 'Quick quiz', t: 'Ten multiple-choice questions from your cards.', icon: Sparkles, c: 'mint', to: `/practice/quiz${q}` },
    { n: 'Matching', t: 'Pair each term with its meaning.', icon: Shapes, c: 'peach', to: `/practice/match${q}` },
    { n: 'Listen & spell', t: 'Hear a word, type it, see every letter you missed.', icon: Volume2, c: 'blue', to: `/practice/spell${q}` },
    { n: 'Mock exam', t: 'Timed, calm, no hints. Results at the end.', icon: Timer, c: 'yellow', to: `/exams${q}` },
  ]
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow muted" style={{ marginBottom: 8 }}>Your learning space</div><h1>Practice &amp; play</h1><p>Choose the way you want to learn today.</p></div>
        <SubjectPicker value={subject} onChange={setSubject} />
      </div>
      <div className="autogrid">
        {games.map((g) => (
          <button key={g.n} className={`subject ${g.c}`} onClick={() => nav(g.to)}>
            <span className="sub-icon"><g.icon size={22} aria-hidden /></span>
            <span className="name">{g.n}</span>
            <small>{g.t}</small>
            <span className="row" style={{ fontWeight: 700, marginTop: 'auto', gap: 6 }}>Start <ArrowRight size={16} /></span>
          </button>
        ))}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>Quizzes and games are extra practice. Only flashcard reviews change your schedule.</p>
      <section className="section">
        <div className="section-title"><h2>Or study one subject</h2></div>
        <div className="grid3">{stats?.map((s) => <SubjectTile key={s.subject.id} subject={s.subject} due={s.due} fresh={s.fresh} progress={s.ev.progress} to={`/study?subject=${s.subject.id}`} />)}</div>
      </section>
    </>
  )
}

export function Quiz() {
  const [params] = useSearchParams()
  const subjectId = params.get('subject')
  const data = useSubjectCards(subjectId)
  const [seed, setSeed] = useState(0)
  const questions = useMemo<ReturnType<typeof buildQuiz>>(() => (data ? buildQuiz(data.cards, 10, data.cards.length >= 4 ? data.cards : data.all, Math.random, data.logs) : []), [data, seed])
  const [i, setI] = useState(0)
  const [answer, setAnswer] = useState(-1)
  const [score, setScore] = useState(0)
  const restart = () => { setSeed((s) => s + 1); setI(0); setAnswer(-1); setScore(0) }
  const choose = (n: number) => { if (answer !== -1) return; setAnswer(n); if (n === questions[i].correct) setScore((s) => s + 1) }
  const next = () => { setI((x) => x + 1); setAnswer(-1) }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const q = questions[i]
      if (!q) return
      const n = ['1', '2', '3', '4'].indexOf(e.key)
      if (answer === -1 && n >= 0 && n < q.options.length) choose(n)
      else if (answer !== -1 && (e.key === 'Enter' || e.code === 'Space')) { e.preventDefault(); next() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!data) return null
  if (questions.length < 2) return <Empty>You need at least 4 cards to make a quiz. <Link className="link" to="/add">Add cards</Link></Empty>
  const done = i >= questions.length

  if (done) return (
    <div className="studywrap"><div className="card" style={{ textAlign: 'center', padding: 36 }}>
      <div className="flash-icon"><Sparkles size={30} /></div>
      <h1>Challenge complete!</h1>
      <p className="muted" style={{ margin: 12 }}>You answered {score} of {questions.length} correctly.</p>
      <div className="row wrap" style={{ justifyContent: 'center' }}><button className="btn" onClick={restart}>Try another round</button><Link className="ghost" to="/practice">Back to practice</Link></div>
    </div></div>
  )
  const q = questions[i]
  return (
    <div className="studywrap">
      <div className="study-top"><Link className="link" to="/practice"><ArrowLeft size={17} /> Practice</Link><span className="chip">{data.subject?.name ?? 'All subjects'} · Quick quiz</span><span className="muted small">{i + 1} / {questions.length}</span></div>
      <Progress value={((i + (answer !== -1 ? 1 : 0)) / questions.length) * 100} label="Quiz progress" />
      <div className="card section" style={{ padding: 26 }}>
        <div className="eyebrow muted">Choose one answer · keys 1–4</div>
        <h2 style={{ fontSize: 25, margin: '14px 0 18px' }}>{q.card.front}</h2>
        {q.card.code && <pre className="code" style={{ marginBottom: 12 }}>{q.card.code}</pre>}
        {q.card.imageFront && <img src={q.card.imageFront} alt="" style={{ maxWidth: '100%', maxHeight: 200, borderRadius: 12 }} />}
        <div role="radiogroup" aria-label="Answers">
          {q.options.map((o, n) => {
            const cls = answer === -1 ? '' : n === q.correct ? 'correct' : n === answer ? 'incorrect' : ''
            return (
              <button key={n} role="radio" aria-checked={answer === n} className={`answer ${cls}`} disabled={answer !== -1} onClick={() => choose(n)}>
                <span className="letter">{'ABCD'[n]}</span><span className="grow">{o}</span>
                {answer !== -1 && n === q.correct && <><Check size={18} aria-hidden /><span className="sr-only">Correct answer</span></>}
                {answer === n && n !== q.correct && <span className="small">Your answer</span>}
              </button>
            )
          })}
        </div>
        {answer !== -1 && (
          <div role="status" className={`card flat ${answer === q.correct ? 'mint' : 'peach'}`} style={{ margin: '16px 0', border: 0 }}>
            <strong>{answer === q.correct ? 'That’s right!' : 'A chance to learn.'}</strong>
            <p style={{ whiteSpace: 'pre-wrap' }}>{q.card.back}{q.card.example ? `\n${q.card.example}` : ''}</p>
          </div>
        )}
        {answer !== -1 && <button className="btn wide" onClick={next}>{i === questions.length - 1 ? 'See results' : 'Next question'} <ArrowRight size={17} /></button>}
      </div>
    </div>
  )
}

export function Match() {
  const [params] = useSearchParams()
  const subjectId = params.get('subject')
  const data = useSubjectCards(subjectId)
  const [seed, setSeed] = useState(0)
  const tiles = useMemo(() => {
    if (!data) return []
    const picked = shuffle(data.cards.filter((c) => c.back.trim() && !c.suspended)).slice(0, 6)
    return shuffle(picked.flatMap((c) => [{ key: `${c.id}-f`, pair: c.id, text: c.front }, { key: `${c.id}-b`, pair: c.id, text: shortAnswer(c.back, 70) }]))
  }, [data, seed])
  const [sel, setSel] = useState<number | null>(null)
  const [done, setDone] = useState<number[]>([])
  const [wrong, setWrong] = useState<number[]>([])
  const [moves, setMoves] = useState(0)
  if (!data) return null
  if (tiles.length < 4) return <Empty>You need at least 2 cards for matching. <Link className="link" to="/add">Add cards</Link></Empty>
  const pick = (n: number) => {
    if (done.includes(n)) return
    if (sel === null) { setSel(n); setWrong([]); return }
    if (sel === n) { setSel(null); return }
    setMoves((m) => m + 1)
    if (tiles[sel].pair === tiles[n].pair) { setDone((d) => [...d, sel, n]); setSel(null) }
    else { setWrong([sel, n]); setSel(null) }
  }
  const finished = done.length === tiles.length
  return (
    <div className="studywrap">
      <div className="study-top"><Link className="link" to="/practice"><ArrowLeft size={17} /> Practice</Link><span className="chip">{data.subject?.name ?? 'All subjects'} · Matching</span><span className="muted small">{done.length / 2} / {tiles.length / 2} pairs</span></div>
      <Progress value={(done.length / tiles.length) * 100} label="Pairs found" />
      <div className="card section">
        <h2>{finished ? `All pairs found in ${moves} moves!` : 'Find the matching pairs.'}</h2>
        <p className="muted" role="status" style={{ margin: '8px 0 16px' }}>{wrong.length ? 'Not a match. Try another pair.' : 'Select a term, then its meaning.'}</p>
        <div className="gameboard">
          {tiles.map((t, n) => (
            <button key={t.key} className={`tile${sel === n ? ' selected' : ''}${done.includes(n) ? ' done' : ''}${wrong.includes(n) ? ' wrong' : ''}`} aria-pressed={sel === n} disabled={done.includes(n)} onClick={() => pick(n)}>
              {done.includes(n) && <span className="sr-only">Matched: </span>}{t.text}
            </button>
          ))}
        </div>
        {finished && <div className="section row"><button className="btn" onClick={() => { setSeed((s) => s + 1); setDone([]); setSel(null); setMoves(0) }}>Play again</button><Link className="ghost" to="/practice">Back to practice</Link></div>}
      </div>
    </div>
  )
}

/* ---------- Listen & spell ---------- */

/** Marks which letters of `target` the typed answer got right, using the longest common subsequence
 *  so one missing or extra letter doesn't mark everything after it as wrong. */
export function markLetters(target: string, typed: string): { ch: string; ok: boolean }[] {
  const a = [...target], b = [...typed.trim().replace(/\s+/g, ' ')]
  const A = a.map((c) => c.toLowerCase()), B = b.map((c) => c.toLowerCase())
  const dp = Array.from({ length: A.length + 1 }, () => new Array<number>(B.length + 1).fill(0))
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const ok = new Array<boolean>(A.length).fill(false)
  let i = 0, j = 0
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { ok[i] = true; i++; j++ } else if (dp[i + 1][j] >= dp[i][j + 1]) i++; else j++
  }
  const optionalTo = target.toLowerCase().startsWith('to ') && !typed.trim().toLowerCase().startsWith('to')
  return a.map((ch, k) => ({ ch, ok: ok[k] || ch === ' ' || (optionalTo && k < 3) }))
}

const normSpell = (s: string) => s.trim().toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').replace(/^to /, '')

export function Spell() {
  const [params] = useSearchParams()
  const subjectId = params.get('subject')
  const [pool, setPool] = useState<{ card: Card; lang: string }[] | null>(null)
  const [seed, setSeed] = useState(0)
  const [i, setI] = useState(0)
  const [typed, setTyped] = useState('')
  const [checked, setChecked] = useState(false)
  const [score, setScore] = useState(0)
  const [helped, setHelped] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    Promise.all([db.cards.toArray(), db.subjects.toArray()]).then(([cards, subjects]) => {
      const langOf = new Map(subjects.map((s) => [s.id, subjectLang(s)]))
      const ok = cards.filter((c) => !c.suspended && langOf.get(c.subjectId) && (!subjectId || c.subjectId === subjectId) && c.front.length <= 40)
      setPool(ok.map((card) => ({ card, lang: langOf.get(card.subjectId)! })))
    })
  }, [subjectId])
  const rounds = useMemo(() => (pool ? shuffle(pool).slice(0, 10) : []), [pool, seed])
  const cur = rounds[i]
  useEffect(() => {
    if (!cur) return
    const t = setTimeout(() => speak(cur.card.front, cur.lang), 250)
    inputRef.current?.focus()
    return () => clearTimeout(t)
  }, [cur])

  if (!pool) return null
  if (!canSpeak()) return <Empty>This device can’t read words aloud, so the spelling game isn’t available here.</Empty>
  if (rounds.length === 0) return <Empty>No language subjects yet. Set a pronunciation language on a subject (Edit subject → Pronunciation) to play.</Empty>
  if (i >= rounds.length) return (
    <div className="studywrap"><div className="card" style={{ textAlign: 'center', padding: 36 }}>
      <div className="flash-icon"><Volume2 size={30} /></div>
      <h1>{score} of {rounds.length} spelled right</h1>
      <p className="muted" style={{ margin: 12 }}>Words you missed are worth a look in your flashcards.</p>
      <div className="row wrap" style={{ justifyContent: 'center' }}><button className="btn" onClick={() => { setSeed((s) => s + 1); setI(0); setScore(0); setTyped(''); setChecked(false) }}>Play again</button><Link className="ghost" to="/practice">Back to practice</Link></div>
    </div></div>
  )

  const target = cur.card.front.split('\n')[0].trim()
  const right = normSpell(typed) === normSpell(target)
  const check = () => { if (!typed.trim() || checked) return; setChecked(true); if (right && !helped) setScore((s) => s + 1); if (!right) speak(target, cur.lang, { slow: true }) }
  const next = () => { setI((x) => x + 1); setTyped(''); setChecked(false); setHelped(false) }
  const letters = markLetters(target, typed)

  return (
    <div className="studywrap">
      <div className="study-top"><Link className="link" to="/practice"><ArrowLeft size={17} /> Practice</Link><span className="chip">Listen &amp; spell</span><span className="muted small">{i + 1} / {rounds.length}</span></div>
      <Progress value={((i + (checked ? 1 : 0)) / rounds.length) * 100} label="Spelling progress" />
      <div className="card section" style={{ padding: 28, textAlign: 'center' }}>
        <div className="eyebrow muted">Listen, then type what you hear</div>
        <div className="row wrap" style={{ justifyContent: 'center', margin: '18px 0', gap: 10 }}>
          <button className="btn" onClick={() => speak(target, cur.lang)} style={{ padding: '14px 20px' }}><Volume2 size={20} />Play</button>
          <button className="ghost" onClick={() => speak(target, cur.lang, { slow: true })}>Slowly</button>
          <button className="ghost" onClick={() => { setHelped(true); speak(target, cur.lang, { spell: true }) }}>Spell it for me</button>
        </div>
        <p className="muted">Meaning: {shortAnswer(cur.card.back, 120)}</p>
        <form onSubmit={(e) => { e.preventDefault(); checked ? next() : check() }} style={{ marginTop: 16 }}>
          <input ref={inputRef} className="input" aria-label="Type the word you heard" value={typed} onChange={(e) => { if (!checked) setTyped(e.target.value) }} autoComplete="off" autoCapitalize="off" spellCheck={false}
            style={{ fontSize: 22, textAlign: 'center', padding: 14, maxWidth: 460, borderColor: checked ? (right ? 'var(--good)' : 'var(--again)') : undefined }} />
          {checked && (
            <div role="status" className={`card flat ${right ? 'mint' : 'peach'}`} style={{ margin: '16px auto 0', border: 0, maxWidth: 460 }}>
              <strong>{right ? (helped ? 'Correct, with a little help.' : 'Perfect spelling!') : 'Almost. Here’s the correct spelling:'}</strong>
              <p style={{ fontSize: 24, fontWeight: 700, letterSpacing: '.04em', marginTop: 6 }} aria-label={target}>
                {letters.map((l, k) => <span key={k} style={{ color: right || l.ok ? undefined : 'var(--danger)', textDecoration: right || l.ok ? undefined : 'underline' }}>{l.ch}</span>)}
              </p>
            </div>
          )}
          <div className="row wrap" style={{ justifyContent: 'center', marginTop: 16 }}>
            {!checked ? <><button className="btn" type="submit" disabled={!typed.trim()}>Check <span className="kbd" style={{ color: 'var(--ink)' }}>Enter</span></button><button type="button" className="link" onClick={() => { setTyped(''); setChecked(true) }}>I don’t know</button></>
              : <button className="btn" type="submit">{i === rounds.length - 1 ? 'See results' : 'Next word'} <ArrowRight size={17} /></button>}
          </div>
        </form>
      </div>
    </div>
  )
}
