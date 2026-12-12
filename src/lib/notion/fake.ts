/**
 * An in-memory Notion workspace that answers like the real API.
 * Used by the tests, and by the demo in the browser version (where Notion itself can't be reached).
 */
import type { NotionApi } from './client'
import { NotionError } from './client'
import { h2, li, p, t, table, toggle } from './fixtures'
import type { BlockNode, NotionDatabase, NotionPage } from './types'

export class FakeNotion implements NotionApi {
  pages = new Map<string, NotionPage>()
  databases = new Map<string, { db: NotionDatabase; rows: NotionPage[] }>()
  content = new Map<string, BlockNode[]>()
  writes: { id: string; properties: Record<string, unknown> }[] = []
  clock = Date.parse('2026-12-12T10:00:00Z')

  tick() { this.clock += 60_000; return new Date(this.clock).toISOString() }

  addDatabase(id: string, title: string, properties: NotionDatabase['properties']) {
    this.databases.set(id, { db: { object: 'database', id, title: [t(title)], properties, last_edited_time: this.tick() }, rows: [] })
  }

  addRow(dbId: string, id: string, props: Record<string, string>) {
    const { db, rows } = this.databases.get(dbId)!
    const properties: NotionPage['properties'] = {}
    for (const [name, def] of Object.entries(db.properties)) {
      const v = props[name] ?? ''
      if (def.type === 'title') properties[name] = { type: 'title', title: v ? [t(v)] : [] }
      else if (def.type === 'rich_text') properties[name] = { type: 'rich_text', rich_text: v ? [t(v)] : [] }
      else if (def.type === 'select') properties[name] = { type: 'select', select: v ? { name: v } : null }
      else if (def.type === 'status') properties[name] = { type: 'status', status: v ? { name: v } : null }
      else if (def.type === 'multi_select') properties[name] = { type: 'multi_select', multi_select: v ? v.split(',').map((n) => ({ name: n.trim() })) : [] }
    }
    const row: NotionPage = { object: 'page', id, last_edited_time: this.tick(), parent: { type: 'database_id', database_id: dbId }, properties }
    const i = rows.findIndex((r) => r.id === id)
    if (i >= 0) rows[i] = row
    else rows.push(row)
    return row
  }

  removeRow(dbId: string, id: string) {
    const d = this.databases.get(dbId)!
    d.rows = d.rows.filter((r) => r.id !== id)
  }

  addPage(id: string, title: string, blocks: BlockNode[]) {
    this.pages.set(id, { object: 'page', id, last_edited_time: this.tick(), properties: { title: { type: 'title', title: [t(title)] } } })
    this.content.set(id, blocks)
  }

  async me() { return { name: 'Demo workspace' } }

  async search(query = '') {
    const all = [...[...this.databases.values()].map((d) => d.db), ...this.pages.values()]
    const q = query.toLowerCase()
    return all.filter((x) => !q || JSON.stringify(x).toLowerCase().includes(q))
  }

  async database(id: string) {
    const d = this.databases.get(id)
    if (!d) throw new NotionError(404, 'object_not_found', 'Not shared')
    return d.db
  }

  async queryDatabase(id: string, since?: string) {
    const d = this.databases.get(id)
    if (!d) throw new NotionError(404, 'object_not_found', 'Not shared')
    return d.rows.filter((r) => !since || r.last_edited_time >= since)
  }

  async page(id: string) {
    const pg = this.pages.get(id) ?? [...this.databases.values()].flatMap((d) => d.rows).find((r) => r.id === id)
    if (!pg) throw new NotionError(404, 'object_not_found', 'Not shared')
    return pg
  }

  async blocks(id: string) {
    const c = this.content.get(id)
    if (!c) throw new NotionError(404, 'object_not_found', 'Not shared')
    return c
  }

  async updatePage(id: string, properties: Record<string, unknown>) {
    this.writes.push({ id, properties })
    for (const d of this.databases.values()) {
      const row = d.rows.find((r) => r.id === id)
      if (!row) continue
      for (const [name, v] of Object.entries(properties)) {
        const val = v as { select?: { name: string }; status?: { name: string } }
        row.properties[name] = val.status ? { type: 'status', status: val.status } : { type: 'select', select: val.select ?? null }
      }
      row.last_edited_time = this.tick()
    }
  }
}

/** A workspace shaped like the user's Life OS: a Vocabulary database and some study notes. */
export function demoWorkspace(): FakeNotion {
  const f = new FakeNotion()
  f.addDatabase('demo-vocab', 'Vocabulary', {
    Word: { id: 'w', type: 'title' },
    Meaning: { id: 'm', type: 'rich_text' },
    Example: { id: 'e', type: 'rich_text' },
    Status: { id: 's', type: 'select', select: { options: [{ name: 'New' }, { name: 'Learning' }, { name: 'Known' }] } },
  })
  f.addRow('demo-vocab', 'demo-row-1', { Word: 'grasp', Meaning: 'to understand something completely', Status: 'New' })
  f.addRow('demo-vocab', 'demo-row-2', { Word: 'meticulous', Meaning: 'very careful about every detail', Example: 'She keeps meticulous notes.', Status: 'New' })
  f.addRow('demo-vocab', 'demo-row-3', { Word: 'vivid', Meaning: '', Status: 'New' })
  f.addPage('demo-ccna', 'CCNA notes – week 12', [
    h2('Routing'),
    toggle('What does OSPF use to pick the best path?', [p('Cost, based on interface bandwidth (reference 100 Mbps by default).')]),
    li('Administrative distance – how trustworthy a route source is'),
    li('Floating static route: a backup static route with a higher AD'),
    h2('Why use VLANs?'),
    p('To split one switch into separate broadcast domains.'),
    table([['Term', 'Meaning'], ['Trunk', 'A link that carries many VLANs'], ['Native VLAN', 'The VLAN sent untagged on a trunk']]),
  ])
  return f
}
