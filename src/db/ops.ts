import { db, uid } from './db'
import type { Card, CardSource, ReviewLog, Subject } from './types'
import { applyRating, isMature, newMemory, type Rate } from '../lib/scheduler'
import { dayStart, DAY } from '../lib/dates'

/* ---------- Subjects ---------- */

export async function createSubject(data: Omit<Subject, 'id' | 'createdAt'>): Promise<string> {
  const id = uid()
  await db.subjects.add({ ...data, id, createdAt: Date.now() })
  return id
}

export async function updateSubject(id: string, patch: Partial<Subject>) {
  await db.subjects.update(id, patch)
}

export async function deleteSubject(id: string) {
  await db.transaction('rw', [db.subjects, db.cards, db.logs, db.sources, db.inbox], async () => {
    await db.cards.where('subjectId').equals(id).delete()
    await db.logs.where('subjectId').equals(id).delete()
    await db.inbox.where('subjectId').equals(id).delete()
    await db.sources.where('subjectId').equals(id).delete()
    await db.subjects.delete(id)
  })
}

/* ---------- Cards ---------- */

export interface NewCardInput {
  subjectId: string
  front: string
  back: string
  example?: string
  code?: string
  imageFront?: string
  imageBack?: string
  choices?: string[]
  imageCredit?: string
  origin?: import('./types').CardOrigin
  tags?: string[]
  source?: CardSource
}

export function buildCard(input: NewCardInput, now = Date.now()): Card {
  return {
    id: uid(),
    subjectId: input.subjectId,
    front: input.front.trim(),
    back: input.back.trim(),
    example: input.example?.trim() || undefined,
    code: input.code?.trim() || undefined,
    imageFront: input.imageFront,
    imageBack: input.imageBack,
    choices: input.choices?.map((c) => c.trim()).filter(Boolean),
    imageCredit: input.imageCredit,
    origin: input.origin,
    tags: input.tags ?? [],
    suspended: false,
    flagged: false,
    source: input.source ?? 'manual',
    createdAt: now,
    updatedAt: now,
    mem: newMemory(new Date(now)),
  }
}

export async function addCard(input: NewCardInput): Promise<string> {
  const card = buildCard(input)
  await db.cards.add(card)
  return card.id
}

export async function addCards(inputs: NewCardInput[]): Promise<number> {
  const now = Date.now()
  await db.cards.bulkAdd(inputs.map((c, i) => buildCard(c, now + i)))
  return inputs.length
}

export async function updateCard(id: string, patch: Partial<Card>) {
  await db.cards.update(id, { ...patch, updatedAt: Date.now() })
}

export async function deleteCard(id: string) {
  await db.transaction('rw', db.cards, db.logs, async () => {
    await db.logs.where('cardId').equals(id).delete()
    await db.cards.delete(id)
  })
}

/** Normalised text used to spot duplicates ("To Procrastinate " == "to procrastinate"). */
export const normText = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ')

export async function existingFronts(subjectId: string): Promise<Set<string>> {
  const cards = await db.cards.where('subjectId').equals(subjectId).toArray()
  return new Set(cards.map((c) => normText(c.front)))
}

/* ---------- Study queue ---------- */

export async function newCardsStudiedToday(now = Date.now()): Promise<number> {
  const start = dayStart(now)
  return db.logs.where('reviewedAt').aboveOrEqual(start).filter((l) => l.wasNew).count()
}

/**
 * Cards to study now: learning/relearning and review cards that are due,
 * plus new cards up to today's remaining new-card allowance.
 */
export async function studyQueue(opts: { subjectId?: string; newPerDay: number; now?: number; learnAheadMin?: number }): Promise<Card[]> {
  const now = opts.now ?? Date.now()
  const ahead = now + (opts.learnAheadMin ?? 20) * 60_000
  const all = opts.subjectId
    ? await db.cards.where('subjectId').equals(opts.subjectId).toArray()
    : await db.cards.toArray()
  const active = all.filter((c) => !c.suspended)
  const learning = active.filter((c) => (c.mem.state === 1 || c.mem.state === 3) && c.mem.due <= ahead)
  const reviews = active.filter((c) => c.mem.state === 2 && c.mem.due <= now)
  const remainingNew = Math.max(0, opts.newPerDay - (await newCardsStudiedToday(now)))
  const fresh = active
    .filter((c) => c.mem.state === 0)
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, remainingNew)
  learning.sort((a, b) => a.mem.due - b.mem.due)
  reviews.sort((a, b) => a.mem.due - b.mem.due)
  // Interleave new cards between reviews so sessions don't end with a wall of new material.
  const out: Card[] = [...learning]
  const gap = fresh.length ? Math.max(1, Math.floor(reviews.length / fresh.length)) : 0
  let n = 0
  reviews.forEach((r, i) => {
    out.push(r)
    if (gap && (i + 1) % gap === 0 && n < fresh.length) out.push(fresh[n++])
  })
  while (n < fresh.length) out.push(fresh[n++])
  return out
}

export interface DueSummary {
  learning: number
  review: number
  fresh: number
  total: number
}

export async function dueSummary(newPerDay: number, subjectId?: string, now = Date.now()): Promise<DueSummary> {
  const q = await studyQueue({ subjectId, newPerDay, now })
  const fresh = q.filter((c) => c.mem.state === 0).length
  const learning = q.filter((c) => c.mem.state === 1 || c.mem.state === 3).length
  return { learning, review: q.length - fresh - learning, fresh, total: q.length }
}

/* ---------- Reviewing ---------- */

export async function rateCard(card: Card, rate: Rate, opts: { durationMs: number; retention: number; now?: number }): Promise<{ log: ReviewLog; card: Card }> {
  const now = opts.now ?? Date.now()
  const after = applyRating(card.mem, rate, new Date(now), opts.retention)
  const log: ReviewLog = {
    cardId: card.id,
    subjectId: card.subjectId,
    rating: rate,
    reviewedAt: now,
    durationMs: Math.min(opts.durationMs, 5 * 60_000),
    wasNew: card.mem.state === 0,
    before: card.mem,
    after,
  }
  const updated: Card = { ...card, mem: after }
  await db.transaction('rw', db.cards, db.logs, async () => {
    log.id = (await db.logs.add(log)) as number
    await db.cards.update(card.id, { mem: after })
  })
  return { log, card: updated }
}

/** Reverses one rating: restores the card's previous memory state and removes the log. */
export async function undoReview(log: ReviewLog): Promise<Card | undefined> {
  await db.transaction('rw', db.cards, db.logs, async () => {
    await db.cards.update(log.cardId, { mem: log.before })
    if (log.id !== undefined) await db.logs.delete(log.id)
  })
  return db.cards.get(log.cardId)
}

/* ---------- Evidence for growth ---------- */

export type Stage = 'Discover' | 'Learn' | 'Strengthen' | 'Master'

export interface SubjectEvidence {
  total: number
  reviewed: number
  mature: number
  recall30: number | null // share of reviews (not new) answered without "Again" in last 30 days
  stage: Stage
  progress: number // 0–100 toward Master
}

export function evidenceFor(cards: Card[], logs: ReviewLog[], now = Date.now()): SubjectEvidence {
  const total = cards.length
  const reviewed = cards.filter((c) => c.mem.state !== 0).length
  const mature = cards.filter((c) => isMature(c.mem)).length
  const recent = logs.filter((l) => l.reviewedAt >= now - 30 * DAY && !l.wasNew)
  const recall30 = recent.length >= 5 ? recent.filter((l) => l.rating > 1).length / recent.length : null
  const matureShare = total ? mature / total : 0
  const reviewedShare = total ? reviewed / total : 0
  let stage: Stage = 'Discover'
  if (reviewed > 0) stage = 'Learn'
  if (matureShare >= 0.25 && (recall30 ?? 0) >= 0.75) stage = 'Strengthen'
  if (matureShare >= 0.7 && (recall30 ?? 0) >= 0.85) stage = 'Master'
  const progress = Math.round(Math.min(100, reviewedShare * 30 + matureShare * 70))
  return { total, reviewed, mature, recall30, stage, progress }
}
