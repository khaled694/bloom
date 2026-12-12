/**
 * Keeps track of the Notion connection and runs syncs, so screens only have to ask "sync now".
 * The key itself is only ever read from Windows Credential Manager, never stored in Bloom's data.
 */
import { create } from 'zustand'
import { db } from '../../db/db'
import { isDesktop } from '../desktop'
import { lookupEnglish } from '../dictionary'
import { secrets } from '../net'
import { NotionClient, explainError, type NotionApi } from './client'
import { demoWorkspace } from './fake'
import { summarize, syncAll, syncSource, type SyncReport } from './sync'

type Status = 'checking' | 'unavailable' | 'disconnected' | 'connected'

interface NotionState {
  status: Status
  demo: boolean
  workspace: string
  syncing: string | null // title of the source being synced
  lastReport: SyncReport | null
  error: string | null
  init: () => Promise<void>
  connect: (token: string) => Promise<boolean>
  startDemo: () => Promise<void>
  disconnect: () => Promise<void>
  sync: (opts?: { sourceId?: string; full?: boolean; quiet?: boolean }) => Promise<SyncReport | null>
}

let api: NotionApi | null = null
const DEMO_KEY = 'bloom-notion-demo'

export const notionApi = () => api

export const useNotion = create<NotionState>((set, get) => ({
  status: 'checking',
  demo: false,
  workspace: '',
  syncing: null,
  lastReport: null,
  error: null,

  async init() {
    if (api) return
    let demo = false
    try { demo = localStorage.getItem(DEMO_KEY) === '1' } catch { /* storage unavailable */ }
    if (demo) { api = demoWorkspace(); set({ status: 'connected', demo: true, workspace: 'Demo workspace' }); return }
    if (!isDesktop()) { set({ status: 'unavailable' }); return }
    try {
      const token = await secrets.get('notion')
      if (!token) { set({ status: 'disconnected' }); return }
      api = new NotionClient(token)
      set({ status: 'connected' })
      // Name is nice to have; being offline shouldn't look like being disconnected.
      api.me().then((m) => set({ workspace: m.name })).catch(() => {})
    } catch (e) {
      set({ status: 'disconnected', error: explainError(e) })
    }
  },

  async connect(token) {
    const clean = token.trim()
    if (!/^(secret_|ntn_)\w{20,}$/.test(clean)) {
      set({ error: 'That doesn’t look like a Notion key. It starts with “ntn_” (or “secret_” for older ones).' })
      return false
    }
    const client = new NotionClient(clean)
    try {
      const me = await client.me()
      await secrets.set('notion', clean)
      api = client
      set({ status: 'connected', demo: false, workspace: me.name, error: null })
      return true
    } catch (e) {
      set({ error: explainError(e) })
      return false
    }
  },

  async startDemo() {
    try { localStorage.setItem(DEMO_KEY, '1') } catch { /* ignore */ }
    api = demoWorkspace()
    set({ status: 'connected', demo: true, workspace: 'Demo workspace', error: null })
  },

  async disconnect() {
    try { localStorage.removeItem(DEMO_KEY) } catch { /* ignore */ }
    if (!get().demo) await secrets.remove('notion').catch(() => {})
    api = null
    set({ status: isDesktop() ? 'disconnected' : 'unavailable', demo: false, workspace: '', lastReport: null })
  },

  async sync({ sourceId, full, quiet } = {}) {
    if (!api || get().syncing) return null
    // A sync you start yourself re-checks everything (so deleted or discarded words can come back);
    // the automatic one only reads what changed, to stay quick.
    const opts = { full: full ?? !quiet, lookup: (w: string) => lookupEnglish(w) }
    set({ syncing: 'Notion', error: null })
    try {
      let report: SyncReport
      if (sourceId) {
        const source = await db.sources.get(sourceId)
        if (!source) return null
        set({ syncing: source.title })
        report = await syncSource(api, source, opts)
      } else {
        report = await syncAll(api, opts, (title) => set({ syncing: title }))
      }
      set({ lastReport: report, error: report.errors[0] ?? null })
      if (!quiet || report.inbox || report.added) {
        const { notify } = await import('../../store/ui')
        notify(summarize(report))
      }
      return report
    } catch (e) {
      set({ error: explainError(e) })
      return null
    } finally {
      set({ syncing: null })
    }
  },
}))

/** Sync shortly after Bloom opens, then every 30 minutes while it stays open. */
export function startAutoSync(enabled: () => boolean): () => void {
  const run = async () => {
    await useNotion.getState().init()
    if (enabled() && useNotion.getState().status === 'connected' && (await db.sources.count())) {
      await useNotion.getState().sync({ quiet: true })
    }
  }
  const first = setTimeout(run, 4000)
  const every = setInterval(run, 30 * 60_000)
  return () => { clearTimeout(first); clearInterval(every) }
}
