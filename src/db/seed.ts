import { db, uid } from './db'
import { buildCard } from './ops'
import type { Card, Subject, SubjectColor, SubjectIcon } from './types'

type S = [name: string, description: string, color: SubjectColor, icon: SubjectIcon, cards: [string, string, string?, string?][]]

// [front, back, example?, code?]
const SAMPLE: S[] = [
  ['Networking', 'Switching & routing', 'lav', 'network', [
    ['What is a VLAN?', 'A virtual LAN: devices grouped into their own Layer 2 broadcast domain, whatever switch port they use.'],
    ['Which OSI layer handles routing?', 'Layer 3, the network layer. Routers forward packets between networks using IP addresses.'],
    ['What is the purpose of ARP?', 'To find the MAC address that belongs to an IPv4 address on the local network.'],
    ['Administrative distance of OSPF?', '110 by default.'],
    ['What does STP prevent?', 'Layer 2 loops, by blocking redundant switch ports.'],
    ['How many usable hosts are in a /27 subnet?', '30 (32 addresses minus network and broadcast).'],
    ['Network address of 192.168.10.77/26?', '192.168.10.64'],
    ['What is a trunk port?', 'A switch port that carries traffic for many VLANs, tagging frames with 802.1Q.'],
    ['Which LSA type does every OSPF router generate?', 'Type 1, the Router LSA. It describes the router’s own links inside one area.'],
    ['What does DHCP do?', 'Hands out IP addresses and settings (gateway, DNS) to devices automatically.'],
    ['What is the default route written as in IPv4?', '0.0.0.0/0'],
    ['Command to show the routing table on Cisco IOS?', 'show ip route'],
  ]],
  ['English', 'Advanced vocabulary', 'mint', 'book', [
    ['resilient', 'Able to recover quickly from difficulty.', 'Children are often more resilient than adults expect.'],
    ['meticulous', 'Very careful about every detail.', 'She keeps meticulous notes for every lecture.'],
    ['ubiquitous', 'Found everywhere.', 'Smartphones are now ubiquitous.'],
    ['ephemeral', 'Lasting for a very short time.', 'Fame on social media is often ephemeral.'],
    ['to procrastinate', 'To delay doing something you should do.', 'I procrastinated until the night before the exam.'],
    ['candid', 'Honest and direct.', 'Thanks for your candid feedback.'],
    ['ambiguous', 'Open to more than one meaning.', 'The instructions were ambiguous, so we asked again.'],
    ['to mitigate', 'To make something less harmful or serious.', 'Backups mitigate the risk of losing data.'],
    ['pragmatic', 'Dealing with things in a practical, realistic way.', 'We chose a pragmatic solution that worked today.'],
    ['to put up with', 'To accept something annoying without complaining.', 'I can’t put up with this noise much longer.'],
  ]],
  ['Computer science', 'Data structures & algorithms', 'peach', 'code', [
    ['What is a stack?', 'A last-in, first-out (LIFO) data structure.'],
    ['What is a queue?', 'A first-in, first-out (FIFO) data structure.'],
    ['What is the time complexity of this lookup?', 'O(h): O(log n) when the tree is balanced, O(n) in the worst case.', undefined,
      'def find(node, x):\n    while node:\n        if x == node.key: return node\n        node = node.left if x < node.key else node.right'],
    ['What is a hash table’s average lookup time?', 'O(1) on average; O(n) in the worst case with many collisions.'],
    ['What does Big-O describe?', 'How running time or memory grows as the input size grows (an upper bound).'],
    ['What does this print?', '[1, 2, 3, 4] — append changes the list in place.', undefined, 'xs = [1, 2, 3]\nys = xs\nys.append(4)\nprint(xs)'],
    ['When is a heap a good choice?', 'When you repeatedly need the smallest (or largest) item, e.g. a priority queue.'],
    ['What is recursion?', 'A function solving a problem by calling itself on smaller versions of it, until a base case.'],
  ]],
  ['Mathematics', 'Calculus basics', 'yellow', 'sigma', [
    ['d/dx ( x² · sin x ) = ?', '2x · sin x + x² · cos x (product rule)'],
    ['d/dx eˣ = ?', 'eˣ'],
    ['d/dx ln x = ?', '1 / x'],
    ['Chain rule', '(f(g(x)))′ = f′(g(x)) · g′(x)'],
    ['∫ x dx = ?', 'x² / 2 + C'],
    ['What is a limit?', 'The value a function approaches as the input approaches some value.'],
  ]],
  ['Polish', 'Everyday phrases', 'blue', 'globe', [
    ['Dziękuję', 'Thank you'],
    ['Dzień dobry', 'Good morning / Good day'],
    ['Gdzie jest dworzec?', 'Where is the train station?'],
    ['Ile to kosztuje?', 'How much does it cost?'],
    ['Przepraszam', 'Excuse me / Sorry'],
    ['Nie rozumiem', 'I don’t understand'],
    ['Do widzenia', 'Goodbye'],
    ['Poproszę kawę', 'A coffee, please'],
  ]],
  ['Geography', 'World capitals', 'mint', 'map', [
    ['Capital of Australia?', 'Canberra'],
    ['Capital of Canada?', 'Ottawa'],
    ['Capital of Egypt?', 'Cairo'],
    ['Capital of Poland?', 'Warsaw'],
    ['Capital of Kenya?', 'Nairobi'],
    ['Capital of Brazil?', 'Brasília'],
  ]],
]

export async function seedSampleData(now = Date.now()) {
  const subjects: Subject[] = []
  const cards: Card[] = []
  SAMPLE.forEach(([name, description, color, icon, list], si) => {
    const id = uid()
    subjects.push({ id, name, description, color, icon, createdAt: now + si, sample: true })
    list.forEach(([front, back, example, code], ci) => {
      cards.push(buildCard({ subjectId: id, front, back, example, code, source: 'sample', tags: [] }, now + si * 100 + ci))
    })
  })
  const net = subjects[0]
  await db.transaction('rw', db.subjects, db.cards, db.goals, async () => {
    await db.subjects.bulkAdd(subjects)
    await db.cards.bulkAdd(cards)
    await db.goals.add({ id: uid(), name: 'CCNA exam', subjectId: net.id, date: '2026-12-18', minutesPerDay: 25 })
  })
}

let seeding: Promise<void> | null = null

/** Adds the sample subjects on first launch. Runs once even if called twice at the same time. */
export function ensureSeeded(): Promise<void> {
  seeding ??= (async () => {
    const KEY = 'bloom-seeded-v1'
    if (localStorage.getItem(KEY)) return
    const count = await db.subjects.count()
    if (count === 0) await seedSampleData()
    localStorage.setItem(KEY, '1')
  })()
  return seeding
}

export async function removeSampleData() {
  const samples = await db.subjects.filter((s) => !!s.sample).toArray()
  const ids = samples.map((s) => s.id)
  await db.transaction('rw', db.subjects, db.cards, db.logs, db.goals, async () => {
    await db.cards.where('subjectId').anyOf(ids).delete()
    await db.logs.where('subjectId').anyOf(ids).delete()
    await db.goals.where('subjectId').anyOf(ids).delete()
    await db.subjects.bulkDelete(ids)
  })
}

export async function exportAll() {
  const [subjects, cards, logs, exams, goals, sources, inbox] = await Promise.all([
    db.subjects.toArray(), db.cards.toArray(), db.logs.toArray(), db.exams.toArray(), db.goals.toArray(), db.sources.toArray(), db.inbox.toArray(),
  ])
  // The Notion key is never part of a backup: it lives in Windows Credential Manager.
  return { app: 'bloom', version: 2, exportedAt: new Date().toISOString(), subjects, cards, logs, exams, goals, sources, inbox }
}

export async function importAll(data: Awaited<ReturnType<typeof exportAll>>) {
  if (data?.app !== 'bloom') throw new Error('This file is not a Bloom export.')
  await db.transaction('rw', [db.subjects, db.cards, db.logs, db.exams, db.goals, db.sources, db.inbox], async () => {
    await Promise.all([db.subjects.clear(), db.cards.clear(), db.logs.clear(), db.exams.clear(), db.goals.clear(), db.sources.clear(), db.inbox.clear()])
    await db.sources.bulkAdd(data.sources ?? [])
    await db.inbox.bulkAdd(data.inbox ?? [])
    await db.subjects.bulkAdd(data.subjects)
    await db.cards.bulkAdd(data.cards)
    await db.logs.bulkAdd(data.logs)
    await db.exams.bulkAdd(data.exams)
    await db.goals.bulkAdd(data.goals)
  })
}
