import { describe, expect, it } from 'vitest'
import { creditOf, parseCommons, parseOpenverse, parseWikipedia, pictureQuery, rankPictures } from './pictures'

const wiki = { query: { pages: {
  '2': { title: 'Router (computing)', index: 1, thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Router.jpg/400px-Router.jpg', width: 400, height: 300 }, pageimage: 'Router.jpg', fullurl: 'https://en.wikipedia.org/wiki/Router_(computing)' },
  '1': { title: 'Wireless router', index: 2 },
} } }

const commons = { query: { pages: {
  '9': { title: 'File:Cisco 1841.jpg', index: 1, imageinfo: [{ thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cc/Cisco_1841.jpg/400px-Cisco_1841.jpg', url: 'https://upload.wikimedia.org/wikipedia/commons/c/cc/Cisco_1841.jpg', descriptionurl: 'https://commons.wikimedia.org/wiki/File:Cisco_1841.jpg', extmetadata: { Artist: { value: '<a href="//x">Jane Doe</a>' }, LicenseShortName: { value: 'CC BY-SA 3.0' } } }] },
} } }

const openverse = { results: [
  { id: 'abc', title: 'Grasping hand', url: 'https://live.staticflickr.com/1/2.jpg', thumbnail: 'https://api.openverse.org/v1/images/abc/thumb/', creator: 'Sam', license: 'by', license_version: '2.0', foreign_landing_url: 'https://www.flickr.com/photos/x/1' },
  { id: 'def', url: 'https://example.org/p.jpg', license: 'pdm' },
] }

describe('picture search', () => {
  it('reads Wikipedia, Commons and Openverse answers', () => {
    const w = parseWikipedia(wiki)
    expect(w).toHaveLength(1)
    expect(w[0].large).toContain('/960px-Router.jpg') // a standard Wikimedia width
    const c = parseCommons(commons)
    expect(c[0]).toMatchObject({ title: 'Cisco 1841', author: 'Jane Doe', license: 'CC BY-SA 3.0' })
    expect(creditOf(c[0])).toBe('Jane Doe · CC BY-SA 3.0 · Wikimedia Commons')
    const o = parseOpenverse(openverse)
    expect(o.map((p) => p.license)).toEqual(['CC BY 2.0', 'Public domain'])
  })

  it('ranks the article picture first, mixes the rest and removes repeats', () => {
    const w = parseWikipedia(wiki)
    const c = parseCommons(commons)
    const o = parseOpenverse(openverse)
    const ranked = rankPictures([w, [...c, { ...c[0], id: 'dup' }], o])
    expect(ranked.map((p) => p.provider)).toEqual(['Wikipedia', 'Wikimedia Commons', 'Openverse', 'Openverse'])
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
      expect(r.problems).toEqual([
        'Wikipedia refused the search (error 403, blocked)',
        'Wikimedia Commons refused the search (error 403, blocked)',
        'Openverse refused the search (error 403, blocked)',
      ])
    } finally { globalThis.fetch = real }
  })
})
