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
