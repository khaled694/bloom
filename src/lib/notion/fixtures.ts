/** Small builders for API-shaped Notion blocks, used by the tests and the dev demo. */
import { toNode } from './text'
import type { BlockNode, NotionBlock, RichText } from './types'

let n = 0
const id = () => `blk-${++n}`
export const EDITED = '2026-12-12T10:00:00.000Z'

export const t = (text: string, a: RichText['annotations'] = {}, href?: string): RichText => ({ type: 'text', plain_text: text, href: href ?? null, annotations: { color: 'default', ...a } })
export const link = (text: string) => t(text, {}, 'https://example.org/' + encodeURIComponent(text))

export function block(type: string, rich: RichText[] | string, children: BlockNode[] = [], extra: Record<string, unknown> = {}): BlockNode {
  const rt = typeof rich === 'string' ? [t(rich)] : rich
  const raw: NotionBlock = { object: 'block', id: id(), type, has_children: children.length > 0, last_edited_time: EDITED, [type]: { rich_text: rt, ...extra } }
  return { ...toNode(raw), children }
}

export function table(rows: string[][], header = true): BlockNode {
  const raw: NotionBlock = { object: 'block', id: id(), type: 'table', has_children: true, last_edited_time: EDITED, table: { has_column_header: header, table_width: rows[0].length } }
  const children = rows.map((cells) => toNode({ object: 'block', id: id(), type: 'table_row', last_edited_time: EDITED, table_row: { cells: cells.map((c) => [t(c)]) } }))
  return { ...toNode(raw), children }
}

export const li = (text: string | RichText[], children: BlockNode[] = []) => block('bulleted_list_item', text, children)
export const p = (text: string | RichText[], children: BlockNode[] = []) => block('paragraph', text, children)
export const toggle = (text: string, children: BlockNode[]) => block('toggle', text, children)
export const h2 = (text: string) => block('heading_2', text)
export const h3 = (text: string) => block('heading_3', text)
export const todo = (text: string) => block('to_do', text)
export const num = (text: string | RichText[], children: BlockNode[] = []) => block('numbered_list_item', text, children)
export const callout = (rich: RichText[]) => block('callout', rich)
export const toggleHeading = (text: string, children: BlockNode[]) => block('heading_3', text, children, { is_toggleable: true })
