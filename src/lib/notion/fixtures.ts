/** Small builders for API-shaped Notion blocks, used by the tests and the dev demo. */
import { toNode } from './text'
import type { BlockNode, NotionBlock, RichText } from './types'

let n = 0
const id = () => `blk-${++n}`
export const EDITED = '2026-12-12T10:00:00.000Z'

export const t = (text: string, a: RichText['annotations'] = {}): RichText => ({ type: 'text', plain_text: text, annotations: { color: 'default', ...a } })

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
