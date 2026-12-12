import type { BlockNode, NotionBlock, NotionDatabase, NotionPage, NotionProperty, RichText } from './types'

export const plain = (rt?: RichText[] | null) => (rt ?? []).map((t) => t.plain_text).join('').replace(/ /g, ' ').trim()

/** Readable text of any database property (title, text, select, status, tags, number…). */
export function propText(p?: NotionProperty): string {
  if (!p) return ''
  switch (p.type) {
    case 'title': return plain(p.title)
    case 'rich_text': return plain(p.rich_text)
    case 'select': return p.select?.name ?? ''
    case 'status': return p.status?.name ?? ''
    case 'multi_select': return (p.multi_select ?? []).map((m) => m.name).join(', ')
    case 'number': return p.number == null ? '' : String(p.number)
    case 'url': return p.url ?? ''
    case 'email': return p.email ?? ''
    case 'checkbox': return p.checkbox ? 'Yes' : ''
    case 'date': return p.date?.start ?? ''
    case 'formula': return p.formula?.string ?? (p.formula?.number != null ? String(p.formula.number) : '')
    default: return ''
  }
}

export function pageTitle(page: NotionPage): string {
  const t = Object.values(page.properties ?? {}).find((p) => p.type === 'title')
  return propText(t) || 'Untitled'
}

export const databaseTitle = (db: NotionDatabase) => plain(db.title) || 'Untitled database'

/** Turns one raw API block into a BlockNode (without children). */
export function toNode(b: NotionBlock): BlockNode {
  const body = (b[b.type] ?? {}) as { rich_text?: RichText[]; cells?: RichText[][]; has_column_header?: boolean; title?: string; is_toggleable?: boolean; caption?: RichText[] }
  const rich = body.rich_text ?? []
  return {
    id: b.id,
    type: b.type,
    rich,
    text: plain(rich),
    edited: b.last_edited_time ?? '',
    children: [],
    cells: body.cells,
    header: body.has_column_header,
    title: body.title,
    toggleable: body.is_toggleable,
  }
}

/** All the text inside a list of blocks, one line per block, nested items indented. */
export function blocksToText(nodes: BlockNode[], depth = 0): string {
  const lines: string[] = []
  for (const n of nodes) {
    if (n.type === 'table') {
      for (const row of n.children) lines.push((row.cells ?? []).map(plain).join(' | '))
      continue
    }
    const bullet = n.type === 'bulleted_list_item' ? '• ' : n.type === 'numbered_list_item' ? '– ' : n.type === 'to_do' ? '☐ ' : ''
    if (n.text) lines.push('  '.repeat(depth) + bullet + n.text)
    if (n.children.length && n.type !== 'child_page') lines.push(blocksToText(n.children, depth + 1))
  }
  return lines.filter(Boolean).join('\n')
}
