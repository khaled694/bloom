import { describe, expect, it } from 'vitest'
import { creditOf, parseOpenverse, pictureQuery, rankPictures } from './pictures'

const ov = { results: [
  { id: 'abc', title: 'Grasping hand', url: 'https://live.staticflickr.com/1/2.jpg', thumbnail: 'https://api.openverse.org/v1/images/abc/thumb/', creator: 'Sam', license: 'by', license_version: '2.0', foreign_landing_url: 'https://www.flickr.com/photos/x/1', source: 'flickr' },
  { id: 'def', url: 'https://upload.wikimedia.org/x.jpg', thumbnail: 'https://api.openverse.org/v1/images/def/thumb/', license: 'by-sa', license_version: '4.0', creator: 'Jane Doe', source: 'wikimedia' },
  { id: 'ghi', url: 'https://example.org/p.jpg', license: 'pdm' }, // no Openverse thumbnail: skipped
] }

describe('picture search', () => {
  it('reads Openverse answers and credits the original source', () => {
    const o = parseOpenverse(ov)
    expect(o.map((p) => p.id)).toEqual(['ov:abc', 'ov:def'])
    expect(o.every((p) => p.thumb.startsWith('https://api.openverse.org/'))).toBe(true)
    expect(creditOf(o[1])).toBe('Jane Doe · CC BY-SA 4.0 · Wikimedia Commons')
    expect(creditOf(o[0])).toBe('Sam · CC BY 2.0 · Flickr')
  })

  it('removes repeats', () => {
    const o = parseOpenverse(ov)
    expect(rankPictures([...o, { ...o[0], id: 'dup' }]).map((p) => p.id)).toEqual(['ov:abc', 'ov:def'])
  })

  it('searches for the word, not the grammar around it', () => {
    expect(pictureQuery('to grasp')).toBe('grasp')
    expect(pictureQuery('Floating static route')).toBe('Floating static route')
    expect(pictureQuery('What does OSPF use to pick the best path?')).toBe('OSPF best path')
  })
})

describe('word forms for the dictionary', async () => {
  const { wordForms } = await import('./dictionary')
  it('tries the singular and the base form', () => {
    expect(wordForms('conjectures')).toContain('conjecture')
    expect(wordForms('studies')).toContain('study')
    expect(wordForms('grasped')).toContain('grasp')
    expect(wordForms('to grasp')).toEqual(['grasp'])
    expect(wordForms('class')).toEqual(['class'])
  })
})

describe('picture search problems', () => {
  it('says why a library gave nothing instead of hiding it', async () => {
    const { searchPictures } = await import('./pictures')
    const real = globalThis.fetch
    globalThis.fetch = (async () => new Response('blocked', { status: 403 })) as typeof fetch
    try {
      const r = await searchPictures({ query: 'router' })
      expect(r.pictures).toEqual([])
      expect(r.problems).toEqual(['Openverse refused the search (error 403, blocked)'])
    } finally { globalThis.fetch = real }
  })
})
