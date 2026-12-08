export interface ImportedCard {
  front: string
  back: string
  example?: string
  choices?: string[]
  tags: string[]
}

export interface ImportResult {
  cards: ImportedCard[]
  kind: 'flashcards' | 'question bank' | 'mixed'
  skipped: number
}

/** Parses CSV/TSV/semicolon text with quoted fields ("a, b", "say ""hi"""). Picks the delimiter from the first line. */
export function parseDelimited(text: string): string[][] {
  const first = text.split(/\r?\n/).find((l) => l.trim()) ?? ''
  const counts = { '\t': first.split('\t').length, ';': first.split(';').length, ',': first.split(',').length }
  const delim = counts['\t'] > 1 ? '\t' : counts[';'] > counts[','] ? ';' : ','
  const rows: string[][] = []
  let row: string[] = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') q = false
      else cell += ch
    } else if (ch === '"' && cell === '') q = true
    else if (ch === delim) { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell); cell = ''
      if (row.some((c) => c.trim())) rows.push(row)
      row = []
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim())) rows.push(row)
  return rows.map((r) => r.map((c) => c.trim()))
}

const FRONT = /^(front|question|q|term|word|prompt|phrase)$/i
const BACK = /^(back|answer|a|correct|correct answer|definition|meaning|translation)$/i
const WRONG = /^(wrong|wrong\s*\d*|incorrect\s*\d*|distractor\s*\d*|option\s*[b-z]|choice\s*\d*)$/i
const EXTRA = /^(explanation|example|note|notes|why)$/i
const TAGS = /^(tags?|topic|category|chapter|section)$/i

function fromRecord(r: Record<string, unknown>): ImportedCard | null {
  const get = (re: RegExp) => Object.entries(r).find(([k]) => re.test(k.trim()))?.[1]
  const str = (v: unknown) => (v === undefined || v === null ? '' : String(v).trim())
  let front = str(get(FRONT))
  let back = str(get(BACK))
  const extra = str(get(EXTRA))
  const tagsRaw = get(TAGS)
  let choices = Object.entries(r).filter(([k]) => WRONG.test(k.trim())).map(([, v]) => str(v)).filter(Boolean)
  // JSON style: { question, options: [...], answer: 1 | "text" }
  const opts = (r.options ?? r.choices) as unknown
  if (Array.isArray(opts)) {
    const list = opts.map(str).filter(Boolean)
    const ans = r.answer ?? r.correct
    const idx = typeof ans === 'number' ? ans : /^[A-Za-z]$/.test(str(ans)) ? str(ans).toUpperCase().charCodeAt(0) - 65 : list.indexOf(str(ans))
    if (idx >= 0 && idx < list.length) { back = list[idx]; choices = list.filter((_, i) => i !== idx) }
  }
  if (!front) front = str(r.text ?? r.title)
  if (!front || !back) return null
  const tags = (Array.isArray(tagsRaw) ? tagsRaw.map(str) : str(tagsRaw).split(/[,;|]/)).map((t) => t.trim()).filter(Boolean)
  return {
    front,
    back: choices.length && extra ? `${back}\n${extra}` : back,
    example: !choices.length && extra ? extra : undefined,
    choices: choices.length ? choices.slice(0, 5) : undefined,
    tags,
  }
}

/** Turns pasted or uploaded text (CSV, TSV, JSON) into cards. Understands headers, or guesses from the column count. */
export function parseImport(text: string): ImportResult {
  const t = text.trim()
  let cards: (ImportedCard | null)[] = []
  if (t.startsWith('[') || t.startsWith('{')) {
    const data = JSON.parse(t)
    const list: Record<string, unknown>[] = Array.isArray(data) ? data : data.questions ?? data.cards ?? []
    cards = list.map(fromRecord)
  } else {
    const rows = parseDelimited(t)
    if (!rows.length) return { cards: [], kind: 'flashcards', skipped: 0 }
    const header = rows[0]
    const hasHeader = header.some((h) => FRONT.test(h)) && header.some((h) => BACK.test(h) || WRONG.test(h))
    if (hasHeader) {
      cards = rows.slice(1).map((r) => fromRecord(Object.fromEntries(header.map((h, i) => [h, r[i] ?? '']))))
    } else {
      cards = rows.map((r) => {
        if (r.length >= 5) return fromRecord({ question: r[0], answer: r[1], wrong1: r[2], wrong2: r[3], wrong3: r[4], explanation: r[5] ?? '', topic: r[6] ?? '' })
        return fromRecord({ front: r[0], back: r[1] ?? '', example: r[2] ?? '', tags: r[3] ?? '' })
      })
    }
  }
  const ok = cards.filter((c): c is ImportedCard => !!c)
  const banks = ok.filter((c) => c.choices?.length).length
  return { cards: ok, kind: banks === 0 ? 'flashcards' : banks === ok.length ? 'question bank' : 'mixed', skipped: cards.length - ok.length }
}
