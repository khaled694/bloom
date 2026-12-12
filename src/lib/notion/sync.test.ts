import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../db/db'
import { createSubject, rateCard } from '../../db/ops'
import type { Source } from '../../db/types'
import { demoWorkspace, FakeNotion } from './fake'
import { approveInbox, discardInbox, syncSource } from './sync'

let english = ''
let networking = ''

async function addSource(s: Partial<Source>): Promise<Source> {
  const source: Source = {
    id: s.id ?? 'src-' + Math.random().toString(36).slice(2),
    provider: 'notion', notionId: 'demo-vocab', kind: 'database', title: 'Vocabulary', subjectId: english,
    mode: 'inbox', includeSubpages: false, writeBack: true, fillMissing: false, createdAt: Date.now(), ...s,
  }
  await db.sources.add(source)
  return source
}
const fresh = async (id: string) => (await db.sources.get(id))!

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  english = await createSubject({ name: 'English', description: '', color: 'lav', icon: 'book' })
  networking = await createSubject({ name: 'Networking', description: '', color: 'blue', icon: 'book' })
})

describe('database sync', () => {
  it('puts new words in the inbox, fills empty meanings, and never duplicates', async () => {
    const api = demoWorkspace()
    const src = await addSource({ fillMissing: true })
    const lookup = async (w: string) => ({ word: w, meaning: w === 'vivid' ? 'very bright and clear' : '', example: 'a vivid dream', found: w === 'vivid' })
    const r = await syncSource(api, src, { lookup })
    expect(r.inbox).toBe(3)
    const items = await db.inbox.orderBy('createdAt').toArray()
    expect(items.find((i) => i.front === 'vivid')?.back).toContain('very bright and clear')
    expect(items.find((i) => i.front === 'meticulous')?.example).toBe('She keeps meticulous notes.')

    const again = await syncSource(api, await fresh(src.id), { lookup })
    expect(again.inbox).toBe(0)
    expect(await db.inbox.count()).toBe(3)
  })

  it('keeps progress when you edit the word in Notion, and pauses removed words', async () => {
    const api = demoWorkspace()
    const src = await addSource({ mode: 'auto' })
    const r = await syncSource(api, src)
    expect(r.added).toBe(2) // "vivid" has no meaning yet, so it waits in the inbox
    expect(r.inbox).toBe(1)
    const grasp = (await db.cards.where('subjectId').equals(english).toArray()).find((c) => c.front === 'grasp')!
    await rateCard(grasp, 3, { durationMs: 2000, retention: 0.9 })

    api.addRow('demo-vocab', 'demo-row-1', { Word: 'grasp', Meaning: 'to understand fully; to hold firmly', Status: 'New' })
    const r2 = await syncSource(api, await fresh(src.id))
    expect(r2.updated).toBe(1)
    const after = (await db.cards.get(grasp.id))!
    expect(after.back).toBe('to understand fully; to hold firmly')
    expect(after.mem.reps).toBe(1) // progress kept

    api.removeRow('demo-vocab', 'demo-row-2')
    const r3 = await syncSource(api, await fresh(src.id), { full: true })
    expect(r3.paused).toBe(1)
    expect((await db.cards.where('subjectId').equals(english).toArray()).find((c) => c.front === 'meticulous')?.suspended).toBe(true)
  })

  it('writes Status back only for words you have studied', async () => {
    const api = demoWorkspace()
    const src = await addSource({ mode: 'auto' })
    await syncSource(api, src)
    const cards = await db.cards.where('subjectId').equals(english).toArray()
    await rateCard(cards.find((c) => c.front === 'meticulous')!, 3, { durationMs: 1000, retention: 0.9 })

    const r = await syncSource(api, await fresh(src.id))
    expect(r.written).toBe(1)
    expect(api.writes).toEqual([{ id: 'demo-row-2', properties: { Status: { select: { name: 'Learning' } } } }])

    const r2 = await syncSource(api, await fresh(src.id))
    expect(r2.written).toBe(0) // already in step
  })

  it('links a card you made by hand instead of copying it', async () => {
    const api = demoWorkspace()
    await db.cards.add({ ...(await import('../../db/ops')).buildCard({ subjectId: english, front: 'Grasp', back: 'my own meaning' }) })
    const src = await addSource({ mode: 'auto' })
    const r = await syncSource(api, src)
    expect(r.linked).toBe(1)
    const own = (await db.cards.where('subjectId').equals(english).toArray()).filter((c) => c.front.toLowerCase() === 'grasp')
    expect(own).toHaveLength(1)
    expect(own[0].back).toBe('my own meaning')
    expect(own[0].origin?.key).toBe('demo-row-1')
  })
})

describe('page sync and the inbox', () => {
  it('finds cards in study notes, and approving/discarding works across syncs', async () => {
    const api = demoWorkspace()
    const src = await addSource({ notionId: 'demo-ccna', kind: 'page', title: 'CCNA notes', subjectId: networking, writeBack: false })
    const r = await syncSource(api, src)
    const items = await db.inbox.where('sourceId').equals(src.id).toArray()
    expect(r.inbox).toBe(items.length)
    expect(items.map((i) => i.front).sort()).toEqual(['Administrative distance', 'Floating static route', 'Native VLAN', 'Trunk', 'What does OSPF use to pick the best path?', 'Why use VLANs?'].sort())
    expect(items[0].context).toBe('CCNA notes – week 12')

    const trunk = items.find((i) => i.front === 'Trunk')!
    await approveInbox(trunk, { back: 'Carries traffic for many VLANs' })
    await discardInbox(items.find((i) => i.front === 'Native VLAN')!)

    const r2 = await syncSource(api, await fresh(src.id), { full: true })
    expect(r2.inbox).toBe(0)
    const card = (await db.cards.where('subjectId').equals(networking).toArray()).find((c) => c.front === 'Trunk')!
    expect(card.back).toBe('Carries traffic for many VLANs')
    expect(card.origin?.key).toBe(trunk.origin.key)
    expect(await db.inbox.count()).toBe(4)
  })

  it('follows sub-pages when asked', async () => {
    const api = new FakeNotion()
    const { block, li } = await import('./fixtures')
    api.addPage('parent', 'English', [block('child_page', [], [], { title: 'Week 1' })])
    const child = api.content.get('parent')![0]
    api.addPage(child.id, 'Week 1', [li('eloquent – fluent and persuasive')])
    const src = await addSource({ notionId: 'parent', kind: 'page', includeSubpages: true, writeBack: false })
    const r = await syncSource(api, src)
    expect(r.pages).toBe(2)
    expect((await db.inbox.toArray()).map((i) => [i.front, i.context])).toEqual([['eloquent', 'Week 1']])
  })
})

describe('who wins when both sides change', () => {
  it('keeps your Bloom edit until the item is edited again in Notion', async () => {
    const api = demoWorkspace()
    const src = await addSource({ mode: 'auto' })
    await syncSource(api, src)
    const card = (await db.cards.where('subjectId').equals(english).toArray()).find((c) => c.front === 'grasp')!
    await db.cards.update(card.id, { back: 'my wording' })
    await syncSource(api, await fresh(src.id), { full: true })
    expect((await db.cards.get(card.id))!.back).toBe('my wording')
    api.addRow('demo-vocab', 'demo-row-1', { Word: 'grasp', Meaning: 'changed in Notion', Status: 'New' })
    await syncSource(api, await fresh(src.id))
    expect((await db.cards.get(card.id))!.back).toBe('changed in Notion')
  })
})

describe('filling examples', () => {
  const lookup = async (w: string) => ({ word: w, meaning: 'dictionary meaning', example: `an example with ${w}`, found: true })

  it('fills an empty example even when the meaning is there, without touching your meaning', async () => {
    const api = demoWorkspace()
    const src = await addSource({ fillMissing: true })
    await syncSource(api, src, { lookup })
    const grasp = (await db.inbox.toArray()).find((i) => i.front === 'grasp')!
    expect(grasp.back).toBe('to understand something completely')
    expect(grasp.example).toBe('an example with grasp')
    const meticulous = (await db.inbox.toArray()).find((i) => i.front === 'meticulous')!
    expect(meticulous.example).toBe('She keeps meticulous notes.') // yours stays
  })

  it('fills examples for items already waiting in the inbox', async () => {
    const api = demoWorkspace()
    const src = await addSource({ fillMissing: false })
    await syncSource(api, src)
    const { fillInbox } = await import('./sync')
    const changed = await fillInbox(await db.inbox.toArray(), lookup)
    expect(changed).toBe(2) // grasp (example) and vivid (meaning + example); meticulous already complete
    expect((await db.inbox.toArray()).find((i) => i.front === 'vivid')?.back).toContain('dictionary meaning')
  })
})

describe('discarded and deleted words (Khaled’s bug report)', () => {
  it('brings discarded words back with "Bring back" and a full sync', async () => {
    const api = demoWorkspace()
    const src = await addSource({})
    await syncSource(api, src)
    const items = await db.inbox.toArray()
    await discardInbox(items.find((i) => i.front === 'meticulous')!)
    await discardInbox(items.find((i) => i.front === 'vivid')!)
    expect((await syncSource(api, await fresh(src.id), { full: true })).inbox).toBe(0) // still discarded

    const { restoreDiscarded } = await import('./sync')
    expect(await restoreDiscarded()).toBe(2)
    const r = await syncSource(api, await fresh(src.id), { full: true })
    expect(r.inbox).toBe(2)
    expect((await db.inbox.toArray()).map((i) => i.front).sort()).toEqual(['grasp', 'meticulous', 'vivid'])
  })

  it('suggests a discarded word again once you edit it in Notion', async () => {
    const api = demoWorkspace()
    const src = await addSource({})
    await syncSource(api, src)
    await discardInbox((await db.inbox.toArray()).find((i) => i.front === 'vivid')!)
    expect((await syncSource(api, await fresh(src.id))).inbox).toBe(0)
    api.addRow('demo-vocab', 'demo-row-3', { Word: 'vivid', Meaning: 'very bright, clear and detailed', Status: 'New' })
    const r = await syncSource(api, await fresh(src.id))
    expect(r.inbox).toBe(1)
    expect((await fresh(src.id)).dismissed).toEqual([])
  })

  it('only words you actually added count as "already have": deleting the card lets it come back', async () => {
    const api = demoWorkspace()
    const src = await addSource({})
    await syncSource(api, src)
    const grasp = (await db.inbox.toArray()).find((i) => i.front === 'grasp')!
    const cardId = await approveInbox(grasp)
    expect((await syncSource(api, await fresh(src.id), { full: true })).inbox).toBe(0) // you have it

    await db.cards.delete(cardId)
    const r = await syncSource(api, await fresh(src.id), { full: true })
    expect(r.inbox).toBe(1)
    expect((await db.inbox.toArray()).some((i) => i.front === 'grasp')).toBe(true)
  })
})
