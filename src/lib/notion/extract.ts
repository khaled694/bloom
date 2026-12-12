/**
 * Bloom's own extraction engine: turns Notion content into flashcard candidates with plain rules.
 * No AI involved, so it works offline, costs nothing and always gives the same answer.
 *
 * Rules for pages (in order of trust):
 *   toggle      ▸ Toggle title → hidden content            (the classic Notion flashcard)
 *   table       | term | meaning | example |                (header row names the columns)
 *   qa          Q: … / A: …   and   heading ending in "?" + the text under it
 *   pair        "term – meaning", "term: meaning", "term = meaning" in list items
 *   nested      • term  →  indented items under it are the meaning
 *   bold        **Term** explanation…                       (bold words at the start of a line)
 *   cloze       a sentence with highlighted / coloured words → fill in the blank
 * Databases use a column mapping instead (see mapRow).
 */
import type { DatabaseMapping } from '../../db/types'
import { blocksToText, plain, propText } from './text'
import type { BlockNode, NotionDatabase, NotionPage, RichText } from './types'

export type Rule = 'row' | 'toggle' | 'table' | 'qa' | 'pair' | 'nested' | 'bold' | 'cloze'

export interface Candidate {
  key: string // Notion id that stays the same when the text changes
  front: string
  back: string
  example?: string
  tags?: string[]
  rule: Rule
  pageId: string
  edited: string
  status?: string
}

export const RULE_LABEL: Record<Rule, string> = {
  row: 'Database row',
  toggle: 'Toggle',
  table: 'Table row',
  qa: 'Question and answer',
  pair: 'Term and meaning',
  nested: 'Nested list',
  bold: 'Bold term',
  cloze: 'Highlighted words',
}

const LISTY = new Set(['bulleted_list_item', 'numbered_list_item', 'to_do', 'paragraph', 'callout', 'quote'])
const MAX_FRONT = 90
const words = (s: string) => s.split(/\s+/).filter(Boolean).length
const clean = (s: string) => s.replace(/\s+/g, ' ').replace(/^[\s:–—=-]+|[\s:–—=-]+$/g, '').trim()
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** "term – meaning", "term: meaning", "term = meaning", "term -> meaning". Returns null if it doesn't look like a pair. */
export function splitPair(text: string, strict: boolean): [string, string] | null {
  // Dashes/equals/arrows are strong signals; a colon is weaker ("Note: …"), so it needs a short left side.
  const strong = text.match(/^(.{1,80}?)\s+(?:[–—=]|-{1,2}|->|→|⇒)\s+(.+)$/s)
  const colon = text.match(/^([^:]{1,60}):\s+(.+)$/s)
  const m = strong ?? colon
  if (!m) return null
  const front = clean(m[1])
  const back = clean(m[2])
  if (!front || !back) return null
  const maxWords = strong ? 8 : 5
  if (words(front) > maxWords) return null
  if (strict && !strong && /^(note|tip|example|e\.g|todo|warning|source|date|link|update)s?$/i.test(front)) return null
  if (/^https?:\/\//i.test(back) && words(back) === 1) return null
  return [front, back]
}

/** Bold text at the start of a block: "**Subnet mask** decides which part is the network." */
function boldLead(rich: RichText[]): [string, string] | null {
  if (!rich.length || !rich[0].annotations?.bold) return null
  let i = 0
  let lead = ''
  while (i < rich.length && rich[i].annotations?.bold) lead += rich[i++].plain_text
  const rest = clean(rich.slice(i).map((r) => r.plain_text).join(''))
  const front = clean(lead)
  if (!front || !rest || words(front) > 8 || rest.length < 3) return null
  return [front, rest]
}

const isMarked = (r: RichText) => {
  const c = r.annotations?.color
  return (c && c !== 'default') || r.annotations?.underline === true
}

/** A sentence with highlighted words becomes "The ____ decides…" → "subnet mask". */
function cloze(rich: RichText[]): [string, string] | null {
  const marked = rich.filter((r) => isMarked(r) && r.plain_text.trim())
  if (!marked.length) return null
  const full = plain(rich)
  const answer = marked.map((r) => r.plain_text.trim()).join(' … ')
  if (words(full) < 4 || answer.length >= full.length * 0.7) return null
  const front = rich.map((r) => (isMarked(r) && r.plain_text.trim() ? r.plain_text.replace(/\S+(\s+\S+)*/, '____') : r.plain_text)).join('').replace(/\s+/g, ' ').trim()
  return [front, answer]
}

function columnRoles(header: string[]): { front: number; back: number; example: number } {
  const find = (re: RegExp) => header.findIndex((h) => re.test(h))
  const front = Math.max(0, find(/^(word|term|front|question|phrase|vocab|english|concept|name)/i))
  let back = find(/(meaning|definition|translation|answer|back|explanation|description)/i)
  if (back < 0 || back === front) back = front === 0 ? 1 : 0
  const example = find(/(example|sentence|usage|context)/i)
  return { front, back, example: example === front || example === back ? -1 : example }
}

interface Ctx {
  pageId: string
  out: Candidate[]
  seen: Set<string>
}

function push(ctx: Ctx, node: BlockNode, rule: Rule, front: string, back: string, example?: string, key = node.id) {
  front = front.trim()
  back = back.trim()
  if (!front || !back || front.length > (rule === 'cloze' || rule === 'qa' || rule === 'toggle' ? 400 : MAX_FRONT)) return
  const id = norm(front)
  if (!id || ctx.seen.has(id)) return
  ctx.seen.add(id)
  ctx.out.push({ key, front, back, example: example?.trim() || undefined, rule, pageId: ctx.pageId, edited: node.edited })
}

function walk(nodes: BlockNode[], ctx: Ctx) {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]
    const next = nodes[i + 1]

    // ▸ Toggles (including toggle headings): title is the question, content is the answer.
    if (n.type === 'toggle' || (n.type.startsWith('heading_') && n.toggleable)) {
      if (n.text && n.children.length) {
        push(ctx, n, 'toggle', n.text, blocksToText(n.children))
        continue // what's inside belongs to this card
      }
    }

    // Tables: one card per row.
    if (n.type === 'table') {
      const rows = n.children.filter((r) => r.cells && r.cells.length >= 2)
      if (!rows.length) continue
      const header = n.header ? rows[0].cells!.map(plain) : []
      const roles = columnRoles(header)
      for (const row of n.header ? rows.slice(1) : rows) {
        const cells = row.cells!.map(plain)
        const example = roles.example >= 0 ? cells[roles.example] : undefined
        push(ctx, row, 'table', cells[roles.front] ?? '', cells[roles.back] ?? '', example)
      }
      continue
    }

    // Headings that ask a question, answered by the text below until the next heading.
    if (n.type.startsWith('heading_') && /\?\s*$/.test(n.text)) {
      const body: BlockNode[] = []
      // The answer is the plain text right under it; a table, toggle or divider starts something else.
      for (let j = i + 1; j < nodes.length && LISTY.has(nodes[j].type) && body.length < 8; j++) body.push(nodes[j])
      if (body.length) {
        push(ctx, n, 'qa', n.text, blocksToText(body))
        i += body.length
        continue
      }
    }

    if (!LISTY.has(n.type) || !n.text) {
      if (n.children.length && n.type !== 'child_page' && n.type !== 'child_database') walk(n.children, ctx)
      continue
    }

    // Q: … A: … on one line, or across two blocks.
    const q = n.text.match(/^(?:q|question)\s*[:.)]\s*(.+?)(?:\s+(?:a|answer)\s*[:.)]\s*(.+))?$/is)
    if (q) {
      if (q[2]) { push(ctx, n, 'qa', q[1], q[2]); continue }
      const a = next?.text.match(/^(?:a|answer)\s*[:.)]\s*(.+)$/is)
      if (a) { push(ctx, n, 'qa', q[1], a[1]); i++; continue }
    }

    const listItem = n.type !== 'paragraph' && n.type !== 'quote'
    const pair = splitPair(n.text, !listItem)
    const bold = boldLead(n.rich)
    if (bold && (!pair || bold[0].length <= pair[0].length + 2)) {
      push(ctx, n, 'bold', bold[0], bold[1], n.children.length ? blocksToText(n.children) : undefined)
    } else if (pair && (listItem || /[–—=→]|\s-\s/.test(n.text))) {
      // In plain paragraphs, only dash/equals pairs count: "Note: …" is too common to trust.
      push(ctx, n, 'pair', pair[0], pair[1], n.children.length ? blocksToText(n.children) : undefined)
    } else if (listItem && n.children.length && words(n.text) <= 6) {
      // • ubiquitous
      //     ◦ found everywhere   → nested meaning
      push(ctx, n, 'nested', n.text, blocksToText(n.children))
      continue
    } else {
      const c = cloze(n.rich)
      if (c) push(ctx, n, 'cloze', c[0], c[1])
    }
    if (n.children.length) walk(n.children, ctx)
  }
}

/** Finds every card-shaped thing in a page's blocks. */
export function extractFromBlocks(nodes: BlockNode[], pageId: string): Candidate[] {
  const ctx: Ctx = { pageId, out: [], seen: new Set() }
  walk(nodes, ctx)
  return ctx.out
}

/* ---------- databases ---------- */

const NAME = {
  back: /(meaning|definition|translation|answer|back|explanation|description|notes?)/i,
  example: /(example|sentence|usage|context)/i,
  tags: /(tags?|topic|category|labels?)/i,
  status: /(status|stage|progress|state)/i,
  fresh: /^(new|to learn|not started|todo|to do|unknown)/i,
  learning: /(learning|in progress|review|practi[cs]ing|started)/i,
  known: /(known|learned|learnt|mastered|done|complete)/i,
}

/** Guesses which columns hold what, from their names and types. The user can change it. */
export function guessMapping(db: NotionDatabase): DatabaseMapping {
  const props = Object.entries(db.properties).map(([name, p]) => ({ name, ...p }))
  const textish = props.filter((p) => ['rich_text', 'formula', 'url', 'select'].includes(p.type))
  const title = props.find((p) => p.type === 'title')?.name ?? ''
  const back = textish.find((p) => NAME.back.test(p.name) && !NAME.example.test(p.name))?.name ?? textish.find((p) => p.type === 'rich_text' && !NAME.example.test(p.name))?.name ?? ''
  const example = textish.find((p) => NAME.example.test(p.name) && p.name !== back)?.name
  const tags = props.find((p) => p.type === 'multi_select' && NAME.tags.test(p.name))?.name ?? props.find((p) => p.type === 'multi_select')?.name
  const statusProp = props.find((p) => (p.type === 'select' || p.type === 'status') && NAME.status.test(p.name))
  const mapping: DatabaseMapping = { front: title, back, example, tags }
  if (statusProp) {
    const options = (statusProp.select ?? statusProp.status)?.options.map((o) => o.name) ?? []
    const pick = (re: RegExp, fallback: number) => options.find((o) => re.test(o)) ?? options[fallback] ?? ''
    mapping.status = statusProp.name
    mapping.statusType = statusProp.type as 'select' | 'status'
    mapping.statusValues = { fresh: pick(NAME.fresh, 0), learning: pick(NAME.learning, 1), known: pick(NAME.known, options.length - 1) }
  }
  return mapping
}

/** One database row → one card candidate, using the mapping. */
export function mapRow(page: NotionPage, m: DatabaseMapping): Candidate | null {
  const get = (name?: string) => (name ? propText(page.properties[name]) : '')
  const front = get(m.front)
  if (!front) return null
  const tags = m.tags ? get(m.tags).split(',').map((t) => t.trim().toLowerCase()).filter(Boolean) : []
  return {
    key: page.id,
    front,
    back: get(m.back),
    example: get(m.example) || undefined,
    tags,
    rule: 'row',
    pageId: page.id,
    edited: page.last_edited_time,
    status: get(m.status) || undefined,
  }
}
