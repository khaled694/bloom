import { describe, expect, it } from 'vitest'
import { extractFromBlocks, guessMapping, mapRow, splitPair } from './extract'
import { block, h2, li, p, t, table, toggle } from './fixtures'
import type { NotionDatabase, NotionPage } from './types'

const fronts = (nodes: Parameters<typeof extractFromBlocks>[0]) => extractFromBlocks(nodes, 'page-1').map((c) => [c.rule, c.front, c.back])

describe('splitPair', () => {
  it('reads common term–meaning separators', () => {
    expect(splitPair('ubiquitous – found everywhere', false)).toEqual(['ubiquitous', 'found everywhere'])
    expect(splitPair('grasp - to understand something fully', false)).toEqual(['grasp', 'to understand something fully'])
    expect(splitPair('OSPF = link-state routing protocol', false)).toEqual(['OSPF', 'link-state routing protocol'])
    expect(splitPair('to take for granted: to not value something', false)).toEqual(['to take for granted', 'to not value something'])
  })
  it('ignores sentences and labels', () => {
    expect(splitPair('Today I went to the shop and bought some bread', false)).toBeNull()
    expect(splitPair('Note: remember to revise on Friday', true)).toBeNull()
    expect(splitPair('I think the most important thing in the lecture was this: routing', false)).toBeNull()
  })
})

describe('extractFromBlocks', () => {
  it('turns toggles into cards with their content as the answer', () => {
    expect(fronts([toggle('What does DHCP do?', [p('Gives devices an IP address automatically.')])]))
      .toEqual([['toggle', 'What does DHCP do?', 'Gives devices an IP address automatically.']])
  })

  it('reads vocabulary lists, nested meanings and skips plain notes', () => {
    const out = fronts([
      p('Words from the podcast today'),
      li('ubiquitous – found everywhere'),
      li('meticulous: very careful about details'),
      li('to grasp', [li('to understand fully')]),
      li('I should practise these every evening'),
    ])
    expect(out).toEqual([
      ['pair', 'ubiquitous', 'found everywhere'],
      ['pair', 'meticulous', 'very careful about details'],
      ['nested', 'to grasp', '• to understand fully'],
    ])
  })

  it('uses the table header to find term, meaning and example columns', () => {
    const c = extractFromBlocks([table([['Example', 'Word', 'Meaning'], ['She grasped the idea.', 'grasp', 'understand'], ['', 'vivid', 'bright and clear']])], 'pg')
    expect(c.map((x) => [x.front, x.back, x.example])).toEqual([['grasp', 'understand', 'She grasped the idea.'], ['vivid', 'bright and clear', undefined]])
    expect(c[0].rule).toBe('table')
  })

  it('pairs Q:/A: lines and question headings with the text below', () => {
    const out = fronts([
      p('Q: Default OSPF cost reference?'), p('A: 100 Mbps'),
      h2('Why use VLANs?'), p('To split one switch into separate broadcast domains.'), p('And for security.'),
      h2('Summary'), p('Nothing here'),
    ])
    expect(out).toEqual([
      ['qa', 'Default OSPF cost reference?', '100 Mbps'],
      ['qa', 'Why use VLANs?', 'To split one switch into separate broadcast domains.\nAnd for security.'],
    ])
  })

  it('reads bold terms and highlighted words', () => {
    const out = fronts([
      p([t('Subnet mask', { bold: true }), t(' decides which part of the address is the network.')]),
      p([t('A router forwards packets between '), t('different networks', { color: 'yellow_background' }), t(' using its routing table.')]),
    ])
    expect(out).toEqual([
      ['bold', 'Subnet mask', 'decides which part of the address is the network.'],
      ['cloze', 'A router forwards packets between ____ using its routing table.', 'different networks'],
    ])
  })

  it('keeps the Notion block id and skips duplicates on one page', () => {
    const a = li('vivid – bright')
    const c = extractFromBlocks([a, li('Vivid – very bright')], 'pg')
    expect(c).toHaveLength(1)
    expect(c[0].key).toBe(a.id)
    expect(c[0].pageId).toBe('pg')
  })

  it('looks inside callouts and columns', () => {
    const out = fronts([block('column_list', [], [block('column', [], [li('latency – delay before data arrives')])]), block('callout', 'jitter – variation in delay')])
    expect(out.map((o) => o[1])).toEqual(['latency', 'jitter'])
  })
})

const vocabDb: NotionDatabase = {
  object: 'database', id: 'db-1', title: [t('Vocabulary')],
  properties: {
    Word: { id: 'a', type: 'title' },
    Meaning: { id: 'b', type: 'rich_text' },
    Example: { id: 'c', type: 'rich_text' },
    Status: { id: 'd', type: 'select', select: { options: [{ name: 'New' }, { name: 'Learning' }, { name: 'Known' }] } },
    'Date learned': { id: 'e', type: 'date' },
  },
}

describe('databases', () => {
  it('guesses the columns of the English vocabulary database', () => {
    expect(guessMapping(vocabDb)).toEqual({
      front: 'Word', back: 'Meaning', example: 'Example', tags: undefined,
      status: 'Status', statusType: 'select', statusValues: { fresh: 'New', learning: 'Learning', known: 'Known' },
    })
  })

  it('maps a row to a card candidate keyed by the page id', () => {
    const row: NotionPage = {
      object: 'page', id: 'row-1', last_edited_time: '2026-12-12T09:00:00.000Z',
      properties: {
        Word: { type: 'title', title: [t('grasp')] },
        Meaning: { type: 'rich_text', rich_text: [t('to understand something completely')] },
        Example: { type: 'rich_text', rich_text: [] },
        Status: { type: 'select', select: { name: 'New' } },
      },
    }
    expect(mapRow(row, guessMapping(vocabDb))).toMatchObject({ key: 'row-1', front: 'grasp', back: 'to understand something completely', example: undefined, status: 'New', rule: 'row' })
  })
})

describe('pages that are plans, not notes (shaped like the real English and SKN MIPSA pages)', async () => {
  const f = await import('./fixtures')
  const { looksLikeLabel } = await import('./extract')
  const b = (x: string) => f.t(x, { bold: true })

  it('knows labels from terms', () => {
    for (const label of ['Team', 'Goal', 'My projects:', 'Official title', '16 Nov', '15 min', 'Days 1–30 · Accuracy', 'Monday', 'Chat with Kamil', 'Goal in one line (from Kamil)', '✅ Already have'])
      expect(looksLikeLabel(label), label).toBe(true)
    for (const term of ['time complexity', 'subnet mask', 'May', 'march', 'OFDM', 'grasp', 'Native VLAN'])
      expect(looksLikeLabel(term), term).toBe(false)
  })

  it('finds nothing to study in the English study plan', () => {
    const page = [
      f.callout([b('Goal: C1 → advanced, natural English.'), f.t(' Add one row per day in Daily English practice.')]),
      f.h2('Daily routine · 60 minutes'),
      f.table([['Time', 'Activity', 'How to practise', 'Open this resource'], ['15 min', 'Listening & shadowing', 'Watch a short clip', 'TED Talks'], ['20 min', 'Writing & correction', 'Write 100–150 words', 'Write & Improve']]),
      f.h2('Weekly writing rotation'),
      f.table([['Day', 'Assignment'], ['Monday', 'Summarise a video or article'], ['Tuesday', 'Defend an opinion']]),
      f.h2('90-day roadmap'),
      f.li('Days 1–30 · Accuracy: establish a baseline and fix recurring grammar errors.'),
      f.toggleHeading('Listening & shadowing · 15 min', [
        f.li([b('Primary:'), f.t(' '), f.link('TED Talks'), f.t(' — talks')]),
        f.li([f.link('TED-Ed'), f.t(' — clips')]),
      ]),
    ]
    expect(extractFromBlocks(page, 'en').map((c) => c.front)).toEqual([])
  })

  it('finds nothing to study in the SKN MIPSA project tracker', () => {
    const page = [
      f.callout([b('What it is:'), f.t(' SKN MIPSA, a student research club at TUL.')]),
      f.p([b('Official title:'), f.t(' System zwiększonej przepustowości dla pojazdów uprzywilejowanych')]),
      f.p([b('Team:'), f.t(' Jan Sowiński, Błażej Koziełek, Ibrahim Mohamed')]),
      f.p([b('Goal in one line (from Kamil):'), f.t(' build a demonstrator of JSAC/ISAC technology')]),
      f.h3('Roadmap'),
      f.num('✅ Already have: FMCW radar sensing simulator in MATLAB'),
      f.h3('Research I need to do'),
      f.todo('Learn the basics: what ISAC / JSAC is, how FMCW radar measures range and speed'),
      f.todo('Read Project_Basics_&_Info.docx'),
      f.h2('Updates log'),
      f.li([b('16 Nov:'), f.t(' Kamil opened sign-ups for SKN MIPSA projects.')]),
      f.li([b('Chat with Kamil:'), f.t(' first step is extending the simulator with OFDM sensing.')]),
    ]
    expect(extractFromBlocks(page, 'mipsa').map((c) => c.front)).toEqual([])
  })

  it('still reads real study notes written on the same page', () => {
    const notes = [
      f.toggle('How does FMCW radar measure range?', [f.p('From the beat frequency between the sent and received chirp: R = c·f_b / (2·S).')]),
      f.li('OFDM – data spread over many orthogonal subcarriers'),
      f.p([b('SDR'), f.t(' is a radio whose signal processing runs in software.')]),
      f.table([['Term', 'Meaning'], ['ISAC', 'Integrated Sensing and Communication']]),
    ]
    expect(extractFromBlocks(notes, 'x').map((c) => c.front)).toEqual(['How does FMCW radar measure range?', 'OFDM', 'SDR', 'ISAC'])
  })
})
