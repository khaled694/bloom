import { createEmptyCard, fsrs, Rating, type Card as FsrsCard, type Grade } from 'ts-fsrs'
import type { MemoryState } from '../db/types'

export type Rate = 1 | 2 | 3 | 4
export const RATE_LABELS: Record<Rate, string> = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' }

const schedulers = new Map<number, ReturnType<typeof fsrs>>()

/** One scheduler per desired-retention value (e.g. 0.9). */
export function scheduler(retention = 0.9) {
  const key = Math.round(retention * 1000)
  let s = schedulers.get(key)
  if (!s) {
    s = fsrs({ request_retention: retention, enable_fuzz: true, enable_short_term: true })
    schedulers.set(key, s)
  }
  return s
}

export function newMemory(now = new Date()): MemoryState {
  return fromFsrs(createEmptyCard(now))
}

export function toFsrs(m: MemoryState): FsrsCard {
  return {
    due: new Date(m.due),
    stability: m.stability,
    difficulty: m.difficulty,
    elapsed_days: m.elapsed_days,
    scheduled_days: m.scheduled_days,
    learning_steps: m.learning_steps,
    reps: m.reps,
    lapses: m.lapses,
    state: m.state,
    last_review: m.last_review ? new Date(m.last_review) : undefined,
  }
}

export function fromFsrs(c: FsrsCard): MemoryState {
  return {
    due: c.due.getTime(),
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsed_days,
    scheduled_days: c.scheduled_days,
    learning_steps: c.learning_steps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.last_review ? c.last_review.getTime() : null,
  }
}

/** Next memory state after a rating. */
export function applyRating(m: MemoryState, rate: Rate, now = new Date(), retention = 0.9): MemoryState {
  const res = scheduler(retention).next(toFsrs(m), now, rate as unknown as Grade)
  return fromFsrs(res.card)
}

/** Due time (ms) for each of the four answers, without changing anything. */
export function preview(m: MemoryState, now = new Date(), retention = 0.9): Record<Rate, number> {
  const p = scheduler(retention).repeat(toFsrs(m), now)
  return {
    1: p[Rating.Again].card.due.getTime(),
    2: p[Rating.Hard].card.due.getTime(),
    3: p[Rating.Good].card.due.getTime(),
    4: p[Rating.Easy].card.due.getTime(),
  }
}

/** Probability (0–1) that the card is still remembered now. */
export function recallChance(m: MemoryState, now = new Date(), retention = 0.9): number {
  if (m.state === 0 || !m.last_review) return 0
  return scheduler(retention).get_retrievability(toFsrs(m), now, false)
}

/** "8m", "3h", "4d", "2mo", "1.5y" */
export function formatInterval(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60000))
  if (min < 60) return `${min}m`
  const h = Math.round(min / 60)
  if (h < 24) return `${h}h`
  const d = Math.round(h / 24)
  if (d < 31) return `${d}d`
  const mo = d / 30.4
  if (mo < 12) return `${Math.round(mo)}mo`
  const y = d / 365
  return `${y < 10 ? y.toFixed(1).replace('.0', '') : Math.round(y)}y`
}

export const isNew = (m: MemoryState) => m.state === 0
export const isMature = (m: MemoryState) => m.state === 2 && m.stability >= 21
