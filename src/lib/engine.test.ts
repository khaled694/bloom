import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { applyRating, formatInterval, newMemory, preview } from './scheduler'
import { parseList, parseLine, backFromInfo } from './dictionary'
import { db } from '../db/db'
import { addCards, createSubject, evidenceFor, rateCard, studyQueue, undoReview } from '../db/ops'
import { dayStart, DAY } from './dates'

describe('scheduler', () => {
  it('gives longer intervals for better answers', () => {
    const now = new Date('2026-12-08T10:00:00Z')
    const p = preview(newMemory(now), now)
    expect(p[1]).toBeLessThan(p[3])
    expect(p[3]).toBeLessThanOrEqual(p[4])
  })

  it('moves a new card out of the New state after a rating', () => {
    const now = new Date('2026-12-08T10:00:00Z')
    const m = applyRating(newMemory(now), 3, now)
    expect(m.state).not.toBe(0)
    expect(m.reps).toBe(1)
    expect(m.due).toBeGreaterThan(now.getTime())
  })

  it('formats intervals compactly', () => {
    expect(formatInterval(8 * 60_000)).toBe('8m')
    expect(formatInterval(3 * 3_600_000)).toBe('3h')
    expect(formatInterval(4 * 86_400_000)).toBe('4d')
    expect(formatInterval(90 * 86_400_000)).toBe('3mo')
  })
})

describe('word lists', () => {
  it('splits words from meanings the user typed', () => {
    expect(parseLine('candid - honest, direct')).toEqual({ word: 'candid', meaning: 'honest, direct' })
    expect(parseLine('  • resilient ')).toEqual({ word: 'resilient' })
    expect(parseLine('')).toBeNull()
  })
  it('drops duplicates and blank lines', () => {
    expect(parseList('a\n\nA\nb')).toHaveLength(2)
  })
  it('builds a readable back side', () => {
    expect(backFromInfo({ word: 'x', meaning: 'm', partOfSpeech: 'adj.', found: true, translation: 'ت' })).toBe('m\nadj.\nت')
  })
})

describe('study engine', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('limits new cards per day and records reviews', async () => {
    const sid = await createSubject({ name: 'T', description: '', color: 'lav', icon: 'book' })
    await addCards(Array.from({ length: 30 }, (_, i) => ({ subjectId: sid, front: `q${i}`, back: `a${i}` })))
    const q = await studyQueue({ newPerDay: 20 })
    expect(q).toHaveLength(20)
    const { log } = await rateCard(q[0], 3, { durationMs: 4000, retention: 0.9 })
    const q2 = await studyQueue({ newPerDay: 20 })
    // the rated card is now learning (due in minutes) so it may come back, but only 19 untouched new cards remain
    expect(q2.filter((c) => c.mem.state === 0)).toHaveLength(19)
    const restored = await undoReview(log)
    expect(restored?.mem.state).toBe(0)
    expect(await db.logs.count()).toBe(0)
  })

  it('reports Discover for untouched subjects', () => {
    const ev = evidenceFor([], [])
    expect(ev.stage).toBe('Discover')
  })

  it('counts study days from 4am', () => {
    const t = new Date(2026, 11, 8, 2, 0).getTime()
    expect(dayStart(t)).toBe(new Date(2026, 11, 7, 4, 0).getTime())
    expect(dayStart(t + DAY)).toBe(new Date(2026, 11, 8, 4, 0).getTime())
  })
})

import { markLetters } from '../pages/Practice'
import { spellOut } from './speech'
describe('spelling', () => {
  it('marks only the wrong letter, even with a missing letter', () => {
    const wrong = (t: string, x: string) => markLetters(t, x).filter((l) => !l.ok).map((l) => l.ch).join('')
    expect(wrong('to put up with', 'to put up witx')).toBe('h')
    expect(wrong('resilient', 'resilent')).toBe('i')
    expect(wrong('to put up with', 'put up with')).toBe('')
  })
  it('spells words letter by letter', () => {
    expect(spellOut('put up')).toBe('p, u, t. u, p')
  })
})
