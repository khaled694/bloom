/**
 * The sync engine: brings what you wrote in Notion into Bloom, and tells Notion how well you know it.
 *
 * Why it is built this way:
 * - Every card remembers the Notion id it came from (origin.key). That id never changes, so editing
 *   a word in Notion updates the same card and keeps your learning progress, instead of making a copy.
 * - Only things edited since the last sync are read for databases ("incremental"), so syncing is fast.
 * - New things wait in the Inbox (you chose that). Database sources can be switched to "add directly".
 * - If something disappears from Notion, its card is paused, never deleted: your progress is yours.
 * - Status is written back only after you have actually studied a word, so Bloom never overwrites
 *   a "Known" you set yourself for words you haven't reviewed in Bloom.
 */
import { db, uid } from '../../db/db'
import { buildCard, normText } from '../../db/ops'
import type { Card, CardOrigin, InboxItem, Source } from '../../db/types'
import { isMature } from '../scheduler'
import type { WordInfo } from '../dictionary'
import { backFromInfo } from '../dictionary'
import { explainError, type NotionApi } from './client'
import { extractFromBlocks, guessMapping, mapRow, type Candidate } from './extract'
import { pageTitle } from './text'

export interface SyncReport {
  added: number // straight into a subject
  inbox: number // waiting for you
  updated: number // cards whose text changed in Notion
  linked: number // cards you already had, now connected to Notion
  paused: number // removed in Notion
  written: number // Status values written back
  pages: number
  errors: string[]
}

export interface SyncOptions {
  /** Look up meanings for words that have none (English subjects). */
  lookup?: (word: string) => Promise<WordInfo>
  /** Read everything again, not just recent edits. Also notices things deleted in Notion. */
  full?: boolean
  maxPages?: number
  maxLookups?: number
  maxWrites?: number
  now?: number
}

const emptyReport = (): SyncReport => ({ added: 0, inbox: 0, updated: 0, linked: 0, paused: 0, written: 0, pages: 0, errors: [] })

export function summarize(r: SyncReport): string {
  const parts = [
    r.inbox && `${r.inbox} new in your inbox`,
    r.added && `${r.added} added`,
    r.updated && `${r.updated} updated`,
    r.linked && `${r.linked} linked`,
    r.paused && `${r.paused} paused (removed in Notion)`,
    r.written && `${r.written} statuses written to Notion`,
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Everything is up to date'
}

/** What a card's progress looks like as a Notion Status value (undefined = not studied yet, leave alone). */
export function statusFor(card: Card, values: { fresh: string; learning: string; known: string }): string | undefined {
  if (card.mem.state === 0 && card.mem.reps === 0) return undefined
  return isMature(card.mem) ? values.known : values.learning
}

/** Collects candidates from a database source. */
async function fromDatabase(api: NotionApi, source: Source, opts: SyncOptions) {
  const mapping = source.mapping ?? guessMapping(await api.database(source.notionId))
  // Notion filters edits by the minute, so look back a little and rely on ids to avoid repeats.
  const since = !opts.full && source.lastSyncedAt ? new Date(Date.parse(source.lastSyncedAt) - 120_000).toISOString() : undefined
  const rows = await api.queryDatabase(source.notionId, since)
  const candidates = rows.filter((r) => !r.archived && !r.in_trash).map((r) => mapRow(r, mapping)).filter((c): c is Candidate => !!c)
  return { candidates, complete: !since, mapping }
}

/** Collects candidates from a page (and its sub-pages if chosen). */
async function fromPages(api: NotionApi, source: Source, opts: SyncOptions, report: SyncReport) {
  const candidates: (Candidate & { context: string })[] = []
  const root = await api.page(source.notionId)
  const queue: { id: string; title: string; depth: number }[] = [{ id: source.notionId, title: pageTitle(root), depth: 0 }]
  const seen = new Set<string>()
  const max = opts.maxPages ?? 40
  // A page that hasn't changed since the last sync doesn't need reading again (sub-pages can't be told apart, so they always are).
  if (!opts.full && !source.includeSubpages && source.lastSyncedAt && root.last_edited_time <= source.lastSyncedAt) {
    return { candidates, complete: false, newest: root.last_edited_time }
  }
  let newest = root.last_edited_time
  while (queue.length && seen.size < max) {
    const { id, title, depth } = queue.shift()!
    if (seen.has(id)) continue
    seen.add(id)
    try {
      const blocks = await api.blocks(id)
      report.pages++
      for (const c of extractFromBlocks(blocks, id)) {
        candidates.push({ ...c, context: title })
        if (c.edited > newest) newest = c.edited
      }
      if (source.includeSubpages && depth < 3) {
        for (const b of blocks) if (b.type === 'child_page') queue.push({ id: b.id, title: b.title || 'Untitled', depth: depth + 1 })
      }
    } catch (e) {
      report.errors.push(`${title}: ${explainError(e)}`)
    }
  }
  return { candidates, complete: seen.size < max && report.errors.length === 0, newest }
}

export async function syncSource(api: NotionApi, source: Source, opts: SyncOptions = {}): Promise<SyncReport> {
  const report = emptyReport()
  const now = opts.now ?? Date.now()
  const [subjectCards, inboxItems] = await Promise.all([
    db.cards.where('subjectId').equals(source.subjectId).toArray(),
    db.inbox.where('sourceId').equals(source.id).toArray(),
  ])
  const byKey = new Map(subjectCards.filter((c) => c.origin?.sourceId === source.id).map((c) => [c.origin!.key, c]))
  const inboxByKey = new Map(inboxItems.map((i) => [i.origin.key, i]))
  const frontsInSubject = new Map(subjectCards.map((c) => [normText(c.front), c]))
  const frontsInInbox = new Set((await db.inbox.where('subjectId').equals(source.subjectId).toArray()).map((i) => normText(i.front)))
  const dismissed = new Set(source.dismissed ?? [])
  const dismissedEdits = { ...(source.dismissedEdits ?? {}) }
  let undismissed = false

  let candidates: (Candidate & { context?: string })[]
  let complete: boolean
  let newest = source.lastSyncedAt ?? ''
  let mapping = source.mapping
  if (source.kind === 'database') {
    const r = await fromDatabase(api, source, opts)
    ;({ candidates, complete, mapping } = r)
  } else {
    const r = await fromPages(api, source, opts, report)
    ;({ candidates, complete } = r)
    // Only the patterns you chose for this page.
    if (source.rules) candidates = candidates.filter((c) => source.rules!.includes(c.rule))
    if (r.newest > newest) newest = r.newest
  }

  let lookups = 0
  const maxLookups = opts.maxLookups ?? 30
  const seenKeys = new Set<string>()

  for (const c of candidates) {
    if (c.edited > newest) newest = c.edited
    seenKeys.add(c.key)
    if (dismissed.has(c.key)) {
      // Discarded, but edited in Notion since then: you changed it, so suggest it again.
      const at = dismissedEdits[c.key]
      if (!at || at === c.edited) continue
      dismissed.delete(c.key)
      delete dismissedEdits[c.key]
      undismissed = true
    }
    const origin: CardOrigin = { provider: 'notion', sourceId: source.id, key: c.key, pageId: c.pageId, editedAt: c.edited }

    // 1. A card that came from this exact Notion item: keep it in step with your edits.
    const card = byKey.get(c.key)
    if (card) {
      // Notion's text only wins if it was edited in Notion since the last sync; otherwise your Bloom edits stay.
      const editedInNotion = card.origin?.editedAt !== c.edited
      const patch: Partial<Card> = {}
      if (editedInNotion) {
        if (c.front !== card.front) patch.front = c.front
        if (c.back && c.back !== card.back) patch.back = c.back
        if (c.example && c.example !== card.example) patch.example = c.example
      }
      const wasRemoved = card.origin?.removed
      if (Object.keys(patch).length || wasRemoved || editedInNotion) {
        await db.cards.update(card.id, {
          ...patch,
          ...(wasRemoved ? { suspended: false } : {}),
          origin: { ...card.origin!, editedAt: c.edited, pageId: c.pageId, removed: false },
          ...(Object.keys(patch).length ? { updatedAt: now } : {}),
        })
        if (Object.keys(patch).length) report.updated++
      }
      continue
    }

    // 2. Already waiting in the inbox: refresh it.
    const waiting = inboxByKey.get(c.key)
    if (waiting) {
      if (waiting.origin.editedAt !== c.edited) {
        await db.inbox.update(waiting.id, { front: c.front, back: c.back || waiting.back, example: c.example ?? waiting.example, origin })
      }
      continue
    }

    // 3. You already made this card by hand: connect it instead of making a duplicate.
    const twin = frontsInSubject.get(normText(c.front))
    if (twin) {
      if (!twin.origin) {
        await db.cards.update(twin.id, { origin })
        byKey.set(c.key, { ...twin, origin })
        report.linked++
      }
      continue
    }
    if (frontsInInbox.has(normText(c.front))) continue

    // 4. Something new. Fill an empty meaning from the dictionary if asked to.
    let back = c.back
    let example = c.example
    let lookedUp = false
    // Fill what's missing (meaning and/or example) from the free dictionary. Your own text is never replaced.
    if ((!back || !example) && source.fillMissing && opts.lookup && lookups < maxLookups) {
      lookups++
      lookedUp = true
      const info = await opts.lookup(c.front)
      if (info.found) {
        back = back || backFromInfo(info)
        example = example || info.example
      }
    }
    frontsInInbox.add(normText(c.front))
    if (source.mode === 'auto' && source.kind === 'database' && back) {
      const fresh = buildCard({ subjectId: source.subjectId, front: c.front, back, example, tags: c.tags, source: 'notion', origin }, now)
      await db.cards.add(fresh)
      byKey.set(c.key, fresh)
      report.added++
    } else {
      const item: InboxItem = {
        id: uid(), sourceId: source.id, subjectId: source.subjectId,
        front: c.front, back, example, origin, rule: c.rule, context: c.context ?? source.title, createdAt: now, lookedUp,
      }
      await db.inbox.add(item)
      report.inbox++
    }
  }

  // Things gone from Notion: pause their cards (only knowable after reading everything).
  if (complete) {
    for (const [key, card] of byKey) {
      if (!seenKeys.has(key) && !card.origin?.removed) {
        await db.cards.update(card.id, { suspended: true, origin: { ...card.origin!, removed: true } })
        report.paused++
      }
    }
    for (const [key, item] of inboxByKey) if (!seenKeys.has(key)) await db.inbox.delete(item.id)
  }

  // Write your progress back into the database's Status column.
  if (source.kind === 'database' && source.writeBack && mapping?.status && mapping.statusValues) {
    const values = mapping.statusValues
    const prop = mapping.status
    const statusNow = new Map(candidates.map((c) => [c.key, c.status]))
    const linked = await db.cards.where('subjectId').equals(source.subjectId).filter((c) => c.origin?.sourceId === source.id && !c.origin.removed).toArray()
    let writes = 0
    for (const card of linked) {
      const want = statusFor(card, values)
      if (!want) continue
      const has = statusNow.get(card.origin!.key) ?? card.origin!.status
      if (has === want) {
        if (card.origin!.status !== want) await db.cards.update(card.id, { origin: { ...card.origin!, status: want } })
        continue
      }
      if (writes >= (opts.maxWrites ?? 60)) break
      try {
        await api.updatePage(card.origin!.pageId, { [prop]: mapping.statusType === 'status' ? { status: { name: want } } : { select: { name: want } } })
        await db.cards.update(card.id, { origin: { ...card.origin!, status: want } })
        writes++
      } catch (e) {
        report.errors.push(`Couldn’t update “${card.front}” in Notion: ${explainError(e)}`)
        break
      }
    }
    report.written = writes
  }

  await db.sources.update(source.id, {
    ...(undismissed ? { dismissed: [...dismissed], dismissedEdits } : {}),
    mapping,
    lastSyncedAt: newest || source.lastSyncedAt,
    lastRunAt: now,
    lastResult: report.errors.length ? `Finished with problems: ${report.errors[0]}` : summarize(report),
  })
  return report
}

export async function syncAll(api: NotionApi, opts: SyncOptions = {}, onProgress?: (title: string) => void): Promise<SyncReport> {
  const total = emptyReport()
  for (const source of await db.sources.toArray()) {
    onProgress?.(source.title)
    try {
      const r = await syncSource(api, source, opts)
      for (const k of ['added', 'inbox', 'updated', 'linked', 'paused', 'written', 'pages'] as const) total[k] += r[k]
      total.errors.push(...r.errors)
    } catch (e) {
      total.errors.push(`${source.title}: ${explainError(e)}`)
      await db.sources.update(source.id, { lastRunAt: Date.now(), lastResult: `Couldn’t sync: ${explainError(e)}` })
    }
  }
  return total
}

/* ---------- inbox ---------- */

export async function approveInbox(item: InboxItem, edits: Partial<Pick<InboxItem, 'front' | 'back' | 'example' | 'subjectId' | 'imageFront' | 'imageCredit'>> = {}) {
  const merged = { ...item, ...edits }
  const card = buildCard({
    subjectId: merged.subjectId, front: merged.front, back: merged.back, example: merged.example,
    imageFront: merged.imageFront, imageCredit: merged.imageCredit, source: 'notion', origin: merged.origin,
  })
  await db.transaction('rw', db.cards, db.inbox, async () => {
    await db.cards.add(card)
    await db.inbox.delete(item.id)
  })
  return card.id
}

/** Throw away an inbox item and remember not to suggest it again. */
export async function discardInbox(item: InboxItem) {
  await db.transaction('rw', db.sources, db.inbox, async () => {
    const source = await db.sources.get(item.sourceId)
    if (source) {
      await db.sources.update(source.id, {
        dismissed: [...new Set([...(source.dismissed ?? []), item.origin.key])],
        dismissedEdits: { ...(source.dismissedEdits ?? {}), [item.origin.key]: item.origin.editedAt },
      })
    }
    await db.inbox.delete(item.id)
  })
}

/** Stop syncing a source. Cards stay (with their progress); the inbox items from it go. */
export async function removeSource(id: string) {
  await db.transaction('rw', db.sources, db.inbox, async () => {
    await db.inbox.where('sourceId').equals(id).delete()
    await db.sources.delete(id)
  })
}

/** Fills empty meanings and examples of inbox items from the dictionary. Returns how many items changed. */
export async function fillInbox(items: InboxItem[], lookup: (word: string) => Promise<WordInfo>, onProgress?: (done: number, total: number) => void): Promise<number> {
  const todo = items.filter((i) => !i.back.trim() || !i.example?.trim())
  let changed = 0
  for (const [n, item] of todo.entries()) {
    onProgress?.(n + 1, todo.length)
    const info = await lookup(item.front)
    const patch: Partial<InboxItem> = { lookedUp: true }
    if (info.found) {
      if (!item.back.trim()) patch.back = backFromInfo(info)
      if (!item.example?.trim() && info.example) patch.example = info.example
    }
    if (patch.back || patch.example) changed++
    await db.inbox.update(item.id, patch)
  }
  return changed
}

/** Forget what was discarded (one source or all), so the next full sync suggests those items again. */
export async function restoreDiscarded(sourceId?: string): Promise<number> {
  const sources = sourceId ? [await db.sources.get(sourceId)].filter((x): x is Source => !!x) : await db.sources.toArray()
  let n = 0
  for (const s of sources) {
    n += s.dismissed?.length ?? 0
    if (s.dismissed?.length) await db.sources.update(s.id, { dismissed: [], dismissedEdits: {} })
  }
  return n
}
