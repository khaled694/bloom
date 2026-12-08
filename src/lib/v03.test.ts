import { describe, expect, it } from 'vitest'
import { answerKind, checkTyped, distractors, pickCards, buildExam, typeable } from './quiz'
import { parseDelimited, parseImport } from './importer'
import { compareVersions } from './updates'
import { buildCard } from '../db/ops'
import type { Card, ReviewLog } from '../db/types'

const card = (front: string, back: string, extra: Partial<Card> = {}): Card => ({ ...buildCard({ subjectId: 's', front, back }), ...extra })
let seed = 1
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }

describe('answer kinds', () => {
  it('recognises numbers, addresses, commands, terms and sentences', () => {
    expect(answerKind('110')).toBe('number')
    expect(answerKind('192.168.10.64')).toBe('ip')
    expect(answerKind('/27')).toBe('ip')
    expect(answerKind('show ip route')).toBe('code')
    expect(answerKind('Ottawa')).toBe('term')
    expect(answerKind('Able to recover quickly from difficulty.')).toBe('sentence')
  })
})

describe('wrong options', () => {
  const pool = [
    card('AD of OSPF?', '110'), card('AD of EIGRP?', '90'), card('AD of RIP?', '120'), card('Static route AD?', '1'),
    card('What is a VLAN?', 'A virtual LAN that separates broadcast domains.'), card('Capital of Canada?', 'Ottawa'),
  ]
  it('picks answers of the same kind', () => {
    const d = distractors(pool[0], pool, 3, rnd)
    expect(d).toHaveLength(3)
    d.forEach((x) => expect(answerKind(x)).toBe('number'))
  })
  it('uses supplied wrong answers from a question bank', () => {
    const c = card('Q?', 'Right', { choices: ['W1', 'W2', 'W3'] })
    expect(distractors(c, pool, 3, rnd).sort()).toEqual(['W1', 'W2', 'W3'])
  })
})

describe('choosing exam cards', () => {
  it('weak spots prefers cards that were forgotten', () => {
    const cards = Array.from({ length: 20 }, (_, i) => card(`q${i}`, `a${i}`))
    const hard = cards[7]
    hard.mem = { ...hard.mem, lapses: 5, state: 2, reps: 9, last_review: Date.now() - 86_400_000, stability: 1 }
    const logs: ReviewLog[] = [1, 2, 3].map((k) => ({ cardId: hard.id, subjectId: 's', rating: 1, reviewedAt: Date.now() - k * 3_600_000, durationMs: 1, wasNew: false, before: hard.mem, after: hard.mem }))
    expect(pickCards(cards, 3, 'weak', logs, rnd).map((c) => c.id)).toContain(hard.id)
  })
  it('never asks more questions than there are cards', () => {
    const cards = [card('a', '1'), card('b', '2'), card('c', '3')]
    expect(buildExam(cards, { count: 20, rnd })).toHaveLength(3)
  })
  it('makes typed questions only for short answers', () => {
    expect(typeable(card('Capital of Canada?', 'Ottawa'))).toBe(true)
    expect(typeable(card('What is a VLAN?', 'A virtual LAN that separates broadcast domains on a switch.'))).toBe(false)
    const qs = buildExam([card('x', 'Ottawa'), card('y', 'Cairo'), card('z', 'A long sentence answer that cannot be typed easily, really.')], { count: 3, style: 'typed', rnd })
    expect(qs.filter((q) => q.kind === 'typed')).toHaveLength(2)
  })
})

describe('typed answers', () => {
  it('ignores case, punctuation and leading to/the', () => {
    expect(checkTyped('ottawa', 'Ottawa')).toBe('correct')
    expect(checkTyped('procrastinate', 'to procrastinate')).toBe('correct')
    expect(checkTyped('Brasilia', 'Brasília')).toBe('correct')
  })
  it('allows one slip in longer words but not in numbers', () => {
    expect(checkTyped('meticulus', 'meticulous')).toBe('typo')
    expect(checkTyped('111', '110')).toBe('wrong')
    expect(checkTyped('110', '110 by default.')).toBe('correct')
    expect(checkTyped('/27', '/27')).toBe('correct')
    expect(checkTyped('192.168.10.65', '192.168.10.64')).toBe('wrong')
    expect(checkTyped('Paris', 'Ottawa')).toBe('wrong')
  })
})

describe('importing', () => {
  it('reads quoted CSV fields', () => {
    expect(parseDelimited('a,"b, c","say ""hi"""\n1,2,3')).toEqual([['a', 'b, c', 'say "hi"'], ['1', '2', '3']])
  })
  it('reads a question bank with a header', () => {
    const r = parseImport('question,correct,wrong1,wrong2,wrong3,explanation,topic\nAD of OSPF?,110,90,120,1,Default is 110,OSPF')
    expect(r.kind).toBe('question bank')
    expect(r.cards[0]).toMatchObject({ front: 'AD of OSPF?', back: '110\nDefault is 110', choices: ['90', '120', '1'], tags: ['OSPF'] })
  })
  it('reads two tab-separated columns as flashcards', () => {
    const r = parseImport('Dziękuję\tThank you\nDo widzenia\tGoodbye')
    expect(r.kind).toBe('flashcards')
    expect(r.cards).toHaveLength(2)
  })
  it('reads JSON with options and an answer index or letter', () => {
    const r = parseImport('[{"question":"2+2?","options":["3","4","5"],"answer":1},{"question":"Capital?","options":["Rome","Oslo"],"answer":"B"}]')
    expect(r.cards[0]).toMatchObject({ back: '4', choices: ['3', '5'] })
    expect(r.cards[1]).toMatchObject({ back: 'Oslo', choices: ['Rome'] })
  })
})

describe('updates', () => {
  it('compares versions numerically', () => {
    expect(compareVersions('v0.10.0', '0.9.3')).toBe(1)
    expect(compareVersions('0.3.0', '0.3.0')).toBe(0)
    expect(compareVersions('0.2.0', 'v0.3.0')).toBe(-1)
  })
})
