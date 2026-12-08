import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Flag, ImageIcon, ListPlus, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useCards, useDue, useLogs, useSubject } from '../hooks/data'
import { SubjectGlyph } from '../components/Art'
import { Empty, Modal } from '../components/ui'
import { deleteSubject, evidenceFor, updateCard, updateSubject } from '../db/ops'
import { isMature } from '../lib/scheduler'
import { shortDate } from '../lib/dates'
import { notify } from '../store/ui'
import type { Card, SubjectColor } from '../db/types'
import { LANGUAGES, subjectLang } from '../lib/speech'
import { SpeakButton } from '../components/Speak'

type Filter = 'All' | 'Due' | 'New' | 'Flagged' | 'Suspended' | 'With pictures'

function dueLabel(c: Card): string {
  if (c.suspended) return 'Suspended'
  if (c.mem.state === 0) return 'New'
  if (c.mem.due <= Date.now()) return 'Due now'
  return `Due ${shortDate(c.mem.due)}`
}

export default function Deck() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const subject = useSubject(id)
  const cards = useCards(id)
  const logs = useLogs()
  const due = useDue(id)
  const [filter, setFilter] = useState<Filter>('All')
  const [q, setQ] = useState('')
  const [editingSubject, setEditingSubject] = useState(false)
  const highlight = params.get('card')

  useEffect(() => {
    if (highlight) document.getElementById(`card-${highlight}`)?.scrollIntoView({ block: 'center' })
  }, [highlight, cards])

  const ev = useMemo(() => evidenceFor(cards ?? [], (logs ?? []).filter((l) => l.subjectId === id)), [cards, logs, id])
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (cards ?? [])
      .filter((c) => {
        if (filter === 'Due') return !c.suspended && c.mem.state !== 0 && c.mem.due <= Date.now()
        if (filter === 'New') return c.mem.state === 0
        if (filter === 'Flagged') return c.flagged
        if (filter === 'Suspended') return c.suspended
        if (filter === 'With pictures') return !!(c.imageFront || c.imageBack)
        return true
      })
      .filter((c) => !t || `${c.front} ${c.back}`.toLowerCase().includes(t))
      .sort((a, b) => b.createdAt - a.createdAt)
  }, [cards, filter, q])

  if (subject === undefined && cards === undefined) return null
  if (!subject) return <Empty>This subject doesn’t exist any more. <Link to="/library" className="link">Back to library</Link></Empty>

  return (
    <>
      <Link to="/library" className="link"><ArrowLeft size={17} /> All subjects</Link>
      <div className={`card flat ${subject.color} section row between wrap`} style={{ padding: 26, borderRadius: 24, border: 0, marginTop: 12 }}>
        <div className="row">
          <span className="sub-icon" style={{ width: 62, height: 62, borderRadius: 20 }}><SubjectGlyph icon={subject.icon} size={32} /></span>
          <div>
            <div className="eyebrow">Your subject</div>
            <h1 style={{ fontSize: 31, margin: '6px 0' }}>{subject.name}</h1>
            <p className="muted">{subject.description} · {cards?.length ?? 0} cards · {due?.total ?? 0} to study now</p>
          </div>
        </div>
        <div className="row wrap">
          <Link className="btn" to={`/study?subject=${subject.id}`}><Play size={17} />Study</Link>
          <Link className="ghost" to={`/card/new?subject=${subject.id}`}><Plus size={17} />Add card</Link>
          <Link className="ghost" to={`/add?subject=${subject.id}`}><ListPlus size={17} />Add many</Link>
          <button className="iconbtn" aria-label="Edit subject" onClick={() => setEditingSubject(true)}><Pencil size={17} /></button>
        </div>
      </div>

      <div className="grid4 section">
        <div className="card"><span className="muted">New cards</span><strong style={{ display: 'block', fontSize: 28 }}>{cards?.filter((c) => c.mem.state === 0).length ?? 0}</strong></div>
        <div className="card"><span className="muted">Due now</span><strong style={{ display: 'block', fontSize: 28 }}>{(due?.review ?? 0) + (due?.learning ?? 0)}</strong></div>
        <div className="card"><span className="muted">Long-term (21+ days)</span><strong style={{ display: 'block', fontSize: 28 }}>{cards?.filter((c) => isMature(c.mem)).length ?? 0}</strong></div>
        <div className="card"><span className="muted">Garden stage</span><strong style={{ display: 'block', fontSize: 28 }}>{ev.stage}</strong></div>
      </div>

      <section className="section card list">
        <div className="row between wrap" style={{ padding: '14px 18px', borderBottom: '1px solid var(--line)' }}>
          <h2>Cards</h2>
          <div className="row wrap" style={{ gap: 6 }}>
            <input className="input" style={{ width: 200, padding: '8px 12px' }} placeholder="Search this deck" aria-label="Search this deck" value={q} onChange={(e) => setQ(e.target.value)} />
            {(['All', 'Due', 'New', 'Flagged', 'Suspended', 'With pictures'] as Filter[]).map((f) => (
              <button key={f} className="pill" aria-pressed={filter === f} onClick={() => setFilter(f)}>{f}</button>
            ))}
          </div>
        </div>
        {list.length === 0 && <div style={{ padding: 22 }} className="muted">No cards here yet. <Link className="link" to={`/card/new?subject=${subject.id}`}>Add your first card</Link></div>}
        {list.map((c, i) => (
          <div className="listrow" key={c.id} id={`card-${c.id}`} style={highlight === c.id ? { background: 'var(--soft)' } : undefined}>
            <span className="chip">{String(list.length - i).padStart(2, '0')}</span>
            {(c.imageFront || c.imageBack) && <ImageIcon size={18} className="muted" aria-label="Has a picture" />}
            <SpeakButton text={c.front} lang={subjectLang(subject)} small />
            <div className="grow"><strong>{c.front}</strong><small style={{ display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.back}</small></div>
            {c.flagged && <Flag size={16} aria-label="Flagged" color="var(--hard)" />}
            <span className="small muted desktop-only" style={{ minWidth: 80, textAlign: 'right' }}>{dueLabel(c)}</span>
            <button className="iconbtn" aria-label={c.suspended ? `Unsuspend ${c.front}` : `Suspend ${c.front}`} title={c.suspended ? 'Unsuspend' : 'Suspend'} onClick={async () => { await updateCard(c.id, { suspended: !c.suspended }); notify(c.suspended ? 'Card back in your reviews' : 'Card suspended') }}><Pause size={16} /></button>
            <button className="iconbtn" aria-label={`Edit ${c.front}`} onClick={() => nav(`/card/${c.id}`)}><Pencil size={16} /></button>
          </div>
        ))}
      </section>

      {editingSubject && <SubjectSettings id={subject.id} name={subject.name} description={subject.description} color={subject.color} lang={subjectLang(subject)} onClose={() => setEditingSubject(false)} onDeleted={() => nav('/library')} />}
    </>
  )
}

function SubjectSettings({ id, name: n0, description: d0, color: c0, lang: l0, onClose, onDeleted }: { id: string; name: string; description: string; color: SubjectColor; lang: string; onClose: () => void; onDeleted: () => void }) {
  const [lang, setLang] = useState(l0)
  const [name, setName] = useState(n0)
  const [description, setDescription] = useState(d0)
  const [color, setColor] = useState<SubjectColor>(c0)
  const [confirm, setConfirm] = useState(false)
  return (
    <Modal title="Edit subject" onClose={onClose}>
      <form onSubmit={async (e) => { e.preventDefault(); await updateSubject(id, { name, description, color, lang }); notify('Subject saved'); onClose() }}>
        <label className="field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <label className="field"><span>Description</span><input value={description} onChange={(e) => setDescription(e.target.value)} /></label>
        <div className="field"><span>Color</span><div className="row wrap" role="radiogroup" aria-label="Color">
          {(['lav', 'mint', 'peach', 'blue', 'yellow'] as SubjectColor[]).map((c) => (
            <button type="button" key={c} role="radio" aria-checked={color === c} aria-label={c} className={c} onClick={() => setColor(c)} style={{ width: 42, height: 42, borderRadius: 13, border: `3px solid ${color === c ? 'var(--green)' : 'transparent'}`, fontWeight: 800 }}>{color === c ? '✓' : ''}</button>
          ))}
        </div></div>
        <label className="field"><span>Pronunciation (read the front of cards aloud)</span>
          <select value={lang} onChange={(e) => setLang(e.target.value)}>{LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <button className="btn wide" type="submit">Save</button>
      </form>
      <div className="section" style={{ borderTop: '1px solid var(--line)', paddingTop: 16 }}>
        {!confirm ? (
          <button className="ghost danger" onClick={() => setConfirm(true)}><Trash2 size={16} />Delete subject…</button>
        ) : (
          <div className="stack">
            <p><strong>Delete “{n0}” and all its cards and history?</strong> This can’t be undone. Export your data from Settings first if you might want it back.</p>
            <div className="row"><button className="ghost danger" onClick={async () => { await deleteSubject(id); notify('Subject deleted'); onDeleted() }}>Yes, delete it</button><button className="ghost" onClick={() => setConfirm(false)}>Keep it</button></div>
          </div>
        )}
      </div>
    </Modal>
  )
}
