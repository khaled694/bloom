import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Flag, Layers, Moon, Pause, Pencil, Sparkles, Sun, Undo2 } from 'lucide-react'
import { db } from '../db/db'
import { rateCard, studyQueue, undoReview, updateCard } from '../db/ops'
import type { Card, ReviewLog, Subject } from '../db/types'
import { formatInterval, preview, RATE_LABELS, type Rate } from '../lib/scheduler'
import { resolvedDark, useSettings } from '../store/settings'
import { notify, useUI } from '../store/ui'
import { Modal, Progress } from '../components/ui'
import { SubjectGlyph } from '../components/Art'
import { formatDuration } from '../lib/dates'
import { speak, subjectLang } from '../lib/speech'
import { SpeakButton } from '../components/Speak'

const LEARN_AHEAD = 20 * 60_000
const RATE_CLASS: Record<Rate, string> = { 1: 'r-again', 2: 'r-hard', 3: 'r-good', 4: 'r-easy' }

export default function Study() {
  const [params] = useSearchParams()
  const subjectId = params.get('subject') ?? undefined
  // ?cards=id,id studies just those cards (e.g. the ones you've just added from the inbox).
  const cardIds = params.get('cards')
  const settings = useSettings()
  const open = useUI((s) => s.open)
  const nav = useNavigate()
  const [queue, setQueue] = useState<Card[] | null>(null)
  const [idx, setIdx] = useState(0)
  const [show, setShow] = useState(false)
  const [history, setHistory] = useState<ReviewLog[]>([])
  const [subjects, setSubjects] = useState<Record<string, Subject>>({})
  const [editing, setEditing] = useState(false)
  const [drag, setDrag] = useState(0)
  const shownAt = useRef(Date.now())
  const startedAt = useRef(Date.now())
  const dragStart = useRef<number | null>(null)

  useEffect(() => {
    if (cardIds) db.cards.bulkGet(cardIds.split(',')).then((cs) => setQueue(cs.filter((c): c is Card => !!c && !c.suspended)))
    else studyQueue({ subjectId, newPerDay: settings.newPerDay }).then(setQueue)
    db.subjects.toArray().then((s) => setSubjects(Object.fromEntries(s.map((x) => [x.id, x]))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subjectId, cardIds])

  const card = queue?.[idx]
  const done = queue !== null && idx >= queue.length
  const intervals = useMemo(() => {
    if (!card) return null
    const now = Date.now()
    const p = preview(card.mem, new Date(now), settings.retention)
    return { 1: formatInterval(p[1] - now), 2: formatInterval(p[2] - now), 3: formatInterval(p[3] - now), 4: formatInterval(p[4] - now) } as Record<Rate, string>
  }, [card, settings.retention])

  useEffect(() => { shownAt.current = Date.now() }, [idx])
  useEffect(() => {
    if (!settings.autoSpeak || !card) return
    const l = subjectLang(subjects[card.subjectId])
    if (l) speak(card.front, l)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card?.id, idx, settings.autoSpeak])

  const rate = useCallback(async (r: Rate) => {
    if (!card || !show) return
    const { log, card: updated } = await rateCard(card, r, { durationMs: Date.now() - shownAt.current, retention: settings.retention })
    setHistory((h) => [...h, log])
    setQueue((q) => {
      if (!q) return q
      const next = [...q]
      if (updated.mem.due <= Date.now() + LEARN_AHEAD) next.push(updated)
      return next
    })
    setIdx((i) => i + 1)
    setShow(false)
    setDrag(0)
  }, [card, show, settings.retention])

  const undo = useCallback(async () => {
    const last = history[history.length - 1]
    if (!last) return
    const restored = await undoReview(last)
    if (!restored) return
    setHistory((h) => h.slice(0, -1))
    setQueue((q) => {
      if (!q) return q
      const next = [...q]
      const later = next.findIndex((c, i) => i >= idx && c.id === restored.id)
      if (later >= 0) next.splice(later, 1)
      next.splice(idx - 1, 1, restored)
      return next
    })
    setIdx((i) => i - 1)
    setShow(true)
    notify('Rating undone')
  }, [history, idx])

  const toggleFlag = async () => {
    if (!card) return
    await updateCard(card.id, { flagged: !card.flagged })
    setQueue((q) => q?.map((c, i) => (i === idx ? { ...c, flagged: !c.flagged } : c)) ?? q)
    notify(card.flagged ? 'Flag removed' : 'Card flagged for later')
  }
  const suspend = async () => {
    if (!card) return
    await updateCard(card.id, { suspended: true })
    setQueue((q) => q?.filter((c, i) => !(i >= idx && c.id === card.id)) ?? q)
    setShow(false)
    notify('Card suspended. Unsuspend it from the deck page.')
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (editing || useUI.getState().overlay) return
      const tag = (document.activeElement?.tagName ?? '').toUpperCase()
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag)) return
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return }
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); if (!done) setShow((s) => !s); return }
      if (show && ['1', '2', '3', '4'].includes(e.key)) { e.preventDefault(); rate(Number(e.key) as Rate) }
      if (e.key.toLowerCase() === 'e' && card) { e.preventDefault(); setEditing(true) }
      if (e.key.toLowerCase() === 'f' && card) { e.preventDefault(); toggleFlag() }
      if (e.key.toLowerCase() === 'r' && card) { e.preventDefault(); speak(card.front, subjectLang(subjects[card.subjectId]), { slow: e.shiftKey }) }
      if (e.key === 'Escape') nav(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const subject = card ? subjects[card.subjectId] : subjectId ? subjects[subjectId] : undefined
  const lang = subjectLang(subject)
  const dark = resolvedDark(settings.theme)

  if (queue === null) return <div className="studywrap"><p className="muted" style={{ padding: 40 }}>Getting your cards ready…</p></div>
  if (done) return <Results history={history} elapsed={Date.now() - startedAt.current} empty={queue.length === 0} subject={subjectId ? subjects[subjectId] : undefined} onUndo={history.length ? undo : undefined} />

  const reviewed = history.length
  const left = queue.length - idx
  const onPointerDown = (e: React.PointerEvent) => { dragStart.current = e.clientX }
  const onPointerMove = (e: React.PointerEvent) => { if (dragStart.current !== null && e.pointerType !== 'mouse') setDrag(e.clientX - dragStart.current) }
  const onPointerUp = (e: React.PointerEvent) => {
    const dx = dragStart.current === null ? 0 : e.clientX - dragStart.current
    dragStart.current = null
    if (e.pointerType !== 'mouse' && show && Math.abs(dx) > 90) { rate(dx > 0 ? 3 : 1); return }
    setDrag(0)
  }

  return (
    <div className="studywrap" style={{ minHeight: '100vh' }}>
      <div className="study-top">
        <Link to="/" className="link"><ArrowLeft size={18} /> End session</Link>
        <span className="chip">{subject && <SubjectGlyph icon={subject.icon} size={15} />}{subjectId && subject ? subject.name : 'All subjects'}</span>
        <div className="row" style={{ gap: 6 }}>
          <button className="iconbtn" aria-label="Undo last rating (Ctrl Z)" title="Undo (Ctrl Z)" onClick={undo} disabled={!history.length}><Undo2 size={17} /></button>
          <button className="iconbtn" aria-label="Edit card (E)" title="Edit (E)" onClick={() => setEditing(true)}><Pencil size={17} /></button>
          <button className="iconbtn" aria-label={card?.flagged ? 'Remove flag (F)' : 'Flag card (F)'} aria-pressed={!!card?.flagged} title="Flag (F)" onClick={toggleFlag} style={card?.flagged ? { background: 'var(--yellow)' } : undefined}><Flag size={17} /></button>
          <button className="iconbtn" aria-label="Suspend card" title="Suspend" onClick={suspend}><Pause size={17} /></button>
          <button className="iconbtn" aria-label={dark ? 'Light theme' : 'Dark theme'} onClick={() => settings.set({ theme: dark ? 'light' : 'dark' })}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button>
        </div>
      </div>
      <Progress value={(reviewed / (reviewed + left)) * 100} label="Session progress" />
      <div className="row between small muted" style={{ marginTop: 8 }}><span>{reviewed} reviewed · {left} left</span><span>{card?.mem.state === 0 ? 'New card' : card && (card.mem.state === 1 || card.mem.state === 3) ? 'Learning' : 'Review'}</span></div>

      {card && (
        <div className="study-area">
          <button
            className="flash"
            onClick={() => { if (Math.abs(drag) < 8) setShow((s) => !s) }}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={() => { dragStart.current = null; setDrag(0) }}
            aria-label={show ? 'Answer shown. Press to see the question again.' : 'Question. Press to reveal the answer.'}
            style={{ transform: drag ? `translateX(${drag}px) rotate(${drag / 30}deg)` : undefined, transition: drag ? 'none' : undefined, touchAction: 'pan-y' }}
          >
            <div className="row between"><span className="eyebrow muted">{show ? 'Answer' : 'Question'}</span><Layers size={18} className="muted" aria-hidden /></div>
            <div className="flash-body" key={`${card.id}-${show}`}>
              {subject && <div className="flash-icon decor"><SubjectGlyph icon={subject.icon} size={30} /></div>}
              <h2>{card.front}</h2>
              {lang && (
                <div className="row" style={{ justifyContent: 'center', gap: 6, marginTop: 10 }}>
                  <SpeakButton text={card.front} lang={lang} label="Hear it (R)" small />
                  <SpeakButton text={card.front} lang={lang} label="Hear it slowly (Shift R)" slow small>Slow</SpeakButton>
                  <SpeakButton text={card.front} lang={lang} label="Hear the spelling" spell small>Spell</SpeakButton>
                </div>
              )}
              {card.code && <pre className="code">{card.code}</pre>}
              {card.imageFront && <img src={card.imageFront} alt="" />}
              {show ? (
                <>
                  <hr />
                  <p className="answer-text">{card.back}</p>
                  {card.example && <p className="muted" style={{ fontStyle: 'italic', marginTop: 10 }}>{card.example}</p>}
                  {card.imageBack && <img src={card.imageBack} alt="" />}
                  {card.imageCredit && (card.imageFront || card.imageBack) && <p className="credit">Picture: {card.imageCredit}</p>}
                </>
              ) : (
                <p className="muted small" style={{ marginTop: 14 }}>Think of the answer before revealing it.</p>
              )}
            </div>
            <div className="muted small">{show ? 'Swipe right for Good, left for Again' : <>Tap the card or press <span className="kbd">Space</span></>}</div>
          </button>
        </div>
      )}

      <div className="study-controls">
        {show && intervals ? (
          <>
            <div className="rating" role="group" aria-label="How well did you remember?">
              {([1, 2, 3, 4] as Rate[]).map((r) => (
                <button key={r} className={RATE_CLASS[r]} onClick={() => rate(r)}>
                  {RATE_LABELS[r]}<small>{intervals[r]} · <span className="mono">{r}</span></small>
                </button>
              ))}
            </div>
            {settings.sprout && settings.mode !== 'focus' && (
              <button className="link" style={{ marginTop: 14 }} onClick={() => card && open('sprout', { sproutContext: { front: card.front, back: card.back, example: card.example } })}><Sparkles size={16} /> Explain with Sprout</button>
            )}
          </>
        ) : (
          <button className="btn wide" style={{ maxWidth: 340, padding: 16, fontSize: 16 }} onClick={() => setShow(true)}>Reveal answer <span className="kbd" style={{ color: 'var(--ink)' }}>Space</span></button>
        )}
        <p className="small muted" style={{ marginTop: 14 }}>Intervals come from FSRS for this exact card. Space flip · 1–4 rate · Ctrl Z undo · E edit · F flag{lang ? ' · R hear it' : ''}</p>
      </div>

      {editing && card && (
        <EditCardModal card={card} onClose={() => setEditing(false)} onSaved={(c) => setQueue((q) => q?.map((x, i) => (i === idx ? c : x)) ?? q)} />
      )}
    </div>
  )
}

function EditCardModal({ card, onClose, onSaved }: { card: Card; onClose: () => void; onSaved: (c: Card) => void }) {
  const [front, setFront] = useState(card.front)
  const [back, setBack] = useState(card.back)
  const [example, setExample] = useState(card.example ?? '')
  return (
    <Modal title="Edit card" onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        await updateCard(card.id, { front, back, example: example || undefined })
        onSaved({ ...card, front, back, example: example || undefined })
        notify('Card saved')
        onClose()
      }}>
        <label className="field"><span>Front</span><textarea value={front} onChange={(e) => setFront(e.target.value)} required /></label>
        <label className="field"><span>Back</span><textarea value={back} onChange={(e) => setBack(e.target.value)} required /></label>
        <label className="field"><span>Example</span><input value={example} onChange={(e) => setExample(e.target.value)} /></label>
        <button className="btn wide" type="submit">Save card</button>
      </form>
    </Modal>
  )
}

function Results({ history, elapsed, empty, subject, onUndo }: { history: ReviewLog[]; elapsed: number; empty: boolean; subject?: Subject; onUndo?: () => void }) {
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0 } as Record<Rate, number>
  history.forEach((h) => { counts[h.rating as Rate]++ })
  const recalled = history.filter((h) => h.rating > 1).length
  const unique = new Set(history.map((h) => h.cardId)).size
  const nextDue = history.length ? Math.min(...history.map((h) => h.after.due)) : 0
  if (empty) return (
    <div className="studywrap">
      <div className="card" style={{ textAlign: 'center', padding: 36, marginTop: 40 }}>
        <div className="flash-icon" style={{ background: 'var(--mint)' }}><Sparkles size={30} /></div>
        <h1>Nothing due{subject ? ` in ${subject.name}` : ''}.</h1>
        <p className="muted" style={{ margin: '12px 0 20px' }}>Your memory is in good shape. Add new cards or try a quiz.</p>
        <div className="row wrap" style={{ justifyContent: 'center' }}>
          <Link className="btn" to="/practice">Practise anyway</Link>
          <Link className="ghost" to="/add">Add cards</Link>
          <Link className="ghost" to="/">Back home</Link>
        </div>
      </div>
    </div>
  )
  return (
    <div className="studywrap">
      <div className="card" style={{ textAlign: 'center', padding: 36, marginTop: 30 }}>
        <div className="flash-icon" style={{ background: 'var(--yellow)', color: '#956b18' }}><Sparkles size={30} /></div>
        <div className="eyebrow muted">Session complete</div>
        <h1 style={{ margin: '12px 0' }}>Look how you’ve grown.</h1>
        <p className="muted">Every honest recall builds a stronger memory.</p>
        <div className="grid4 section">
          <div className="card flat soft"><strong style={{ fontSize: 30 }}>{unique}</strong><p>Cards studied</p></div>
          <div className="card flat lav"><strong style={{ fontSize: 30 }}>{history.length ? Math.round((recalled / history.length) * 100) : 0}%</strong><p>Remembered</p></div>
          <div className="card flat yellow"><strong style={{ fontSize: 30 }}>{formatDuration(elapsed)}</strong><p>Time</p></div>
          <div className="card flat peach"><strong style={{ fontSize: 30 }}>{nextDue ? formatInterval(nextDue - Date.now()) : '—'}</strong><p>Next review in</p></div>
        </div>
        <p className="muted small" style={{ marginTop: 16 }}>Again {counts[1]} · Hard {counts[2]} · Good {counts[3]} · Easy {counts[4]}</p>
        <div className="section row wrap" style={{ justifyContent: 'center' }}>
          <Link className="btn" to="/practice">Continue with a quiz</Link>
          <Link className="ghost" to="/garden">See your garden</Link>
          <Link className="ghost" to="/">Back home</Link>
          {onUndo && <button className="link" onClick={onUndo}><Undo2 size={16} /> Undo last rating</button>}
        </div>
      </div>
    </div>
  )
}
