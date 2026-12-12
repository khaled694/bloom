import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Check, Code, RotateCcw, Trash2 } from 'lucide-react'
import { db } from '../db/db'
import { addCard, deleteCard, existingFronts, normText, updateCard } from '../db/ops'
import { newMemory } from '../lib/scheduler'
import { useSubjects } from '../hooks/data'
import { ImageField } from '../components/ImageField'
import { notify } from '../store/ui'
import type { Card } from '../db/types'
import { subjectLang } from '../lib/speech'
import { SpeakButton } from '../components/Speak'
import { wikiLang } from '../lib/pictures'

export default function CardEditor() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const subjects = useSubjects()
  const isNew = !id || id === 'new'
  const [card, setCard] = useState<Card | null>(null)
  const [subjectId, setSubjectId] = useState(params.get('subject') ?? '')
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [example, setExample] = useState('')
  const [code, setCode] = useState('')
  const [showCode, setShowCode] = useState(false)
  const [imageFront, setImageFront] = useState<string | undefined>()
  const [imageBack, setImageBack] = useState<string | undefined>()
  const [imageCredit, setImageCredit] = useState<string | undefined>()
  const [tags, setTags] = useState('')
  const [flip, setFlip] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const pictureLang = wikiLang(subjectLang(subjects?.find((s) => s.id === subjectId)))

  useEffect(() => {
    if (isNew) return
    db.cards.get(id!).then((c) => {
      if (!c) return
      setCard(c); setSubjectId(c.subjectId); setFront(c.front); setBack(c.back); setExample(c.example ?? '')
      setCode(c.code ?? ''); setShowCode(!!c.code); setImageFront(c.imageFront); setImageBack(c.imageBack); setImageCredit(c.imageCredit); setTags(c.tags.join(', '))
    })
  }, [id, isNew])

  useEffect(() => {
    if (!subjectId && subjects?.length) setSubjectId(subjects[0].id)
  }, [subjects, subjectId])

  const save = async (another = false) => {
    if (!front.trim() || (!back.trim() && !imageBack) || !subjectId) { notify('Add a question and an answer first'); return }
    const data = { subjectId, front, back, example: example || undefined, code: showCode ? code || undefined : undefined, imageFront, imageBack, imageCredit: imageFront || imageBack ? imageCredit : undefined, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) }
    if (isNew) {
      if ((await existingFronts(subjectId)).has(normText(front))) notify('Note: a card with the same front already exists')
      await addCard({ ...data, source: 'manual' })
      notify('Flashcard saved')
      if (another) { setFront(''); setBack(''); setExample(''); setCode(''); setImageFront(undefined); setImageBack(undefined); setFlip(false); document.getElementById('front')?.focus(); return }
    } else {
      await updateCard(card!.id, data)
      notify('Card updated')
    }
    nav(`/deck/${subjectId}`)
  }

  return (
    <>
      <Link to={subjectId ? `/deck/${subjectId}` : '/library'} className="link"><ArrowLeft size={17} /> Back to deck</Link>
      <div className="pagehead section">
        <div><h1>{isNew ? 'Create a flashcard' : 'Edit flashcard'}</h1><p>One clear idea per card is easiest to remember.</p></div>
      </div>
      <div className="grid2" style={{ gridTemplateColumns: 'minmax(0, 1.4fr) minmax(260px, 1fr)', alignItems: 'start' }}>
        <form className="card" onSubmit={(e) => { e.preventDefault(); save() }} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); save(isNew) } }}>
          <label className="field" style={{ marginTop: 0 }}><span>Deck</span>
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>{subjects?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          </label>
          <label className="field"><span>Front · question</span><textarea id="front" required value={front} onChange={(e) => setFront(e.target.value)} placeholder="What would you like to remember?" /></label>
          {showCode ? (
            <label className="field"><span>Code (shown under the question)</span><textarea className="mono" value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} style={{ fontFamily: 'var(--font-mono)' }} /></label>
          ) : (
            <button type="button" className="link" onClick={() => setShowCode(true)}><Code size={16} />Add a code block</button>
          )}
          <ImageField label="Picture on the front (optional)" value={imageFront} onChange={setImageFront} searchFor={front} lang={pictureLang} credit={imageCredit} onCredit={setImageCredit} />
          <label className="field"><span>Back · answer</span><textarea value={back} onChange={(e) => setBack(e.target.value)} placeholder="Write a short, clear answer…" /></label>
          <label className="field"><span>Example (optional)</span><input value={example} onChange={(e) => setExample(e.target.value)} placeholder="A sentence that uses it" /></label>
          <ImageField label="Picture on the back (optional)" value={imageBack} onChange={setImageBack} searchFor={front} lang={pictureLang} credit={imageCredit} onCredit={setImageCredit} />
          <label className="field"><span>Tags (comma separated)</span><input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="ospf, area-0" /></label>
          <div className="row wrap">
            <button className="btn" type="submit"><Check size={17} />Save card</button>
            {isNew && <button className="ghost" type="button" onClick={() => save(true)}>Save and add another <span className="kbd">Ctrl Enter</span></button>}
            <div className="grow" />
            {!isNew && card && (
              confirmDelete ? (
                <span className="row"><span className="small">Delete this card and its history?</span><button type="button" className="ghost danger" onClick={async () => { await deleteCard(card.id); notify('Card deleted'); nav(`/deck/${subjectId}`) }}>Delete</button><button type="button" className="ghost" onClick={() => setConfirmDelete(false)}>Cancel</button></span>
              ) : (
                <>
                  <button type="button" className="ghost" onClick={async () => { await updateCard(card.id, { mem: newMemory() }); notify('Progress reset: the card is new again') }}><RotateCcw size={16} />Reset progress</button>
                  <button type="button" className="ghost danger" onClick={() => setConfirmDelete(true)}><Trash2 size={16} />Delete</button>
                </>
              )
            )}
          </div>
        </form>
        <div className="card" style={{ position: 'sticky', top: 90 }}>
          <div className="section-title"><h3>Live preview</h3><div className="row" style={{ gap: 8 }}><SpeakButton text={front} lang={subjectLang(subjects?.find((s) => s.id === subjectId))} small /><button className="link" onClick={() => setFlip((f) => !f)}>Flip card</button></div></div>
          <div style={{ border: '1px solid var(--line)', background: 'var(--paper)', borderRadius: 22, minHeight: 220, display: 'grid', placeContent: 'center', textAlign: 'center', padding: 24, boxShadow: '0 7px 0 var(--soft), 0 12px 0 var(--lilac)' }}>
            <div className="eyebrow muted">{flip ? 'Answer' : 'Question'}</div>
            <h2 style={{ marginTop: 12, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{flip ? back || 'Your answer goes here' : front || 'Your question goes here'}</h2>
            {!flip && showCode && code && <pre className="code">{code}</pre>}
            {!flip && imageFront && <img src={imageFront} alt="" style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 12, marginTop: 10 }} />}
            {flip && example && <p className="muted" style={{ fontStyle: 'italic', marginTop: 8 }}>{example}</p>}
            {flip && imageBack && <img src={imageBack} alt="" style={{ maxWidth: '100%', maxHeight: 160, borderRadius: 12, marginTop: 10 }} />}
          </div>
          <p className="muted small" style={{ marginTop: 24 }}>Tip: paste a screenshot straight into a picture box with Ctrl V.</p>
        </div>
      </div>
    </>
  )
}
