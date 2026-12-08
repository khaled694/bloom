import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from '../db/db'
import { dueSummary, evidenceFor, type DueSummary, type SubjectEvidence } from '../db/ops'
import type { Card, Subject } from '../db/types'
import { useSettings } from '../store/settings'

export const useSubjects = () => useLiveQuery(() => db.subjects.orderBy('createdAt').toArray(), [], undefined)
export const useSubject = (id?: string) => useLiveQuery(() => (id ? db.subjects.get(id) : undefined), [id])
export const useCards = (subjectId?: string) =>
  useLiveQuery(() => (subjectId ? db.cards.where('subjectId').equals(subjectId).toArray() : db.cards.toArray()), [subjectId])
export const useLogs = () => useLiveQuery(() => db.logs.toArray(), [])
export const useGoals = () => useLiveQuery(() => db.goals.orderBy('date').toArray(), [])
export const useExams = () => useLiveQuery(() => db.exams.orderBy('takenAt').reverse().toArray(), [])

/** Live due counts (recomputed when cards/logs change and every minute). */
export function useDue(subjectId?: string): DueSummary | undefined {
  const newPerDay = useSettings((s) => s.newPerDay)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 60_000)
    return () => clearInterval(t)
  }, [])
  return useLiveQuery(() => dueSummary(newPerDay, subjectId), [newPerDay, subjectId, tick])
}

export interface SubjectStats {
  subject: Subject
  cards: Card[]
  due: number // learning + review cards due now
  fresh: number // new cards available today
  ev: SubjectEvidence
}

/** Every subject with its cards, due count and growth evidence. */
export function useSubjectStats(): SubjectStats[] | undefined {
  const newPerDay = useSettings((s) => s.newPerDay)
  return useLiveQuery(async () => {
    const [subjects, cards, logs] = await Promise.all([db.subjects.orderBy('createdAt').toArray(), db.cards.toArray(), db.logs.toArray()])
    const out: SubjectStats[] = []
    for (const subject of subjects) {
      const sc = cards.filter((c) => c.subjectId === subject.id)
      const sl = logs.filter((l) => l.subjectId === subject.id)
      const d = await dueSummary(newPerDay, subject.id)
      out.push({ subject, cards: sc, due: d.review + d.learning, fresh: d.fresh, ev: evidenceFor(sc, sl) })
    }
    return out
  }, [newPerDay])
}
