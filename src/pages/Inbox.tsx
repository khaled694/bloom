import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookOpen, Check, ImagePlus, Play, Undo2, Images, Loader2, Plug, RefreshCw, Trash2, X } from 'lucide-react'
import { db } from '../db/db'
import type { InboxItem, Subject } from '../db/types'
import { useSubjects } from '../hooks/data'
import { Modal } from '../components/ui'
import { PictureSearchDialog } from '../components/PictureSearch'
import { SpeakButton } from '../components/Speak'
import { notify } from '../store/ui'
import { subjectLang } from '../lib/speech'
import { downloadPicture, searchPictures } from '../lib/pictures'
import { RULE_LABEL, type Rule } from '../lib/notion/extract'
import { approveInbox, discardInbox, fillInbox, restoreDiscarded } from '../lib/notion/sync'
import { lookupEnglish } from '../lib/dictionary'
import { useNotion } from '../lib/notion/service'

export default function Inbox() {
  const items = useLiveQuery(() => db.inbox.orderBy('createdAt').toArray(), [])
  const subjects = useSubjects()
  const sources = useLiveQuery(() => db.sources.toArray(), [])
  const { status, syncing, sync } = useNotion()
  const [filter, setFilter] = useState('')
  const [busyAll, setBusyAll] = useState<string | null>(null)
  const [confirmAll, setConfirmAll] = useState(false)
  // Cards added in this visit, so you can study them straight away instead of waiting for them in the queue.
  const [added, setAdded] = useState<string[]>([])
  const onAdded = (id: string) => setAdded((a) => [...a, id])

  const shown = useMemo(() => (items ?? []).filter((i) => !filter || i.subjectId === filter), [items, filter])
  const groups = useMemo(() => {
    const map = new Map<string, InboxItem[]>()
    for (const i of shown) {
      const k = i.context || sources?.find((s) => s.id === i.sourceId)?.title || 'Notion'
      map.set(k, [...(map.get(k) ?? []), i])
    }
    return [...map.entries()]
  }, [shown, sources])
  const discarded = (sources ?? []).reduce((n, s) => n + (s.dismissed?.length ?? 0), 0)
  const bringBack = async () => {
    const n = await restoreDiscarded()
    notify(`Bringing back ${n} discarded ${n === 1 ? 'item' : 'items'}…`)
    await sync({ full: true })
  }
  const subjectsWithItems = useMemo(() => (subjects ?? []).filter((s) => items?.some((i) => i.subjectId === s.id)), [subjects, items])

  const approveAll = async () => {
    setConfirmAll(false)
    const ready = shown.filter((i) => i.front.trim() && (i.back.trim() || i.imageFront))
    setBusyAll('Adding cards…')
    for (const i of ready) onAdded(await approveInbox(i))
    setBusyAll(null)
    const left = shown.length - ready.length
    notify(`${ready.length} ${ready.length === 1 ? 'card' : 'cards'} added${left ? `. ${left} still need an answer` : ''}`)
  }

  /** Gives each item without a picture the best match. You can still change or remove them. */
  const picturesForAll = async () => {
    const todo = shown.filter((i) => !i.imageFront).slice(0, 30)
    let done = 0
    const problems = new Set<string>()
    for (const [n, i] of todo.entries()) {
      setBusyAll(`Finding pictures ${n + 1} of ${todo.length}…`)
      const found = await searchPictures({ query: i.front })
      found.problems.forEach((p) => problems.add(p))
      // If the best match won't download, try the next ones (they often come from another library).
      for (const pic of found.pictures.slice(0, 4)) {
        try {
          const { image, credit } = await downloadPicture(pic)
          await db.inbox.update(i.id, { imageFront: image, imageCredit: credit })
          done++
          break
        } catch (e) { problems.add((e as Error).message) }
      }
    }
    setBusyAll(null)
    if (done) notify(`Added ${done} ${done === 1 ? 'picture' : 'pictures'}. Change any that don’t fit.`)
    else notify(problems.size ? `No pictures: ${[...problems][0]}` : 'No pictures found for these words.')
  }

  /** Looks up missing meanings and example sentences in the free dictionary (English words). */
  const fillMissing = async () => {
    const english = shown.filter((i) => subjectLang(subjects?.find((s) => s.id === i.subjectId)).startsWith('en'))
    const changed = await fillInbox(english, (w) => lookupEnglish(w), (n, total) => setBusyAll(`Looking up ${n} of ${total}…`))
    setBusyAll(null)
    notify(changed ? `Filled in ${changed} ${changed === 1 ? 'word' : 'words'}` : 'The dictionary had nothing to add for these words')
  }
  const canFill = shown.some((i) => (!i.back.trim() || !i.example?.trim()) && subjectLang(subjects?.find((s) => s.id === i.subjectId)).startsWith('en'))

  if (items === undefined) return null

  return (
    <>
      <div className="pagehead">
        <div>
          <div className="eyebrow muted" style={{ marginBottom: 8 }}>From your notes</div>
          <h1>Inbox</h1>
          <p>New things Bloom found in Notion. Check them, fix anything, then add them to your subjects.</p>
        </div>
        <div className="row wrap">
          {status === 'connected' && (
            <button className="ghost" onClick={() => sync()} disabled={!!syncing}>
              {syncing ? <Loader2 size={17} className="spin" aria-hidden /> : <RefreshCw size={17} aria-hidden />}{syncing ? 'Syncing…' : 'Sync now'}
            </button>
          )}
          {discarded > 0 && status === 'connected' && (
            <button className="ghost" onClick={bringBack} disabled={!!syncing} title="Items you discarded aren’t suggested again. This brings them back to the inbox.">
              <Undo2 size={17} aria-hidden />Discarded ({discarded}) · Bring back
            </button>
          )}
          <Link className="ghost" to="/connections"><Plug size={17} aria-hidden />Connections</Link>
        </div>
      </div>

      {added.length > 0 && (
        <div className="card flat row wrap between" role="status" style={{ marginBottom: 16, padding: 14 }}>
          <span><strong>You added {added.length} {added.length === 1 ? 'card' : 'cards'}.</strong> <span className="muted">Study {added.length === 1 ? 'it' : 'them'} now while {added.length === 1 ? 'it’s' : 'they’re'} fresh.</span></span>
          <Link className="btn" to={`/study?cards=${added.join(',')}`}><Play size={17} aria-hidden />Study them now</Link>
        </div>
      )}

      {!items.length ? (
        <div className="empty">
          <p><strong>Your inbox is empty.</strong></p>
          <p>When you write new words or notes in the Notion pages you connected, they appear here to check before they become cards.</p>
          <Link className="btn" to="/connections" style={{ marginTop: 14 }}><Plug size={17} aria-hidden />{status === 'connected' ? 'Manage connections' : 'Connect Notion'}</Link>
        </div>
      ) : (
        <>
          <div className="row wrap between" style={{ marginBottom: 16 }}>
            <div className="row wrap" role="group" aria-label="Show subject">
              <button className="pill" aria-pressed={!filter} onClick={() => setFilter('')}>All ({items.length})</button>
              {subjectsWithItems.map((s) => (
                <button key={s.id} className="pill" aria-pressed={filter === s.id} onClick={() => setFilter(s.id)}>{s.name} ({items.filter((i) => i.subjectId === s.id).length})</button>
              ))}
            </div>
            <div className="row wrap">
              {busyAll && <span className="small muted" aria-live="polite"><Loader2 size={15} className="spin" aria-hidden /> {busyAll}</span>}
              {canFill && <button className="ghost" onClick={fillMissing} disabled={!!busyAll}><BookOpen size={17} aria-hidden />Fill in examples</button>}
              <button className="ghost" onClick={picturesForAll} disabled={!!busyAll}><Images size={17} aria-hidden />Add pictures to all</button>
              <button className="btn" onClick={() => setConfirmAll(true)} disabled={!!busyAll || !shown.length}><Check size={17} aria-hidden />Add all {shown.length}</button>
            </div>
          </div>

          <div className="stack" style={{ gap: 22 }}>
            {groups.map(([context, list]) => (
              <section key={context} aria-label={context}>
                <h2 className="small muted eyebrow" style={{ marginBottom: 10 }}>{context}</h2>
                <div className="stack" style={{ gap: 10 }}>
                  {list.map((i) => <InboxRow key={i.id} item={i} subjects={subjects ?? []} onAdded={onAdded} />)}
                </div>
              </section>
            ))}
          </div>
        </>
      )}

      {confirmAll && (
        <Modal title={`Add all ${shown.length} to your subjects?`} onClose={() => setConfirmAll(false)}>
          <p>Items that have both a front and an answer become cards. Anything still missing an answer stays here for you.</p>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            <button className="ghost" onClick={() => setConfirmAll(false)}>Not yet</button>
            <button className="btn" onClick={approveAll}>Add them</button>
          </div>
        </Modal>
      )}
    </>
  )
}

function InboxRow({ item, subjects, onAdded }: { item: InboxItem; subjects: Subject[]; onAdded: (id: string) => void }) {
  const [front, setFront] = useState(item.front)
  const [back, setBack] = useState(item.back)
  const [example, setExample] = useState(item.example ?? '')
  const [subjectId, setSubjectId] = useState(item.subjectId)
  const [picking, setPicking] = useState(false)
  // Pick up changes made elsewhere (a sync, or "Fill in examples").
  useEffect(() => setFront(item.front), [item.front])
  useEffect(() => setBack(item.back), [item.back])
  useEffect(() => setExample(item.example ?? ''), [item.example])
  const subject = subjects.find((s) => s.id === subjectId)
  const lang = subjectLang(subject)
  const dirty = front !== item.front || back !== item.back || example !== (item.example ?? '') || subjectId !== item.subjectId
  const ready = front.trim() && (back.trim() || item.imageFront)

  // Save edits as you leave a field, so a sync or reload never loses them.
  const keep = () => { if (dirty) db.inbox.update(item.id, { front, back, example: example || undefined, subjectId }) }

  return (
    <article className="card flat inbox-row" aria-label={front}>
      <div className="inbox-pic">
        {item.imageFront ? (
          <button className="pic-thumb" onClick={() => setPicking(true)} aria-label="Change picture">
            <img src={item.imageFront} alt="" />
          </button>
        ) : (
          <button className="pic-thumb empty-pic" onClick={() => setPicking(true)} aria-label={`Find a picture for ${front}`}><ImagePlus size={22} aria-hidden /></button>
        )}
        {item.imageFront && <button className="link small" onClick={() => db.inbox.update(item.id, { imageFront: undefined, imageCredit: undefined })}><X size={12} aria-hidden />Remove</button>}
      </div>
      <div className="inbox-fields">
        <div className="row" style={{ gap: 6 }}>
          <input className="input inbox-front" value={front} onChange={(e) => setFront(e.target.value)} onBlur={keep} aria-label="Front" />
          {lang && <SpeakButton text={front} lang={lang} small />}
        </div>
        <textarea className="input" value={back} onChange={(e) => setBack(e.target.value)} onBlur={keep} aria-label="Back" rows={1} placeholder="Answer or meaning" />
        {(example || item.rule === 'row') && <textarea className="input" rows={1} value={example} onChange={(e) => setExample(e.target.value)} onBlur={keep} aria-label="Example" placeholder="Example sentence (optional)" />}
        <div className="row wrap small muted" style={{ gap: 8 }}>
          <span className="chip">{RULE_LABEL[item.rule as Rule] ?? item.rule}</span>
          {item.imageCredit && <span className="credit">Picture: {item.imageCredit}</span>}
        </div>
      </div>
      <div className="inbox-actions">
        <select className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)} onBlur={keep} aria-label="Subject">
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
        <div className="row" style={{ gap: 8 }}>
          <button className="iconbtn" aria-label={`Discard ${front}`} title="Discard: it won’t be suggested again unless you edit it in Notion or bring it back" onClick={async () => { await discardInbox(item); notify('Discarded. “Bring back” at the top of the inbox undoes it.') }}><Trash2 size={17} /></button>
          <button className="btn" disabled={!ready} title={ready ? undefined : 'Add an answer first'} onClick={async () => { onAdded(await approveInbox(item, { front, back, example: example || undefined, subjectId })); notify(`Added to ${subject?.name ?? 'your subject'}`) }}><Check size={17} aria-hidden />Add</button>
        </div>
      </div>
      {picking && (
        <PictureSearchDialog
          query={front}
          onClose={() => setPicking(false)}
          onPick={(image, credit) => db.inbox.update(item.id, { imageFront: image, imageCredit: credit })}
        />
      )}
    </article>
  )
}
