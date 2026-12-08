import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BookOpen, ClipboardPaste, Layers, ListPlus, Send, Sparkles, Sprout, X } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Modal } from './ui'
import { Logo, SubjectGlyph } from './Art'
import { useUI, notify } from '../store/ui'
import { useSettings } from '../store/settings'
import { db } from '../db/db'
import { addCard, createSubject, existingFronts, normText } from '../db/ops'
import type { SubjectColor, SubjectIcon } from '../db/types'
import { backFromInfo, lookupWithTranslation, type WordInfo } from '../lib/dictionary'
import { useSubjects } from '../hooks/data'
import { LANGUAGES, subjectLang } from '../lib/speech'
import { SpeakButton } from './Speak'

export function Overlays() {
  const overlay = useUI((s) => s.overlay)
  if (overlay === 'search') return <SearchDialog />
  if (overlay === 'create') return <CreateMenu />
  if (overlay === 'newDeck') return <NewDeckDialog />
  if (overlay === 'quickAdd') return <QuickAdd />
  if (overlay === 'sprout') return <SproutPanel />
  return null
}

/* ---------- Search / command palette ---------- */

function SearchDialog() {
  const close = useUI((s) => s.close)
  const nav = useNavigate()
  const settings = useSettings()
  const [q, setQ] = useState('')
  const subjects = useSubjects()
  const cards = useLiveQuery(() => db.cards.toArray(), [])
  const go = (to: string) => { close(); nav(to) }
  const commands: [string, () => void][] = [
    ['Start studying', () => go('/study')],
    ['Add many cards', () => go('/add')],
    ['Dark theme', () => { settings.set({ theme: 'dark' }); close() }],
    ['Light theme', () => { settings.set({ theme: 'light' }); close() }],
    ['Focus mode', () => { settings.set({ mode: 'focus' }); close() }],
    ['Balanced mode', () => { settings.set({ mode: 'balanced' }); close() }],
    ['Playful mode', () => { settings.set({ mode: 'playful' }); close() }],
    ['Open settings', () => go('/settings')],
    ['Quick add a word', () => useUI.getState().open('quickAdd', { quickText: '' })],
  ]
  const isCmd = q.startsWith('>')
  const term = normText(isCmd ? q.slice(1) : q)
  const results = useMemo(() => {
    if (isCmd) return commands.filter(([n]) => normText(n).includes(term)).map(([n, run]) => ({ key: n, kind: 'Command', text: n, where: '', run }))
    const out: { key: string; kind: string; text: string; where: string; run: () => void }[] = []
    subjects?.forEach((s) => { if (!term || normText(s.name).includes(term)) out.push({ key: s.id, kind: 'Deck', text: s.name, where: s.description, run: () => go(`/deck/${s.id}`) }) })
    if (term) cards?.forEach((c) => {
      if (normText(`${c.front} ${c.back} ${c.tags.join(' ')}`).includes(term)) {
        out.push({ key: c.id, kind: 'Card', text: c.front, where: subjects?.find((s) => s.id === c.subjectId)?.name ?? '', run: () => go(`/deck/${c.subjectId}?card=${c.id}`) })
      }
    })
    return out.slice(0, 12)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term, isCmd, subjects, cards])
  const [active, setActive] = useState(0)
  useEffect(() => setActive(0), [q])
  return (
    <Modal title="Search your knowledge" onClose={close}>
      <input className="input" aria-label="Search" placeholder="Find a deck or card… (type > for commands)" value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
          if (e.key === 'Enter') results[active]?.run()
        }} style={{ marginTop: 10 }} />
      <div role="listbox" aria-label="Results" style={{ marginTop: 8 }}>
        {results.map((r, i) => (
          <button key={r.key} role="option" aria-selected={i === active} className="answer" style={{ borderColor: i === active ? 'var(--green)' : undefined }} onClick={r.run} onMouseEnter={() => setActive(i)}>
            <span className="chip" style={{ padding: '3px 8px' }}>{r.kind}</span><span className="grow">{r.text}</span><span className="small muted">{r.where}</span>
          </button>
        ))}
        {!results.length && <p className="muted" style={{ padding: 8 }}>Nothing found. Try another word, or type &gt; for commands.</p>}
      </div>
      <p className="small muted" style={{ marginTop: 8 }}>↑↓ to move · Enter to open · Esc to close</p>
    </Modal>
  )
}

/* ---------- Create menu ---------- */

function CreateMenu() {
  const { close, open } = useUI()
  const nav = useNavigate()
  const go = (to: string) => { close(); nav(to) }
  const opts = [
    { t: 'Flashcard', d: 'One question and answer, with a picture if you like.', c: 'lav', icon: Layers, run: () => go('/card/new') },
    { t: 'New subject', d: 'Start a new deck with its own color.', c: 'mint', icon: BookOpen, run: () => open('newDeck') },
    { t: 'Paste a list', d: 'Many words at once, meanings filled in.', c: 'yellow', icon: ListPlus, run: () => go('/add') },
    { t: 'Quick add a word', d: 'Ctrl Shift B, from anywhere in Bloom.', c: 'peach', icon: ClipboardPaste, run: () => open('quickAdd', { quickText: '' }) },
  ]
  return (
    <Modal title="Create something new" onClose={close}>
      <div className="grid2" style={{ marginTop: 14 }}>
        {opts.map((o) => (
          <button key={o.t} className={`subject ${o.c}`} onClick={o.run}>
            <span className="sub-icon"><o.icon size={22} aria-hidden /></span>
            <span className="name">{o.t}</span><small>{o.d}</small>
          </button>
        ))}
      </div>
    </Modal>
  )
}

/* ---------- New subject ---------- */

const COLORS: [SubjectColor, string][] = [['lav', 'Lavender'], ['mint', 'Mint'], ['peach', 'Coral'], ['blue', 'Ocean'], ['yellow', 'Sunflower']]
const ICONS: [SubjectIcon, string][] = [['book', 'Book'], ['network', 'Network'], ['code', 'Code'], ['globe', 'Language'], ['sigma', 'Maths'], ['map', 'Map'], ['leaf', 'Leaf']]

function NewDeckDialog() {
  const close = useUI((s) => s.close)
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [color, setColor] = useState<SubjectColor>('lav')
  const [icon, setIcon] = useState<SubjectIcon>('book')
  const [lang, setLang] = useState<string | null>(null)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const id = await createSubject({ name: name.trim(), description: description.trim() || 'New subject', color, icon, lang: lang ?? subjectLang({ name }) })
    close()
    notify('New subject created')
    nav(`/deck/${id}`)
  }
  return (
    <Modal title="New subject" onClose={close}>
      <form onSubmit={submit}>
        <label className="field"><span>Name</span><input required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mathematics" /></label>
        <label className="field"><span>Description</span><input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What are you learning?" /></label>
        <div className="field"><span>Color</span>
          <div role="radiogroup" aria-label="Color" className="row wrap">
            {COLORS.map(([c, n]) => (
              <button type="button" key={c} role="radio" aria-checked={color === c} aria-label={n} title={n} onClick={() => setColor(c)} className={c}
                style={{ width: 44, height: 44, borderRadius: 14, border: `3px solid ${color === c ? 'var(--green)' : 'transparent'}`, fontWeight: 800 }}>{color === c ? '✓' : ''}</button>
            ))}
          </div>
        </div>
        <div className="field"><span>Icon</span>
          <div role="radiogroup" aria-label="Icon" className="row wrap">
            {ICONS.map(([i, n]) => (
              <button type="button" key={i} role="radio" aria-checked={icon === i} aria-label={n} title={n} onClick={() => setIcon(i)} className="iconbtn"
                style={{ width: 44, height: 44, borderColor: icon === i ? 'var(--green)' : undefined, background: icon === i ? 'var(--soft)' : undefined }}><SubjectGlyph icon={i} size={20} /></button>
            ))}
          </div>
        </div>
        <label className="field"><span>Pronunciation</span>
          <select value={lang ?? subjectLang({ name })} onChange={(e) => setLang(e.target.value)}>{LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <button className="btn wide" type="submit">Create subject</button>
      </form>
    </Modal>
  )
}

/* ---------- Quick add (Ctrl Shift B) ---------- */

export function QuickAdd() {
  const { close, quickText } = useUI()
  const settings = useSettings()
  const subjects = useSubjects()
  const [word, setWord] = useState(quickText)
  const [info, setInfo] = useState<WordInfo | null>(null)
  const [back, setBack] = useState('')
  const [example, setExample] = useState('')
  const [busy, setBusy] = useState(false)
  const [deck, setDeck] = useState<string>('')
  const ctl = useRef<AbortController | null>(null)

  useEffect(() => {
    if (deck || !subjects?.length) return
    const pref = subjects.find((s) => s.id === settings.captureDeckId) ?? subjects.find((s) => /english|vocab/i.test(s.name)) ?? subjects[0]
    setDeck(pref.id)
  }, [subjects, deck, settings.captureDeckId])

  useEffect(() => {
    if (quickText) return
    navigator.clipboard?.readText?.().then((t) => { const w = t.trim(); if (w && w.length < 60 && !w.includes('\n')) setWord(w) }).catch(() => {})
  }, [quickText])

  useEffect(() => {
    const w = word.trim()
    setInfo(null)
    if (!w || w.length > 60) return
    const t = setTimeout(async () => {
      ctl.current?.abort()
      ctl.current = new AbortController()
      setBusy(true)
      const r = await lookupWithTranslation(w, settings.translateTo, ctl.current.signal)
      setBusy(false)
      setInfo(r)
      setBack(backFromInfo(r))
      setExample(r.example ?? '')
    }, 450)
    return () => clearTimeout(t)
  }, [word, settings.translateTo])

  const save = async () => {
    const w = word.trim()
    if (!w || !deck) return
    if ((await existingFronts(deck)).has(normText(w))) { notify(`“${w}” is already in this deck`); return }
    await addCard({ subjectId: deck, front: w, back: back.trim() || '(add a meaning)', example, source: 'quick' })
    settings.set({ captureDeckId: deck })
    notify(`Added “${w}”. First review today.`)
    close()
  }

  return (
    <Modal title="Quick add" onClose={close}>
      <p className="small muted">Copy a word anywhere, then press <span className="kbd">Ctrl</span> <span className="kbd">Shift</span> <span className="kbd">B</span>. Bloom fills in the meaning.</p>
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: -8 }}><SpeakButton text={word} lang={subjectLang(subjects?.find((s) => s.id === deck))} small /></div>
      <label className="field"><span>Word or phrase</span><input value={word} onChange={(e) => setWord(e.target.value)} placeholder="e.g. ephemeral" onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) save() }} /></label>
      {busy && <p className="small muted">Looking it up…</p>}
      {info && (info.phonetic || info.partOfSpeech) && <p className="small muted">{[info.partOfSpeech, info.phonetic].filter(Boolean).join(' · ')}</p>}
      {info && !info.found && word.trim() && <p className="small muted">No dictionary entry found (or you’re offline). Type the meaning yourself.</p>}
      <label className="field"><span>Meaning</span><textarea value={back} onChange={(e) => setBack(e.target.value)} style={{ minHeight: 70 }} /></label>
      <label className="field"><span>Example (optional)</span><input value={example} onChange={(e) => setExample(e.target.value)} /></label>
      <label className="field"><span>Deck</span>
        <select value={deck} onChange={(e) => setDeck(e.target.value)}>{subjects?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      </label>
      <div className="row"><button className="btn grow" onClick={save} disabled={!word.trim() || !deck}>Add to Bloom</button><span className="small muted desktop-only">Ctrl Enter</span></div>
    </Modal>
  )
}

/* ---------- Sprout ---------- */

function SproutPanel() {
  const { close, sproutContext } = useUI()
  const nav = useNavigate()
  const [msgs, setMsgs] = useState<{ me: boolean; text: string }[]>([])
  const [text, setText] = useState('')
  const intro = sproutContext
    ? `Here’s the idea behind “${sproutContext.front}”: ${sproutContext.back}${sproutContext.example ? ` For example: ${sproutContext.example}` : ''}`
    : 'Hi! I can point you to what to study next, turn words into cards, or quiz you. Pick one below.'
  const say = (me: string, reply: string) => setMsgs((m) => [...m, { me: true, text: me }, { me: false, text: reply }])
  const send = () => {
    const t = text.trim()
    if (!t) return
    setText('')
    say(t, 'Full AI answers are coming in a later version (they need an AI key in Settings). For now I can open a quiz, help you add cards, or show what’s due.')
  }
  return (
    <aside className="panel" role="dialog" aria-label="Sprout, your learning companion">
      <div className="row" style={{ padding: '14px 16px', borderBottom: '1px solid var(--line)' }}>
        <Logo size={38} />
        <div className="grow"><strong style={{ display: 'block' }}>Sprout</strong><span className="small muted">Your learning companion</span></div>
        <button className="iconbtn" aria-label="Close Sprout" onClick={close}><X size={18} /></button>
      </div>
      <div className="stack grow" style={{ padding: 16, overflow: 'auto' }}>
        <div className="bubble" style={{ background: 'var(--soft)' }}>{intro}</div>
        {msgs.map((m, i) => (
          <div key={i} className="bubble" style={{ alignSelf: m.me ? 'flex-end' : 'flex-start', background: m.me ? 'var(--mint)' : 'var(--soft)' }}>{m.text}</div>
        ))}
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="pill" onClick={() => { close(); nav('/practice/quiz') }}><Sparkles size={14} /> Quiz me</button>
          <button className="pill" onClick={() => { close(); nav('/add') }}><ListPlus size={14} /> Turn a list into cards</button>
          <button className="pill" onClick={() => { close(); nav('/study') }}><Sprout size={14} /> Study what’s due</button>
        </div>
      </div>
      <form className="row" style={{ padding: 12, borderTop: '1px solid var(--line)', gap: 8 }} onSubmit={(e) => { e.preventDefault(); send() }}>
        <input className="input grow" aria-label="Ask Sprout" placeholder="Ask about any card or topic…" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn" aria-label="Send" type="submit" style={{ padding: 11 }}><Send size={17} /></button>
      </form>
      <p className="small muted" style={{ padding: '0 14px 12px' }}>Sprout only speaks when you ask. Hide it any time in Settings.</p>
    </aside>
  )
}

