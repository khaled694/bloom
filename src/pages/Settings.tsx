import { Toggle } from '../components/ui'
import { useRef, useState } from 'react'
import { Download, Inbox, Plug, Trash2, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useSettings, type Density, type Mode, type Motion, type Theme } from '../store/settings'
import { exportAll, importAll, removeSampleData } from '../db/seed'
import { notify } from '../store/ui'
import { APP_VERSION, checkForUpdate, openExternal, RELEASES_URL, type UpdateInfo } from '../lib/updates'

function Seg<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => <button key={String(v)} role="radio" aria-checked={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  )
}

export default function Settings() {
  const s = useSettings()
  const file = useRef<HTMLInputElement>(null)
  const [confirmSample, setConfirmSample] = useState(false)
  const [pending, setPending] = useState<File | null>(null)
  const [upd, setUpd] = useState<UpdateInfo | null | 'none' | 'checking'>(null)
  const doExport = async () => {
    const data = await exportAll()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
    a.download = `bloom-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
    notify('Backup saved')
  }
  const doImport = async (f: File) => {
    setPending(null)
    try { await importAll(JSON.parse(await f.text())); notify('Backup restored') } catch (e) { notify((e as Error).message || 'That backup could not be read') }
  }
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow muted" style={{ marginBottom: 8 }}>Your learning space</div><h1>Make Bloom yours</h1><p>Every option changes how Bloom looks and feels. None of them change your progress.</p></div>
      </div>
      <div className="grid2" style={{ alignItems: 'start' }}>
        <div className="stack" style={{ gap: 16 }}>
          <div className="card mobile-only-card">
            <h2>Your notes</h2>
            <p className="small muted" style={{ margin: '6px 0 12px' }}>Bring words and notes in from Notion.</p>
            <div className="row wrap">
              <Link className="ghost" to="/connections"><Plug size={17} aria-hidden />Connections</Link>
              <Link className="ghost" to="/inbox"><Inbox size={17} aria-hidden />Inbox</Link>
            </div>
          </div>
          <div className="card">
            <h2>Experience mode</h2>
            <div className="grid3" role="radiogroup" aria-label="Experience mode" style={{ marginTop: 14, gap: 10 }}>
              {([['focus', 'Focus', 'Minimal motion and decoration. Gamification hidden.'], ['balanced', 'Balanced', 'Colorful, gentle motion. The default.'], ['playful', 'Playful', 'More motion, Sprout up front, bigger garden.']] as [Mode, string, string][]).map(([m, n, d]) => (
                <button key={m} role="radio" aria-checked={s.mode === m} onClick={() => s.set({ mode: m, motion: m === 'focus' ? 'off' : m === 'playful' ? 'full' : 'subtle' })} className="card flat" style={{ textAlign: 'left', padding: 14, borderWidth: 2, borderColor: s.mode === m ? 'var(--green)' : 'var(--line)', background: s.mode === m ? 'var(--soft)' : 'var(--bg)' }}>
                  <strong style={{ display: 'block' }}>{n}{s.mode === m ? ' ✓' : ''}</strong><span className="small muted">{d}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="card">
            <h2>Look</h2>
            <div className="settings-item"><strong>Theme</strong><Seg<Theme> label="Theme" value={s.theme} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'System']]} onChange={(theme) => s.set({ theme })} /></div>
            <div className="settings-item"><strong>Density</strong><Seg<Density> label="Density" value={s.density} options={[['comfortable', 'Comfortable'], ['compact', 'Compact']]} onChange={(density) => s.set({ density })} /></div>
            <div className="settings-item"><div><strong>Animation</strong><p className="small muted">Your system’s reduced-motion setting always wins.</p></div><Seg<Motion> label="Animation" value={s.motion} options={[['off', 'Off'], ['subtle', 'Subtle'], ['full', 'Full']]} onChange={(motion) => s.set({ motion })} /></div>
            <label className="settings-item"><div><strong>Card text size</strong><p className="small muted">{s.readSize}px</p></div><input type="range" min={14} max={24} value={s.readSize} onChange={(e) => s.set({ readSize: Number(e.target.value) })} aria-label="Card text size" style={{ accentColor: 'var(--green)' }} /></label>
            <label className="settings-item"><div><strong>Your name</strong><p className="small muted">Used for greetings only.</p></div><input className="input" style={{ width: 180 }} value={s.name} onChange={(e) => s.set({ name: e.target.value })} placeholder="Khaled" /></label>
          </div>
        </div>
        <div className="stack" style={{ gap: 16 }}>
          <div className="card">
            <h2>Learning</h2>
            <label className="settings-item"><div><strong>Desired retention · {Math.round(s.retention * 100)}%</strong><p className="small muted">Higher means more reviews and stronger memory. 90% suits most people.</p></div><input type="range" min={80} max={97} value={Math.round(s.retention * 100)} onChange={(e) => s.set({ retention: Number(e.target.value) / 100 })} aria-label="Desired retention" style={{ accentColor: 'var(--green)' }} /></label>
            <label className="settings-item"><div><strong>New cards per day</strong><p className="small muted">Across all subjects.</p></div><input className="input" type="number" min={0} max={500} value={s.newPerDay} onChange={(e) => s.set({ newPerDay: Math.max(0, Number(e.target.value) || 0) })} style={{ width: 90 }} /></label>
            <label className="settings-item"><div><strong>Translate new words to</strong><p className="small muted">For paste-a-list and quick add.</p></div>
              <select className="input" style={{ width: 160 }} value={s.translateTo} onChange={(e) => s.set({ translateTo: e.target.value })}><option value="">Off</option><option value="ar">Arabic</option><option value="pl">Polish</option><option value="de">German</option></select>
            </label>
          </div>
          <div className="card">
            <h2>Companion and calm</h2>
            <Toggle label="Show Sprout" help="The companion button. Sprout only speaks when you ask." value={s.sprout} onChange={(sprout) => s.set({ sprout })} />
            <Toggle label="Achievements and celebrations" help="Hidden automatically in Focus mode and exams." value={s.achievements} onChange={(achievements) => s.set({ achievements })} />
            <Toggle label="Read new cards aloud" help="In language subjects, Bloom says the word when each card appears. Press R any time to hear it." value={s.autoSpeak} onChange={(autoSpeak) => s.set({ autoSpeak })} />
            <Toggle label="Sound effects" help="Soft taps on flip and answer." value={s.sound} onChange={(sound) => s.set({ sound })} />
          </div>
          <div className="card">
            <h2>About Bloom</h2>
            <div className="settings-item">
              <div><strong>Version {APP_VERSION}</strong><p className="small muted">{upd === 'none' ? 'You have the newest version.' : upd === 'checking' ? 'Checking…' : upd ? `Version ${upd.version} is available.` : 'Bloom checks for updates once a day.'}</p></div>
              {upd && typeof upd === 'object' ? (
                <button className="btn" onClick={() => openExternal(upd.url)}>Download {upd.version}</button>
              ) : (
                <button className="ghost" onClick={async () => { setUpd('checking'); setUpd((await checkForUpdate()) ?? 'none') }}>Check for updates</button>
              )}
            </div>
            <button className="link" onClick={() => openExternal(RELEASES_URL)}>All releases on GitHub</button>
          </div>
          <div className="card">
            <h2>Your data</h2>
            <p className="small muted" style={{ margin: '6px 0 12px' }}>Everything stays on this device. No account, no tracking, no leaderboards.</p>
            <div className="row wrap">
              <button className="ghost" onClick={doExport}><Download size={16} />Back up (export)</button>
              <button className="ghost" onClick={() => file.current?.click()}><Upload size={16} />Restore backup</button>
              <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => { setPending(e.target.files?.[0] ?? null); e.target.value = '' }} />
            </div>
            {pending && (
              <div className="card flat peach" style={{ marginTop: 12, border: 0 }}>
                <p><strong>Replace everything in Bloom with “{pending.name}”?</strong> Your current cards and history will be overwritten.</p>
                <div className="row" style={{ marginTop: 8 }}><button className="ghost danger" onClick={() => doImport(pending)}>Yes, restore</button><button className="ghost" onClick={() => setPending(null)}>Cancel</button></div>
              </div>
            )}
            <div className="settings-item" style={{ marginTop: 10 }}>
              <div><strong>Sample decks</strong><p className="small muted">The starter subjects that came with Bloom.</p></div>
              {confirmSample ? (
                <span className="row"><button className="ghost danger" onClick={async () => { await removeSampleData(); setConfirmSample(false); notify('Sample decks removed') }}>Remove them</button><button className="ghost" onClick={() => setConfirmSample(false)}>Cancel</button></span>
              ) : <button className="ghost" onClick={() => setConfirmSample(true)}><Trash2 size={16} />Remove</button>}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
