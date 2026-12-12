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

export type CardSource = 'manual' | 'list' | 'quick' | 'sample' | 'import' | 'bank' | 'ai' | 'notion'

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
  /** Credit line for a picture found online (author, licence, source). */
  imageCredit?: string
  /** Where the card came from when it was synced from Notion. */
  origin?: CardOrigin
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

/* ---------- Notion sync ---------- */

export interface CardOrigin {
  provider: 'notion'
  sourceId: string // Source.id it was synced through
  key: string // stable id: database row page id, or block id for cards found inside pages
  pageId: string // the Notion page that holds it (for links and write-back)
  editedAt: string // Notion last_edited_time when synced
  status?: string // last Status value written back to Notion
  /** Set when the row/block disappeared from Notion; the card is paused, not deleted. */
  removed?: boolean
}

export interface DatabaseMapping {
  front: string // property names in the Notion database
  back: string
  example?: string
  tags?: string
  status?: string // select property to write progress into
  statusType?: 'select' | 'status'
  statusValues?: { fresh: string; learning: string; known: string }
}

export interface Source {
  id: string
  provider: 'notion'
  notionId: string
  kind: 'database' | 'page'
  title: string
  subjectId: string // target subject in Bloom
  /** auto adds cards straight away; inbox waits for approval. Pages always use the inbox. */
  mode: 'auto' | 'inbox'
  includeSubpages: boolean
  /** Which note patterns to use on pages (toggle, pair, table…). Missing = all of them. */
  rules?: string[]
  /** Things you discarded from the inbox, so they don't come back on the next sync. */
  dismissed?: string[]
  /** The Notion edit time of each discarded item: if it's edited again in Notion, it comes back. */
  dismissedEdits?: Record<string, string>
  mapping?: DatabaseMapping
  writeBack: boolean
  fillMissing: boolean // look up empty meanings/examples in the dictionary
  lastSyncedAt?: string // ISO time of the newest edit seen
  lastRunAt?: number
  lastResult?: string
  createdAt: number
}

export interface InboxItem {
  id: string
  sourceId: string
  subjectId: string
  front: string
  back: string
  example?: string
  imageFront?: string
  imageCredit?: string
  origin: CardOrigin
  /** Which rule found it, shown so you know why it was suggested. */
  rule: string
  context?: string // the page it came from
  createdAt: number
  /** The dictionary was already asked about this word. */
  lookedUp?: boolean
  /** Set when this is a change to a card you already have, rather than a new card. */
  updatesCardId?: string
}
