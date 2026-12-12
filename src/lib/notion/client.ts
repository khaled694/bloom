import { httpFetch } from '../net'
import { toNode } from './text'
import type { BlockNode, NotionBlock, NotionDatabase, NotionPage } from './types'

/** What the sync engine needs from Notion. A fake can stand in for tests and the demo. */
export interface NotionApi {
  me(): Promise<{ name: string }>
  search(query?: string): Promise<(NotionPage | NotionDatabase)[]>
  database(id: string): Promise<NotionDatabase>
  queryDatabase(id: string, editedSince?: string): Promise<NotionPage[]>
  page(id: string): Promise<NotionPage>
  /** All blocks of a page, with nested children loaded. Sub-pages are returned as child_page nodes (not opened). */
  blocks(id: string): Promise<BlockNode[]>
  updatePage(id: string, properties: Record<string, unknown>): Promise<void>
}

export class NotionError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const API = 'https://api.notion.com/v1'
const VERSION = '2022-06-28'
const GAP_MS = 340 // Notion allows about 3 requests per second
const MAX_DEPTH = 6 // how deep nested blocks are followed
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export function explainError(e: unknown): string {
  if (e instanceof NotionError) {
    if (e.status === 401) return 'Notion did not accept the key. Check that you copied the whole "Internal Integration Secret".'
    if (e.status === 404 || e.code === 'object_not_found') return 'Bloom isn’t allowed to read this page. In Notion, open the page → ••• → Connections → Bloom (or add it on the Bloom connection’s Access tab).'
    if (e.status === 403) return 'The integration isn’t allowed to do that. In Notion’s integration settings, give it “Read content” and “Update content”.'
    if (e.status === 429) return 'Notion asked Bloom to slow down. Try again in a minute.'
    return `Notion error: ${e.message}`
  }
  if (e instanceof TypeError) return 'Couldn’t reach Notion. Check your internet connection.'
  return String((e as Error)?.message ?? e)
}

export class NotionClient implements NotionApi {
  private last = 0
  private token: string
  constructor(token: string) { this.token = token }

  private async call<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      const wait = this.last + GAP_MS - Date.now()
      if (wait > 0) await sleep(wait)
      this.last = Date.now()
      const res = await httpFetch(API + path, {
        method: init.method ?? 'GET',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Notion-Version': VERSION,
          'Content-Type': 'application/json',
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
      })
      if (res.status === 429 && attempt < 4) {
        await sleep((Number(res.headers.get('Retry-After')) || 2 ** attempt) * 1000)
        continue
      }
      if (res.status >= 500 && attempt < 2) { await sleep(1500); continue }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new NotionError(res.status, data.code ?? '', data.message ?? res.statusText)
      return data as T
    }
  }

  private async all<T>(path: string, body?: Record<string, unknown>): Promise<T[]> {
    const out: T[] = []
    let cursor: string | undefined
    do {
      const page = body
        ? await this.call<{ results: T[]; next_cursor: string | null; has_more: boolean }>(path, { method: 'POST', body: { ...body, page_size: 100, start_cursor: cursor } })
        : await this.call<{ results: T[]; next_cursor: string | null; has_more: boolean }>(`${path}${path.includes('?') ? '&' : '?'}page_size=100${cursor ? `&start_cursor=${cursor}` : ''}`)
      out.push(...page.results)
      cursor = page.has_more ? page.next_cursor ?? undefined : undefined
    } while (cursor)
    return out
  }

  async me() {
    const bot = await this.call<{ name?: string; bot?: { workspace_name?: string } }>('/users/me')
    return { name: bot.bot?.workspace_name || bot.name || 'Notion' }
  }

  /** Everything the integration was given access to (only what you shared with it). */
  search(query = '') {
    return this.all<NotionPage | NotionDatabase>('/search', { query, sort: { direction: 'descending', timestamp: 'last_edited_time' } })
  }

  database(id: string) { return this.call<NotionDatabase>(`/databases/${id}`) }

  queryDatabase(id: string, editedSince?: string) {
    return this.all<NotionPage>(`/databases/${id}/query`, editedSince
      ? { filter: { timestamp: 'last_edited_time', last_edited_time: { on_or_after: editedSince } } }
      : {})
  }

  page(id: string) { return this.call<NotionPage>(`/pages/${id}`) }

  async blocks(id: string, depth = 0): Promise<BlockNode[]> {
    const raw = await this.all<NotionBlock>(`/blocks/${id}/children`)
    const nodes: BlockNode[] = []
    for (const b of raw) {
      if (b.archived || b.in_trash) continue
      const node = toNode(b)
      // Sub-pages and databases are separate sources; synced blocks and the rest are followed.
      if (b.has_children && depth < MAX_DEPTH && b.type !== 'child_page' && b.type !== 'child_database') {
        node.children = await this.blocks(b.id, depth + 1)
      }
      nodes.push(node)
    }
    return nodes
  }

  async updatePage(id: string, properties: Record<string, unknown>) {
    await this.call(`/pages/${id}`, { method: 'PATCH', body: { properties } })
  }
}
