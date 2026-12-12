import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Database, ExternalLink, FileText, Inbox, KeyRound, Loader2, Plug, Plus, RefreshCw, Settings2, Trash2, Unplug } from 'lucide-react'
import { db, uid } from '../db/db'
import { createSubject } from '../db/ops'
import type { DatabaseMapping, Source, Subject } from '../db/types'
import { useSubjects } from '../hooks/data'
import { Modal, Toggle } from '../components/ui'
import { useSettings } from '../store/settings'
import { notify } from '../store/ui'
import { subjectLang } from '../lib/speech'
import { openExternal } from '../lib/updates'
import { explainError } from '../lib/notion/client'
import { extractFromBlocks, guessMapping, mapRow, RULE_LABEL, type Candidate, type Rule } from '../lib/notion/extract'
import { databaseTitle, pageTitle } from '../lib/notion/text'
import type { NotionDatabase, NotionPage } from '../lib/notion/types'
import { notionApi, useNotion } from '../lib/notion/service'
import { removeSource, restoreDiscarded } from '../lib/notion/sync'

const INTEGRATIONS_URL = 'https://www.notion.so/my-integrations'

const timeAgo = (t?: number) => {
  if (!t) return 'never'
  const m = Math.round((Date.now() - t) / 60_000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`
}

export default function Connections() {
  const n = useNotion()
  const sources = useLiveQuery(() => db.sources.orderBy('notionId').toArray(), [])
  const subjects = useSubjects()
  const inboxCount = useLiveQuery(() => db.inbox.count(), [], 0)
  const { notionAutoSync, set } = useSettings()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Source | null>(null)
  const [confirmRemove, setConfirmRemove] = useState<Source | null>(null)
  useEffect(() => { n.init() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const subjectName = (id: string) => subjects?.find((s) => s.id === id)?.name ?? 'a removed subject'

  return (
    <>
      <div className="pagehead">
        <div>
          <div className="eyebrow muted" style={{ marginBottom: 8 }}>Bring your notes in</div>
          <h1>Connections</h1>
          <p>Bloom reads only the Notion pages you choose, finds cards in them with its own rules (no AI needed), and puts new ones in your inbox to check.</p>
        </div>
        {inboxCount > 0 && <Link className="btn" to="/inbox"><Inbox size={17} aria-hidden />Inbox ({inboxCount})</Link>}
      </div>

      <div className="grid2" style={{ alignItems: 'start' }}>
        <div className="stack" style={{ gap: 16 }}>
          <div className="card">
            <div className="section-title">
              <h2 className="row" style={{ gap: 10 }}><span className="notion-mark" aria-hidden>N</span>Notion</h2>
              {n.status === 'connected' && <span className="chip">{n.demo ? 'Demo' : 'Connected'}{n.workspace && !n.demo ? ` · ${n.workspace}` : ''}</span>}
            </div>

            {n.status === 'checking' && <p className="muted">Checking…</p>}
            {n.status === 'unavailable' && <NotionInBrowser onDemo={() => n.startDemo()} />}
            {n.status === 'disconnected' && <NotionSetup />}
            {n.status === 'connected' && (
              <>
                {n.demo && <p className="small muted" style={{ marginBottom: 10 }}>You’re trying Bloom with a pretend workspace (a Vocabulary database and CCNA notes). Nothing is sent anywhere.</p>}
                <div className="row wrap">
                  <button className="btn" onClick={() => n.sync()} disabled={!!n.syncing || !sources?.length}>
                    {n.syncing ? <Loader2 size={17} className="spin" aria-hidden /> : <RefreshCw size={17} aria-hidden />}
                    {n.syncing ? `Syncing ${n.syncing}…` : 'Sync now'}
                  </button>
                  <button className="ghost" onClick={() => setAdding(true)}><Plus size={17} aria-hidden />Choose what to sync</button>
                  <button className="ghost" onClick={() => n.disconnect()}><Unplug size={17} aria-hidden />Disconnect</button>
                </div>
                <Toggle label="Sync automatically" help="When Bloom opens and every 30 minutes while it’s open." value={notionAutoSync} onChange={(v) => set({ notionAutoSync: v })} />
              </>
            )}
            {n.error && <p className="small" role="alert" style={{ color: 'var(--danger)', marginTop: 10 }}>{n.error}</p>}
          </div>

          <div className="card list">
            <div className="section-title" style={{ padding: '18px 18px 0' }}><h2>What Bloom syncs</h2></div>
            {!sources?.length ? (
              <div className="empty" style={{ margin: 18 }}>
                <p>Nothing yet. {n.status === 'connected' ? 'Choose a page or database, like your English vocabulary, and the subject it should feed.' : 'Connect Notion first.'}</p>
                {n.status === 'connected' && <button className="btn" style={{ marginTop: 12 }} onClick={() => setAdding(true)}><Plus size={17} aria-hidden />Choose what to sync</button>}
              </div>
            ) : sources.map((s) => (
              <div className="listrow" key={s.id}>
                {s.kind === 'database' ? <Database size={20} aria-label="Database" /> : <FileText size={20} aria-label="Page" />}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{s.title}</strong>
                  <span className="small muted">
                    → {subjectName(s.subjectId)} · {s.mode === 'auto' && s.kind === 'database' ? 'adds directly' : 'to your inbox'}
                    {s.kind === 'page' && s.includeSubpages ? ' · with sub-pages' : ''}
                    {s.writeBack ? ' · writes Status back' : ''}
                  </span>
                  <span className="small muted" style={{ display: 'block' }}>Last sync {timeAgo(s.lastRunAt)}{s.lastResult ? `: ${s.lastResult}` : ''}</span>
                  {!!s.dismissed?.length && (
                    <button className="link small" disabled={!!n.syncing || n.status !== 'connected'} onClick={async () => { await restoreDiscarded(s.id); await n.sync({ sourceId: s.id, full: true }) }}>
                      {s.dismissed.length} discarded · Bring back
                    </button>
                  )}
                </div>
                <button className="iconbtn" aria-label={`Sync ${s.title} now`} disabled={!!n.syncing || n.status !== 'connected'} onClick={() => n.sync({ sourceId: s.id })}><RefreshCw size={17} /></button>
                <button className="iconbtn" aria-label={`Settings for ${s.title}`} disabled={n.status !== 'connected'} onClick={() => setEditing(s)}><Settings2 size={17} /></button>
                <button className="iconbtn" aria-label={`Stop syncing ${s.title}`} onClick={() => setConfirmRemove(s)}><Trash2 size={17} /></button>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>How Bloom reads your notes</h2>
          <p className="small muted" style={{ margin: '6px 0 12px' }}>Bloom’s own rules, so it keeps working without any AI service. Write notes like this and they become cards:</p>
          <ul className="rules">
            <li><strong>Database rows</strong><span>Word → Meaning, plus Example. Bloom guesses the columns; you can change them.</span></li>
            <li><strong>Toggles</strong><span>▸ The toggle title is the question, what’s inside is the answer.</span></li>
            <li><strong>Term and meaning</strong><span>“ubiquitous – found everywhere”, “OSPF = link-state protocol”, “grasp: understand”</span></li>
            <li><strong>Nested lists</strong><span>A short item with indented items under it.</span></li>
            <li><strong>Tables</strong><span>Columns named Word/Term, Meaning/Definition, Example.</span></li>
            <li><strong>Questions</strong><span>“Q: … A: …”, or a heading ending in “?” with text under it.</span></li>
            <li><strong>Bold terms</strong><span><b>Subnet mask</b> decides which part is the network.</span></li>
            <li><strong>Highlighted words</strong><span>Colour or underline words in a sentence to make a fill-in-the-blank card.</span></li>
          </ul>
          <p className="small muted" style={{ marginTop: 12 }}>Every card remembers where it came from. Change it in Notion and the card updates while keeping your progress. Delete it in Notion and the card is paused, not lost.</p>
        </div>
      </div>

      {adding && <AddSource existing={sources ?? []} subjects={subjects ?? []} onClose={() => setAdding(false)} />}
      {editing && <SourceForm source={editing} subjects={subjects ?? []} onClose={() => setEditing(null)} />}
      {confirmRemove && (
        <Modal title={`Stop syncing “${confirmRemove.title}”?`} onClose={() => setConfirmRemove(null)}>
          <p>Cards you already have from it stay in Bloom with all their progress. Its items waiting in your inbox are removed. Nothing changes in Notion.</p>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
            <button className="ghost" onClick={() => setConfirmRemove(null)}>Keep it</button>
            <button className="btn danger" onClick={async () => { await removeSource(confirmRemove.id); setConfirmRemove(null); notify('Stopped syncing') }}>Stop syncing</button>
          </div>
        </Modal>
      )}
    </>
  )
}

function NotionInBrowser({ onDemo }: { onDemo: () => void }) {
  return (
    <div className="stack">
      <p>Notion sync works in the <strong>Windows app</strong>. Notion doesn’t let web pages read it directly, and the app keeps your Notion key safe in Windows Credential Manager.</p>
      <div className="row wrap">
        <button className="ghost" onClick={onDemo}><Plug size={17} aria-hidden />Try it with a demo workspace</button>
      </div>
    </div>
  )
}

function NotionSetup() {
  const connect = useNotion((s) => s.connect)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className="stack">
      <ol className="steps">
        <li>Open <button className="link" onClick={() => openExternal(INTEGRATIONS_URL)}>Notion’s connections page <ExternalLink size={13} aria-hidden /></button> → <b>New connection</b>. Name it <b>Bloom</b> and choose <b>API token</b> (not OAuth).</li>
        <li>Under <b>Capabilities</b>, keep <b>Read content</b> and <b>Update content</b> on (Bloom only updates the Status column, and only if you turn that on).</li>
        <li>Copy the token (it starts with <code>ntn_</code>) and paste it below.</li>
        <li>Choose what Bloom may read: on the connection’s <b>Access</b> tab add pages, or open a page in Notion → <b>•••</b> → <b>Connections</b> → <b>Bloom</b>. Bloom can’t see anything else.</li>
      </ol>
      <form className="row wrap" onSubmit={async (e) => { e.preventDefault(); setBusy(true); const ok = await connect(token); setBusy(false); if (ok) { setToken(''); notify('Connected to Notion') } }}>
        <label className="grow" style={{ minWidth: 220 }}>
          <span className="sr-only">Notion key</span>
          <input className="input" type="password" autoComplete="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} placeholder="ntn_…" />
        </label>
        <button className="btn" type="submit" disabled={!token.trim() || busy}>{busy ? <Loader2 size={17} className="spin" aria-hidden /> : <KeyRound size={17} aria-hidden />}Connect</button>
      </form>
      <p className="small muted">The key is saved in Windows Credential Manager, not in Bloom’s files or backups. Disconnect removes it.</p>
    </div>
  )
}

/* ---------- choosing a page or database ---------- */

type Found = { id: string; kind: 'database' | 'page'; title: string; edited: string; raw: NotionPage | NotionDatabase }

function AddSource({ existing, subjects, onClose }: { existing: Source[]; subjects: Subject[]; onClose: () => void }) {
  const [items, setItems] = useState<Found[] | null>(null)
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  const [chosen, setChosen] = useState<Found | null>(null)

  useEffect(() => {
    const api = notionApi()
    if (!api) return
    api.search().then((all) => {
      // Database rows are part of their database, so only top-level pages and databases are listed.
      setItems(all.filter((x) => x.object === 'database' || (x as NotionPage).parent?.type !== 'database_id').map((x) => ({
        id: x.id,
        kind: x.object,
        title: x.object === 'database' ? databaseTitle(x) : pageTitle(x as NotionPage),
        edited: x.last_edited_time ?? '',
        raw: x,
      })))
    }).catch((e) => setError(explainError(e)))
  }, [])

  if (chosen) return <SourceForm found={chosen} subjects={subjects} onClose={onClose} />

  const added = new Set(existing.map((s) => s.notionId))
  const shown = (items ?? []).filter((i) => i.title.toLowerCase().includes(q.toLowerCase()))
  return (
    <Modal title="Choose what Bloom syncs" onClose={onClose} wide>
      <p className="small muted">These are the pages and databases you shared with Bloom in Notion. Missing one? In Notion: ••• → Connections → Bloom, then reopen this.</p>
      <input className="input" style={{ margin: '12px 0' }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by name" aria-label="Filter by name" />
      {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
      {!items && !error && <p className="muted"><Loader2 size={16} className="spin" aria-hidden /> Asking Notion…</p>}
      {items && !shown.length && <div className="empty"><p>Nothing shared with Bloom yet. Share a page with the Bloom integration in Notion, then try again.</p></div>}
      <div className="card flat list" style={{ maxHeight: '50vh', overflow: 'auto' }}>
        {shown.map((i) => (
          <button key={i.id} className="listrow pickrow" disabled={added.has(i.id)} onClick={() => setChosen(i)}>
            {i.kind === 'database' ? <Database size={20} aria-hidden /> : <FileText size={20} aria-hidden />}
            <span style={{ flex: 1, textAlign: 'left' }}><strong>{i.title}</strong><span className="small muted">{i.kind === 'database' ? 'Database' : 'Page'}{added.has(i.id) ? ' · already syncing' : ''}</span></span>
          </button>
        ))}
      </div>
    </Modal>
  )
}

/* ---------- settings for one source (new or existing) ---------- */

/** Catches settings that would write misleading progress into Notion. */
function statusWarning(v: { fresh: string; learning: string; known: string }): string | null {
  if (v.learning === v.known) return `Both are “${v.known}”, so Notion can’t show the difference between learning and knowing a word.`
  if (v.learning === v.fresh) return `Words you are studying would be marked “${v.fresh}”. Usually “While learning” should be something like “Learning”.`
  if (/new|not started|to learn/i.test(v.known)) return `Words you know well would be marked “${v.known}”. Usually “When known” should be something like “Known”.`
  return null
}

/** Which Notion column types make sense for each part of a card. */
const fits = (key: 'front' | 'back' | 'example' | 'tags', type: string) =>
  key === 'tags' ? type === 'multi_select'
    : key === 'front' ? ['title', 'rich_text'].includes(type)
      : ['title', 'rich_text', 'formula', 'select', 'url'].includes(type)

/** Picks the subject a Notion page most likely belongs to, or nothing if unsure. */
export function guessSubjectFor(title: string, subjects: Subject[]): Subject | undefined {
  const t = title.toLowerCase()
  const words = t.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2)
  const byName = subjects.find((s) => {
    const n = s.name.toLowerCase()
    return t.includes(n) || words.some((w) => n.split(/\s+/).includes(w))
  })
  if (byName) return byName
  // Vocabulary lists belong with the English subject (or whichever language the title names).
  if (/vocab|words?\b|phrases?|idioms?|expressions?|slang/.test(t)) {
    const lang = /polish|polski/.test(t) ? 'pl' : /german|deutsch/.test(t) ? 'de' : 'en'
    return subjects.find((s) => subjectLang(s).startsWith(lang))
  }
  return undefined
}

const COLORS: Subject['color'][] = ['lav', 'mint', 'peach', 'blue', 'yellow']
const NEW_SUBJECT = '__new__'

function SourceForm({ source, found, subjects, onClose }: { source?: Source; found?: Found; subjects: Subject[]; onClose: () => void }) {
  const sync = useNotion((s) => s.sync)
  const kind = source?.kind ?? found!.kind
  const notionId = source?.notionId ?? found!.id
  const title = source?.title ?? found!.title
  const guessSubject = guessSubjectFor(title, subjects)
  // No confident guess? Suggest a new subject named after the page rather than a wrong existing one.
  const [subjectId, setSubjectId] = useState(source?.subjectId ?? guessSubject?.id ?? NEW_SUBJECT)
  const [newName, setNewName] = useState(title)
  const [mode, setMode] = useState<Source['mode']>(source?.mode ?? 'inbox')
  const [includeSubpages, setIncludeSubpages] = useState(source?.includeSubpages ?? false)
  const [rules, setRules] = useState<string[] | undefined>(source?.rules)
  const [writeBack, setWriteBack] = useState(source?.writeBack ?? kind === 'database')
  const [db0, setDb0] = useState<NotionDatabase | null>(null)
  const [mapping, setMapping] = useState<DatabaseMapping | undefined>(source?.mapping)
  const [preview, setPreview] = useState<Candidate[] | null>(null)
  const [rows, setRows] = useState<NotionPage[] | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const subject = subjects.find((s) => s.id === subjectId)
  const english = subjectId === NEW_SUBJECT ? /english|vocab/i.test(newName) : subjectLang(subject).startsWith('en')
  const [fillMissing, setFillMissing] = useState(source?.fillMissing ?? english)

  // Read the database's columns (or the page's content) to guess the setup and show a preview.
  useEffect(() => {
    const api = notionApi()
    if (!api) return
    ;(async () => {
      try {
        if (kind === 'database') {
          const d = await api.database(notionId)
          setDb0(d)
          const m = source?.mapping ?? guessMapping(d)
          setMapping(m)
          setRows(await api.queryDatabase(notionId))
        } else {
          setPreview(extractFromBlocks(await api.blocks(notionId), notionId))
        }
      } catch (e) { setError(explainError(e)) }
    })()
  }, [kind, notionId, source?.mapping])

  // Database previews are re-mapped whenever you change a column.
  const allFound = useMemo(() => (kind === 'database' && rows && mapping ? rows.map((r) => mapRow(r, mapping)).filter((c): c is Candidate => !!c) : preview), [kind, rows, mapping, preview])
  const shownPreview = useMemo(() => (kind === 'page' && rules && allFound ? allFound.filter((c) => rules.includes(c.rule)) : allFound), [kind, rules, allFound])
  // How many cards each pattern found on this page, so you can switch noisy ones off.
  const ruleCounts = useMemo(() => {
    const m = new Map<Rule, number>()
    for (const c of allFound ?? []) m.set(c.rule, (m.get(c.rule) ?? 0) + 1)
    return [...m.entries()]
  }, [allFound])
  const toggleRule = (r: Rule) => setRules((cur) => {
    const on = cur ?? ruleCounts.map(([k]) => k as string)
    const next = on.includes(r) ? on.filter((x) => x !== r) : [...on, r]
    return next
  })

  const columns = db0 ? Object.entries(db0.properties) : []
  const statusOptions = mapping?.status ? ((db0?.properties[mapping.status]?.select ?? db0?.properties[mapping.status]?.status)?.options.map((o) => o.name) ?? []) : []
  const setMap = (patch: Partial<DatabaseMapping>) => setMapping((m) => ({ ...(m ?? { front: '', back: '' }), ...patch }))

  const save = async () => {
    if (kind === 'database' && !mapping?.front) { setError('Choose which column holds the word or question.'); return }
    setSaving(true)
    let target = subjectId
    if (target === NEW_SUBJECT) {
      target = await createSubject({ name: newName.trim() || title, description: `From Notion: ${title}`, color: COLORS[subjects.length % COLORS.length], icon: /english|vocab|polish|german|word/i.test(newName) ? 'book' : 'leaf' })
    }
    const data: Source = {
      id: source?.id ?? uid(),
      provider: 'notion', notionId, kind, title, subjectId: target,
      mode: kind === 'database' ? mode : 'inbox',
      includeSubpages: kind === 'page' && includeSubpages,
      rules: kind === 'page' ? rules : undefined,
      mapping: kind === 'database' ? mapping : undefined,
      writeBack: kind === 'database' && writeBack && !!mapping?.status,
      fillMissing,
      dismissed: source?.dismissed,
      lastSyncedAt: source?.lastSyncedAt,
      lastRunAt: source?.lastRunAt,
      lastResult: source?.lastResult,
      createdAt: source?.createdAt ?? Date.now(),
    }
    // A different subject or columns means reading everything again.
    if (source && (source.subjectId !== target || JSON.stringify(source.mapping) !== JSON.stringify(mapping) || source.includeSubpages !== data.includeSubpages || JSON.stringify(source.rules) !== JSON.stringify(data.rules))) data.lastSyncedAt = undefined
    await db.sources.put(data)
    onClose()
    await sync({ sourceId: data.id })
  }

  return (
    <Modal title={source ? `Settings for “${title}”` : `Sync “${title}”`} onClose={onClose} wide>
      <div className="grid2" style={{ gap: 18, alignItems: 'start' }}>
        <div>
          <label className="field">
            <span>Put the cards in</span>
            <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              <option value={NEW_SUBJECT}>+ A new subject…</option>
            </select>
          </label>
          {subjectId === NEW_SUBJECT && <label className="field"><span>Name of the new subject</span><input value={newName} onChange={(e) => setNewName(e.target.value)} /></label>}

          {kind === 'database' && db0 && mapping && (
            <fieldset className="field" style={{ border: 0, padding: 0 }}>
              <span>Which column is which</span>
              <div className="mapgrid">
                {([['front', 'Front (word / question)', true], ['back', 'Back (meaning / answer)', false], ['example', 'Example', false], ['tags', 'Tags', false]] as const).map(([key, label, required]) => (
                  <label key={key}>
                    <span className="small">{label}</span>
                    <select className="input" value={mapping[key] ?? ''} onChange={(e) => setMap({ [key]: e.target.value || undefined })}>
                      {!required && <option value="">None</option>}
                      {columns.filter(([, p]) => fits(key, p.type)).map(([name]) => <option key={name} value={name}>{name}</option>)}
                    </select>
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {kind === 'database' && (
            <div className="field">
              <span>New rows</span>
              <div className="seg" role="radiogroup" aria-label="New rows">
                <button role="radio" aria-checked={mode === 'inbox'} onClick={() => setMode('inbox')}>Wait in my inbox</button>
                <button role="radio" aria-checked={mode === 'auto'} onClick={() => setMode('auto')}>Add directly</button>
              </div>
            </div>
          )}
          {kind === 'page' && <Toggle label="Include sub-pages" help="Also read pages inside this page (up to 40 pages, 3 levels deep)." value={includeSubpages} onChange={setIncludeSubpages} />}
          <Toggle label="Fill in missing meanings" help="For English words with an empty meaning, look it up in the free dictionary. Only changes Bloom, not Notion." value={fillMissing} onChange={setFillMissing} />
          {kind === 'database' && mapping?.status !== undefined && (
            <>
              <Toggle label={`Write progress to “${mapping.status}”`} help="After you study a word, Bloom sets it to Learning, then Known once you remember it for weeks. Words you haven’t studied in Bloom are left alone." value={writeBack} onChange={setWriteBack} />
              {writeBack && mapping.statusValues && statusWarning(mapping.statusValues) && (
                <div className="row wrap" role="alert" style={{ marginBottom: 8, gap: 8 }}>
                  <p className="small" style={{ color: 'var(--danger)', flex: 1, minWidth: 200 }}>{statusWarning(mapping.statusValues)}</p>
                  {db0 && guessMapping(db0).statusValues && (
                    <button type="button" className="ghost" onClick={() => setMap({ statusValues: guessMapping(db0).statusValues })}>Use suggested values</button>
                  )}
                </div>
              )}
              {writeBack && mapping.statusValues && (
                <div className="mapgrid">
                  {(['learning', 'known'] as const).map((k) => (
                    <label key={k}>
                      <span className="small">{k === 'learning' ? 'While learning' : 'When known'}</span>
                      <select className="input" value={mapping.statusValues![k]} onChange={(e) => setMap({ statusValues: { ...mapping.statusValues!, [k]: e.target.value } })}>
                        {statusOptions.map((o) => <option key={o} value={o}>{o}</option>)}
                      </select>
                    </label>
                  ))}
                </div>
              )}
            </>
          )}
          {kind === 'database' && db0 && !mapping?.status && <p className="small muted">Add a Select column named “Status” (New / Learning / Known) in Notion if you’d like Bloom to write your progress back.</p>}
        </div>

        <div>
          <h3 style={{ marginBottom: 8 }}>Preview</h3>
          {error && <p role="alert" style={{ color: 'var(--danger)' }}>{error}</p>}
          {!shownPreview && !error && <p className="muted"><Loader2 size={16} className="spin" aria-hidden /> Reading from Notion…</p>}
          {shownPreview && (
            <>
              {kind === 'page' && ruleCounts.length > 0 && (
                <div className="row wrap" role="group" aria-label="Patterns to use on this page" style={{ gap: 6, marginBottom: 10 }}>
                  {ruleCounts.map(([r, n]) => (
                    <button key={r} type="button" className="pill" aria-pressed={!rules || rules.includes(r)} onClick={() => toggleRule(r)}>
                      {RULE_LABEL[r]} ({n})
                    </button>
                  ))}
                </div>
              )}
              <p className="small muted">Bloom found <strong>{shownPreview.length}</strong> {shownPreview.length === 1 ? 'card' : 'cards'}{kind === 'page' && includeSubpages ? ' on this page (sub-pages are read when it syncs)' : ''}.</p>
              <div className="stack" style={{ gap: 8, marginTop: 10, maxHeight: 320, overflow: 'auto' }}>
                {shownPreview.slice(0, 6).map((c) => (
                  <div key={c.key} className="card flat preview-card">
                    <strong>{c.front}</strong>
                    <span className="small">{c.back || <em className="muted">{fillMissing ? 'No meaning yet; Bloom will look it up' : 'No meaning yet'}</em>}</span>
                    <span className="small muted">{RULE_LABEL[c.rule]}</span>
                  </div>
                ))}
                {kind === 'page' && !shownPreview.length && <p className="small muted">No card-shaped notes on this page. See “How Bloom reads your notes” for the patterns it understands.</p>}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 18 }}>
        <button className="ghost" onClick={onClose}>Cancel</button>
        <button className="btn" onClick={save} disabled={saving || (!!error && !db0 && !preview)}>{source ? 'Save and sync' : 'Start syncing'}</button>
      </div>
    </Modal>
  )
}

