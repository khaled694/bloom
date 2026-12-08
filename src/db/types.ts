export type SubjectColor = 'lav' | 'mint' | 'peach' | 'blue' | 'yellow'
export type SubjectIcon = 'network' | 'book' | 'code' | 'globe' | 'sigma' | 'map' | 'leaf'

export interface Subject {
  id: string
  name: string
  description: string
  color: SubjectColor
  icon: SubjectIcon
  createdAt: number
  sample?: boolean
  lang?: string // BCP-47 language for read-aloud, '' = off
}

/** FSRS memory state, stored flat with dates as epoch milliseconds. */
export interface MemoryState {
  due: number
  stability: number
  difficulty: number
  elapsed_days: number
  scheduled_days: number
  learning_steps: number
  reps: number
  lapses: number
  state: number // 0 New, 1 Learning, 2 Review, 3 Relearning
  last_review: number | null
}

export type CardSource = 'manual' | 'list' | 'quick' | 'sample' | 'import' | 'bank' | 'ai'

export interface Card {
  id: string
  subjectId: string
  front: string
  back: string
  example?: string
  code?: string
  imageFront?: string // data URL
  imageBack?: string // data URL
  /** Wrong answers supplied by an imported question bank; used instead of generated ones in quizzes and exams. */
  choices?: string[]
  tags: string[]
  suspended: boolean
  flagged: boolean
  source: CardSource
  createdAt: number
  updatedAt: number
  mem: MemoryState
}

export interface ReviewLog {
  id?: number
  cardId: string
  subjectId: string
  rating: 1 | 2 | 3 | 4
  reviewedAt: number
  durationMs: number
  wasNew: boolean
  before: MemoryState
  after: MemoryState
}

export interface ExamResult {
  id?: number
  name: string
  subjectId: string | 'mixed'
  takenAt: number
  correct: number
  total: number
  durationMs: number
  topics: { name: string; correct: number; total: number }[]
}

export interface Goal {
  id: string
  name: string
  subjectId: string
  date: string // yyyy-mm-dd
  minutesPerDay: number
}
