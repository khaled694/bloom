import type { Card } from '../db/types'

export interface Question {
  card: Card
  options: string[]
  correct: number
}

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

/** Multiple-choice questions from cards; distractors come from other cards' answers. */
export function buildQuiz(cards: Card[], count: number, pool: Card[] = cards, rnd = Math.random): Question[] {
  const usable = cards.filter((c) => c.back.trim() && !c.suspended)
  const picked = shuffle(usable, rnd).slice(0, count)
  return picked.map((card) => {
    const right = shortAnswer(card.back)
    const others = shuffle(
      pool.filter((c) => c.id !== card.id && c.back.trim()).map((c) => shortAnswer(c.back)).filter((t) => t && t !== right),
      rnd,
    )
    const unique = [...new Set(others)].slice(0, 3)
    const options = shuffle([right, ...unique], rnd)
    return { card, options, correct: options.indexOf(right) }
  })
}
