import type { Card, ReviewLog } from '../db/types'
import { recallChance } from './scheduler'

/* ---------- Basics ---------- */

export function shuffle<T>(xs: T[], rnd = Math.random): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Short version of an answer, good for an option button. */
export function shortAnswer(back: string, max = 90): string {
  const first = back.split('\n')[0].trim()
  return first.length > max ? first.slice(0, max - 1) + '…' : first
}

/* ---------- What kind of answer is this? ---------- */

export type AnswerKind = 'ip' | 'number' | 'code' | 'term' | 'sentence'

/** Rough kind of an answer, so wrong options look like the right one (numbers with numbers…). */
export function answerKind(text: string): AnswerKind {
  const t = text.trim()
  const words = t.split(/\s+/).length
  if (/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(t) || /^\/\d{1,2}$/.test(t)) return 'ip'
  if (/^[~≈]?-?\d[\d.,]*\s*(%|[a-zA-Zµ]{1,8})?$/.test(t) || (/^\d/.test(t) && words <= 3)) return 'number'
  if (/^(show|ip|router|interface|switchport|enable|configure|ping|traceroute|git|npm)\b/i.test(t) || (/[(){};=]/.test(t) && words <= 6)) return 'code'
  if (words <= 4 && t.length <= 32) return 'term'
  return 'sentence'
}

/* ---------- Picking cards ---------- */

export type Focus = 'mixed' | 'weak' | 'random'

/** How much a card needs practice: forgotten often, low recall chance, flagged or rarely seen. */
export function weakness(card: Card, logs: ReviewLog[], now = new Date()): number {
  const mine = logs.filter((l) => l.cardId === card.id)
  const recentAgain = mine.filter((l) => l.rating === 1 && l.reviewedAt > now.getTime() - 30 * 86_400_000).length
  const r = card.mem.state === 0 ? 0.5 : recallChance(card.mem, now)
  return 1 + card.mem.lapses * 1.5 + recentAgain * 2 + (1 - r) * 3 + (card.flagged ? 2 : 0) + (card.mem.reps === 0 ? 0.5 : 0)
}

/** Choose `count` cards. 'weak' takes the weakest, 'mixed' samples weighted by weakness, 'random' is uniform. */
export function pickCards(cards: Card[], count: number, focus: Focus, logs: ReviewLog[] = [], rnd = Math.random): Card[] {
  const usable = cards.filter((c) => !c.suspended && (c.back.trim() || c.choices?.length))
  if (focus === 'random') return shuffle(usable, rnd).slice(0, count)
  const scored = usable.map((c) => ({ c, w: weakness(c, logs) }))
  if (focus === 'weak') return shuffle(scored.sort((a, b) => b.w - a.w).slice(0, count), rnd).map((x) => x.c)
  // Weighted sampling without replacement (Efraimidis–Spirakis keys).
  return scored
    .map((x) => ({ c: x.c, k: Math.pow(rnd(), 1 / x.w) }))
    .sort((a, b) => b.k - a.k)
    .slice(0, count)
    .map((x) => x.c)
}

/* ---------- Wrong options ---------- */

/** Three wrong options that look like the right answer: same kind, similar length, same subject or tag first. */
export function distractors(card: Card, pool: Card[], n = 3, rnd = Math.random): string[] {
  const right = shortAnswer(card.back)
  if (card.choices?.length) return shuffle(card.choices.filter((c) => c !== right), rnd).slice(0, n)
  const kind = answerKind(right)
  const seen = new Set([right.toLowerCase()])
  const cands = pool
    .filter((c) => c.id !== card.id && c.back.trim())
    .map((c) => {
      const text = shortAnswer(c.back)
      let score = rnd() * 2
      if (answerKind(text) === kind) score += 10
      if (c.subjectId === card.subjectId) score += 4
      if (c.tags.some((t) => card.tags.includes(t))) score += 3
      const ratio = Math.min(text.length, right.length) / Math.max(text.length, right.length, 1)
      score += ratio * 4
      return { text, score }
    })
    .sort((a, b) => b.score - a.score)
  const out: string[] = []
  for (const c of cands) {
    const k = c.text.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(c.text)
    if (out.length === n) break
  }
  return out
}

/* ---------- Questions ---------- */

export type QuestionStyle = 'choice' | 'typed' | 'mixed'

export type Question =
  | { kind: 'choice'; card: Card; options: string[]; correct: number }
  | { kind: 'typed'; card: Card; answer: string }

/** A card can be a typed question when its answer is short and unambiguous to type. */
export const typeable = (card: Card) => {
  const a = shortAnswer(card.back)
  return !card.choices?.length && a.length <= 32 && answerKind(a) !== 'sentence' && !a.includes('…')
}

export function makeQuestion(card: Card, pool: Card[], style: QuestionStyle, rnd = Math.random): Question {
  const wantTyped = style === 'typed' || (style === 'mixed' && rnd() < 0.4)
  if (wantTyped && typeable(card)) return { kind: 'typed', card, answer: shortAnswer(card.back) }
  const right = shortAnswer(card.back)
  const options = shuffle([right, ...distractors(card, pool, 3, rnd)], rnd)
  return { kind: 'choice', card, options, correct: options.indexOf(right) }
}

export function buildExam(cards: Card[], opts: { count: number; focus?: Focus; style?: QuestionStyle; logs?: ReviewLog[]; pool?: Card[]; rnd?: () => number }): Question[] {
  const rnd = opts.rnd ?? Math.random
  const pool = opts.pool ?? cards
  return pickCards(cards, opts.count, opts.focus ?? 'mixed', opts.logs ?? [], rnd).map((c) => makeQuestion(c, pool, opts.style ?? 'choice', rnd))
}

/** Multiple-choice questions only (practice quiz). */
export function buildQuiz(cards: Card[], count: number, pool: Card[] = cards, rnd = Math.random, logs: ReviewLog[] = []): (Question & { kind: 'choice' })[] {
  return buildExam(cards, { count, focus: 'mixed', style: 'choice', pool, rnd, logs }) as (Question & { kind: 'choice' })[]
}

/* ---------- Checking typed answers ---------- */

export function normAnswer(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[“”"'’.,!?;:()]/g, ' ')
    .replace(/^\s*(to|the|a|an)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return d[a.length][b.length]
}

export type TypedResult = 'correct' | 'typo' | 'wrong'

/** Exact (ignoring case, accents, punctuation, "to/the/a") is correct; one slip in a longer word counts as a typo. Numbers and addresses must be exact. */
export function checkTyped(typed: string, answer: string): TypedResult {
  const a = normAnswer(typed), b = normAnswer(answer)
  if (!a) return 'wrong'
  if (a === b) return 'correct'
  const kind = answerKind(answer)
  if (kind === 'number' || kind === 'ip') {
    // "110 by default." accepts "110"; "/27" accepts "27"; addresses must match exactly.
    const core = (x: string) => x.match(/\d{1,3}(?:\.\d{1,3}){3}(?:\/\d{1,2})?|-?\d[\d.,]*/)?.[0]?.replace(/[.,]$/, '')
    const ca = core(typed), cb = core(answer)
    return ca && cb && ca === cb ? 'correct' : 'wrong'
  }
  if (b.length >= 5 && distance(a, b) === 1) return 'typo'
  return 'wrong'
}
