import Dexie, { type EntityTable } from 'dexie'
import type { Card, ExamResult, Goal, InboxItem, ReviewLog, Source, Subject } from './types'

export class BloomDB extends Dexie {
  subjects!: EntityTable<Subject, 'id'>
  cards!: EntityTable<Card, 'id'>
  logs!: EntityTable<ReviewLog, 'id'>
  exams!: EntityTable<ExamResult, 'id'>
  goals!: EntityTable<Goal, 'id'>
  sources!: EntityTable<Source, 'id'>
  inbox!: EntityTable<InboxItem, 'id'>

  constructor(name = 'bloom') {
    super(name)
    this.version(1).stores({
      subjects: 'id, name, createdAt',
      cards: 'id, subjectId, mem.due, mem.state, createdAt, suspended, flagged',
      logs: '++id, cardId, subjectId, reviewedAt',
      exams: '++id, subjectId, takenAt',
      goals: 'id, date, subjectId',
    })
    // v0.4: Notion sources, the inbox, and an index to find cards by where they came from.
    this.version(2).stores({
      cards: 'id, subjectId, mem.due, mem.state, createdAt, suspended, flagged, origin.key',
      sources: 'id, notionId, subjectId',
      inbox: 'id, sourceId, subjectId, origin.key, createdAt',
    })
  }
}

export const db = new BloomDB()

export const uid = (): string =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`)
