import { useEffect, useRef, useState } from 'react'
import { ImageOff, Loader2, Search } from 'lucide-react'
import { Modal } from './ui'
import { creditOf, downloadPicture, pictureQuery, searchPictures, type Picture, type PictureKind } from '../lib/pictures'
import { notify } from '../store/ui'

/** Search free picture libraries for a word and put the chosen picture on the card. */
export function PictureSearchDialog({ query, lang = 'en', onPick, onClose }: {
  query: string
  lang?: string
  onPick: (image: string, credit: string) => void
  onClose: () => void
}) {
  const [text, setText] = useState(pictureQuery(query))
  const [kind, setKind] = useState<PictureKind>('photo')
  const [results, setResults] = useState<Picture[] | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const [broken, setBroken] = useState<Set<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)
  const ctrl = useRef<AbortController | null>(null)

  const run = async (q = text, k = kind) => {
    if (!q.trim()) return
    ctrl.current?.abort()
    const c = new AbortController()
    ctrl.current = c
    setBusy(true)
    const found = await searchPictures({ query: q, kind: k, lang, signal: c.signal })
    if (!c.signal.aborted) { setBroken(new Set()); setResults(found.pictures); setProblems(found.problems); setBusy(false) }
  }
  // Search straight away for the card's word.
  useEffect(() => { run(); return () => ctrl.current?.abort() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const pick = async (p: Picture) => {
    setSaving(p.id)
    try {
      const { image, credit } = await downloadPicture(p)
      onPick(image, credit)
      onClose()
    } catch (e) {
      notify((e as Error).message)
    } finally {
      setSaving(null)
    }
  }

  return (
    <Modal title="Find a picture" onClose={onClose} wide>
      <form className="row wrap" onSubmit={(e) => { e.preventDefault(); run() }} style={{ marginTop: 8 }}>
        <label className="grow" style={{ minWidth: 200 }}>
          <span className="sr-only">Search for</span>
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="What should the picture show?" />
        </label>
        <div className="seg" role="radiogroup" aria-label="Kind of picture">
          {(['photo', 'diagram'] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); run(text, k) }}>{k === 'photo' ? 'Photos' : 'Diagrams'}</button>
          ))}
        </div>
        <button className="btn" type="submit"><Search size={16} aria-hidden />Search</button>
      </form>

      <div aria-live="polite" className="small muted" style={{ margin: '10px 0' }}>
        {busy ? 'Searching Wikipedia, Wikimedia Commons and Openverse…' : results ? `${results.length - broken.size} pictures found. Pick one to save it on the card.` : ''}
      </div>

      {results && !results.length && !busy && (
        <div className="empty"><ImageOff aria-hidden /><p>{problems.length ? 'The picture libraries didn’t answer.' : `No pictures found. Try a simpler word or switch to ${kind === 'photo' ? 'Diagrams' : 'Photos'}.`}</p></div>
      )}
      {problems.length > 0 && !busy && (
        <ul className="small" role="status" style={{ color: 'var(--danger)', margin: '8px 0', paddingLeft: 18 }}>
          {problems.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}

      <div className="picgrid">
        {results?.filter((p) => !broken.has(p.id)).map((p) => (
          <button key={p.id} type="button" className="pic" onClick={() => pick(p)} disabled={!!saving} aria-label={`Use “${p.title}” from ${p.provider}`}>
            <img src={p.thumb} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken((b) => new Set(b).add(p.id))} />
            <span className="pic-meta">
              <strong>{p.title}</strong>
              <span>{creditOf(p)}</span>
            </span>
            {saving === p.id && <span className="pic-busy"><Loader2 className="spin" aria-hidden />Saving…</span>}
          </button>
        ))}
      </div>
      <p className="small muted" style={{ marginTop: 12 }}>Pictures are free to use with credit. Bloom saves the credit with the picture and keeps a copy on your computer, so it works offline.</p>
    </Modal>
  )
}
