import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ClipboardPaste, FileUp, Globe, ImagePlus, ListPlus, Pencil, Sparkles } from 'lucide-react'
import { useSubjects } from '../hooks/data'
import { useSettings } from '../store/settings'
import { notify, useUI } from '../store/ui'
import { addCards, existingFronts, normText } from '../db/ops'
import { backFromInfo, lookupWithTranslation, parseList, type WordInfo } from '../lib/dictionary'
import { parseImport, type ImportResult } from '../lib/importer'

type Row = { word: string; userMeaning?: string; info?: WordInfo; back: string; example: string; include: boolean; duplicate: boolean; status: 'waiting' | 'done' | 'missing' }
type Tab = 'list' | 'import' | 'capture' | 'picture'

const SAMPLE_LIST = 'eloquent\ntenacious\nobsolete\nto alleviate\nto scrutinize\nfrugal - spends very little money'

export default function AddCards() {
  const [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>('list')
  const tabs: [Tab, string, string, typeof ListPlus][] = [
    ['list', 'Paste a list', 'Many words at once, meanings filled in', ListPlus],
    ['import', 'Import a file', 'CSV, Excel, Quizlet or question banks', FileUp],
    ['capture', 'From the web', 'Save a word while you read', Globe],
    ['picture', 'With pictures', 'Screenshots, diagrams and photos', ImagePlus],
  ]
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow muted" style={{ marginBottom: 8 }}>Add cards fast</div><h1>Type less. Learn more.</h1><p>Bloom fills in meanings and examples. You just check and approve.</p></div>
      </div>
      <div className="grid4" role="tablist" aria-label="Ways to add cards">
        {tabs.map(([id, name, meta, Icon]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="card row" style={{ textAlign: 'left', borderWidth: 2, borderColor: tab === id ? 'var(--green)' : 'var(--line)', background: tab === id ? 'var(--soft)' : 'var(--paper)', padding: 14 }}>
            <span className="sub-icon lav" style={{ background: 'var(--green)', color: 'var(--on)' }}><Icon size={20} aria-hidden /></span>
            <span><strong style={{ display: 'block', fontSize: 15 }}>{name}</strong><span className="small muted">{meta}</span></span>
          </button>
        ))}
      </div>
      <div className="section">
        {tab === 'list' && <PasteList initialSubject={params.get('subject') ?? undefined} />}
        {tab === 'import' && <ImportFile initialSubject={params.get('subject') ?? undefined} />}
        {tab === 'capture' && <Capture />}
        {tab === 'picture' && <Pictures />}
      </div>
    </>
  )
}

function PasteList({ initialSubject }: { initialSubject?: string }) {
  const subjects = useSubjects()
  const { translateTo, set, captureDeckId } = useSettings()
  const [text, setText] = useState('')
  const [deck, setDeck] = useState(initialSubject ?? '')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [added, setAdded] = useState(0)
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    if (deck || !subjects?.length) return
    setDeck((subjects.find((s) => s.id === captureDeckId) ?? subjects.find((s) => /english|vocab/i.test(s.name)) ?? subjects[0]).id)
  }, [subjects, deck, captureDeckId])
  useEffect(() => () => abort.current?.abort(), [])

  const generate = async () => {
    const items = parseList(text)
    if (!items.length || !deck) { notify('Type or paste some words first'); return }
    if (items.length > 200) { notify('Up to 200 words at a time, please'); return }
    const existing = await existingFronts(deck)
    const initial: Row[] = items.map((it) => ({ word: it.word, userMeaning: it.meaning, back: it.meaning ?? '', example: '', include: !existing.has(normText(it.word)), duplicate: existing.has(normText(it.word)), status: 'waiting' }))
    setRows(initial)
    setAdded(0)
    setBusy(true)
    abort.current?.abort()
    abort.current = new AbortController()
    const signal = abort.current.signal
    let i = 0
    const worker = async () => {
      while (i < initial.length && !signal.aborted) {
        const n = i++
        const info = await lookupWithTranslation(initial[n].word, translateTo, signal)
        if (signal.aborted) return
        setRows((rs) => rs?.map((r, k) => (k === n ? { ...r, info, back: backFromInfo(info, r.userMeaning), example: info.example ?? '', status: info.found || r.userMeaning ? 'done' : 'missing' } : r)) ?? rs)
      }
    }
    await Promise.all([worker(), worker(), worker()])
    setBusy(false)
  }

  const chosen = rows?.filter((r) => r.include && r.back.trim()) ?? []
  const add = async () => {
    if (!chosen.length) return
    await addCards(chosen.map((r) => ({ subjectId: deck, front: r.word, back: r.back, example: r.example || undefined, source: 'list' as const })))
    set({ captureDeckId: deck })
    setAdded(chosen.length)
    notify(`${chosen.length} cards added`)
    setRows((rs) => rs?.map((r) => (r.include ? { ...r, include: false, duplicate: true } : r)) ?? rs)
  }
  const update = (k: number, patch: Partial<Row>) => setRows((rs) => rs?.map((r, i) => (i === k ? { ...r, ...patch } : r)) ?? rs)

  return (
    <div className="grid2" style={{ gridTemplateColumns: 'minmax(280px, 1fr) minmax(0, 1.6fr)', alignItems: 'start' }}>
      <div className="card">
        <label className="field" style={{ marginTop: 0 }}><span>Your words, one per line</span>
          <textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={SAMPLE_LIST} style={{ minHeight: 190, fontFamily: 'var(--font-mono)' }} />
        </label>
        <p className="small muted">Add your own meaning after a dash to keep it, like “candid - honest”. Paste from Word, Excel or a CSV (word, meaning) too.</p>
        <label className="field"><span>Add to deck</span>
          <select value={deck} onChange={(e) => setDeck(e.target.value)}>{subjects?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </label>
        <label className="field"><span>Also translate to</span>
          <select value={translateTo} onChange={(e) => set({ translateTo: e.target.value })}>
            <option value="">No translation</option><option value="ar">Arabic</option><option value="pl">Polish</option><option value="de">German</option>
          </select>
        </label>
        <div className="row wrap">
          <button className="btn" onClick={generate} disabled={busy || !text.trim()}><Sparkles size={17} />{busy ? 'Looking up…' : 'Make cards'}</button>
          {!text && <button className="link" onClick={() => setText(SAMPLE_LIST)}>Try an example</button>}
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>English meanings come from a free online dictionary, so you need internet for this step. Without it, just type meanings after a dash.</p>
      </div>
      <div className="card">
        <div className="section-title"><h2>Check before adding</h2><span className="small muted">{rows ? `${chosen.length} selected` : ''}</span></div>
        {!rows && <div className="empty">Your cards appear here. Nothing is added until you approve.</div>}
        {rows?.map((r, k) => (
          <div key={`${r.word}-${k}`} className="row" style={{ alignItems: 'flex-start', padding: '10px 0', borderBottom: '1px solid var(--line)', opacity: r.duplicate && !r.include ? 0.55 : 1 }}>
            <input type="checkbox" aria-label={`Include ${r.word}`} checked={r.include} onChange={(e) => update(k, { include: e.target.checked })} style={{ width: 20, height: 20, marginTop: 4, accentColor: 'var(--green)' }} />
            <div className="grow stack" style={{ gap: 6 }}>
              <div className="row wrap" style={{ gap: 8 }}>
                <strong>{r.word}</strong>
                {r.info?.partOfSpeech && <span className="small muted">{r.info.partOfSpeech}</span>}
                {r.info?.phonetic && <span className="small muted">{r.info.phonetic}</span>}
                {r.duplicate && <span className="chip" style={{ padding: '2px 8px' }}>Already in deck</span>}
                {r.status === 'waiting' && <span className="small muted">looking up…</span>}
                {r.status === 'missing' && <span className="small danger">No meaning found. Type one.</span>}
              </div>
              <textarea className="input" aria-label={`Meaning of ${r.word}`} value={r.back} onChange={(e) => update(k, { back: e.target.value })} rows={2} style={{ resize: 'vertical' }} />
              {r.example && <span className="small muted" style={{ fontStyle: 'italic' }}>{r.example}</span>}
            </div>
          </div>
        ))}
        {rows && (
          <div className="row wrap" style={{ marginTop: 14 }}>
            <button className="btn" onClick={add} disabled={!chosen.length || busy}>Add {chosen.length} {chosen.length === 1 ? 'card' : 'cards'}</button>
            {added > 0 && <span role="status" className="chip">✓ {added} added. They join today’s mission as new cards.</span>}
          </div>
        )}
      </div>
    </div>
  )
}

function Capture() {
  const open = useUI((s) => s.open)
  const subjects = useSubjects()
  const { captureDeckId, set } = useSettings()
  return (
    <div className="stack" style={{ gap: 16 }}>
      <div className="card row wrap between">
        <div className="grow" style={{ minWidth: 260 }}>
          <h2>Save a word you just read</h2>
          <p className="muted" style={{ marginTop: 6 }}>Copy the word (Ctrl C), then press <span className="kbd">Ctrl</span> <span className="kbd">Shift</span> <span className="kbd">B</span>. Bloom opens a small window with the meaning filled in. In the Windows app this works even when Bloom is in the background.</p>
        </div>
        <button className="btn" onClick={() => open('quickAdd', { quickText: '' })}><ClipboardPaste size={17} />Try quick add</button>
      </div>
      <div className="grid3">
        <div className="card flat lav"><h3>In any Windows app</h3><p className="small" style={{ marginTop: 6 }}>Copy a word in your browser, a PDF, Word or Discord and press Ctrl Shift B. Works while Bloom is running in the tray.</p></div>
        <div className="card flat mint"><h3>Browser extension (next)</h3><p className="small" style={{ marginTop: 6 }}>Double-click a word on a page and press Alt B. The sentence you found it in comes along as the example. Planned for the next version.</p></div>
        <div className="card flat peach"><h3>Phone (later)</h3><p className="small" style={{ marginTop: 6 }}>Select text, tap Share, choose Bloom. Arrives with the mobile version.</p></div>
      </div>
      <div className="card row wrap between">
        <div><strong>Saved words go to</strong><p className="small muted">Pick the deck for words you capture.</p></div>
        <select className="input" style={{ width: 260 }} value={captureDeckId ?? ''} onChange={(e) => set({ captureDeckId: e.target.value || null })} aria-label="Deck for captured words">
          <option value="">Your English deck (auto)</option>
          {subjects?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>
    </div>
  )
}

function Pictures() {
  return (
    <div className="grid2">
      <div className="card">
        <h2>Cards with pictures</h2>
        <p className="muted" style={{ margin: '8px 0 16px' }}>Every card can have a picture on the front, the back, or both. Paste a screenshot with Ctrl V, drop a photo, or browse.</p>
        <Link className="btn" to="/card/new"><Pencil size={17} />Create a picture card</Link>
      </div>
      <div className="card flat yellow">
        <h2>Coming next</h2>
        <p style={{ marginTop: 8 }}>Take a photo of a textbook page and Bloom will read the words so you can tap the ones you want. Hiding labels on diagrams (one card per hidden label) is also on the way.</p>
      </div>
    </div>
  )
}

const IMPORT_EXAMPLE = `question,correct,wrong1,wrong2,wrong3,explanation,topic
Which OSI layer handles routing?,Network layer,Data link layer,Transport layer,Physical layer,Routers forward packets using IP addresses (layer 3).,OSI
Default administrative distance of OSPF?,110,90,120,1,OSPF is 110; EIGRP internal is 90; RIP is 120.,OSPF`

function ImportFile({ initialSubject }: { initialSubject?: string }) {
  const subjects = useSubjects()
  const [text, setText] = useState('')
  const [deck, setDeck] = useState(initialSubject ?? '')
  const [res, setRes] = useState<ImportResult | null>(null)
  const [error, setError] = useState('')
  const [skipDupes, setSkipDupes] = useState(true)
  const [done, setDone] = useState('')
  const file = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!deck && subjects?.length) setDeck(subjects[0].id) }, [subjects, deck])
  const read = (t: string) => {
    setText(t); setDone('')
    if (!t.trim()) { setRes(null); setError(''); return }
    try { setRes(parseImport(t)); setError('') } catch { setRes(null); setError('Bloom couldn’t read this. Check it is CSV, tab-separated text or JSON.') }
  }
  const doImport = async () => {
    if (!res || !deck) return
    const existing = skipDupes ? await existingFronts(deck) : new Set<string>()
    const fresh = res.cards.filter((c) => !existing.has(normText(c.front)))
    await addCards(fresh.map((c) => ({ subjectId: deck, front: c.front, back: c.back, example: c.example, choices: c.choices, tags: c.tags, source: c.choices?.length ? 'bank' as const : 'import' as const })))
    const dup = res.cards.length - fresh.length
    const msg = `${fresh.length} ${fresh.length === 1 ? 'card' : 'cards'} imported${dup ? `, ${dup} ${dup === 1 ? 'duplicate' : 'duplicates'} skipped` : ''}`
    setDone(msg); notify(msg)
  }
  return (
    <div className="grid2" style={{ gridTemplateColumns: 'minmax(280px, 1fr) minmax(0, 1.4fr)', alignItems: 'start' }}>
      <div className="card">
        <h2>Bring cards in</h2>
        <p className="small muted" style={{ margin: '6px 0 12px' }}>Paste from Excel or Google Sheets, or choose a .csv, .tsv, .txt or .json file. Two columns make flashcards (front, back). Question banks with wrong answers become exam questions too.</p>
        <button className="ghost" onClick={() => file.current?.click()}><FileUp size={17} />Choose a file</button>
        <input ref={file} type="file" accept=".csv,.tsv,.txt,.json,text/csv,text/plain,application/json" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) read(await f.text()); e.target.value = '' }} />
        <label className="field"><span>Or paste here</span><textarea value={text} onChange={(e) => read(e.target.value)} placeholder={IMPORT_EXAMPLE} style={{ minHeight: 170, fontFamily: 'var(--font-mono)', fontSize: 12 }} /></label>
        {!text && <button className="link" onClick={() => read(IMPORT_EXAMPLE)}>Try the example question bank</button>}
        <label className="field"><span>Add to deck</span><select value={deck} onChange={(e) => setDeck(e.target.value)}>{subjects?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label className="row small" style={{ gap: 8 }}><input type="checkbox" checked={skipDupes} onChange={(e) => setSkipDupes(e.target.checked)} style={{ accentColor: 'var(--green)', width: 18, height: 18 }} />Skip cards already in this deck</label>
        <details className="small muted" style={{ marginTop: 12 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Formats Bloom understands</summary>
          <ul style={{ paddingLeft: 18, lineHeight: 1.7 }}>
            <li><b>Flashcards:</b> front, back (optional: example, tags)</li>
            <li><b>Question bank:</b> question, correct, wrong1, wrong2, wrong3 (optional: explanation, topic)</li>
            <li><b>JSON:</b> {'[{ "question": "…", "options": ["…"], "answer": 0 }]'}</li>
            <li>Headers are optional. Commas, semicolons or tabs all work.</li>
          </ul>
        </details>
      </div>
      <div className="card">
        <div className="section-title"><h2>Preview</h2>{res && <span className="chip">{res.cards.length} {res.kind === 'question bank' ? 'questions' : 'cards'}{res.skipped ? ` · ${res.skipped} rows skipped` : ''}</span>}</div>
        {error && <p className="danger">{error}</p>}
        {!res && !error && <div className="empty">Your cards appear here before anything is added.</div>}
        {res?.cards.slice(0, 12).map((c, i) => (
          <div key={i} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
            <strong>{c.front}</strong>
            <div className="small" style={{ whiteSpace: 'pre-wrap' }}>✓ {c.back}</div>
            {c.choices && <div className="small muted">✗ {c.choices.join(' · ')}</div>}
            {c.tags.length > 0 && <div className="small muted">Topic: {c.tags.join(', ')}</div>}
          </div>
        ))}
        {res && res.cards.length > 12 && <p className="small muted" style={{ marginTop: 8 }}>…and {res.cards.length - 12} more.</p>}
        {res && res.cards.length > 0 && (
          <div className="row wrap" style={{ marginTop: 14 }}>
            <button className="btn" onClick={doImport}>Import {res.cards.length} {res.cards.length === 1 ? 'card' : 'cards'}</button>
            {done && <span role="status" className="chip">✓ {done}</span>}
          </div>
        )}
      </div>
    </div>
  )
}
