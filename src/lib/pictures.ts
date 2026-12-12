/**
 * Picture search for cards, using free services that need no account or key:
 *   Wikipedia   – the main picture of the article that best matches the word (great for things and concepts)
 *   Wikimedia Commons – photos, and drawings/diagrams when you ask for diagrams
 *   Openverse   – millions of openly licensed photos (good for everyday and abstract words)
 * Every picture keeps a credit line (author · licence · where it came from), as the licences require.
 */
import { imageToDataUrl } from './images'
import { httpFetch } from './net'

export type PictureKind = 'photo' | 'diagram'

export interface Picture {
  id: string
  provider: 'Wikipedia' | 'Wikimedia Commons' | 'Openverse'
  title: string
  thumb: string
  /** A larger version to save on the card. */
  large: string
  author?: string
  license?: string
  page?: string
}

export const creditOf = (p: Picture) => [p.author, p.license, p.provider].filter(Boolean).join(' · ')

const stripHtml = (s?: string) => (s ?? '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()

/**
 * Wikimedia only serves thumbnails in standard widths to outside apps; any other width is refused (HTTP 429/400).
 * https://www.mediawiki.org/wiki/Common_thumbnail_sizes
 */
export const WIKI_THUMB = 330
export const WIKI_LARGE = 960
export const wikiSize = (url: string, width: number) => url.replace(/\/(\d+)px-/, `/${width}px-`)

/* ---------- response parsers (pure, so they can be tested) ---------- */

interface WikiPages {
  query?: { pages?: Record<string, {
    title: string
    index?: number
    thumbnail?: { source: string; width: number; height: number }
    pageimage?: string
    fullurl?: string
    imageinfo?: { thumburl?: string; url: string; descriptionurl?: string; mime?: string; extmetadata?: Record<string, { value: string }> }[]
  }> }
}

const ordered = (data: WikiPages) => Object.values(data.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0))

/** Wikipedia search with page images → the articles' main pictures, best match first. */
export function parseWikipedia(data: WikiPages): Picture[] {
  return ordered(data)
    .filter((p) => p.thumbnail?.source)
    .map((p) => ({
      id: `wp:${p.title}`,
      provider: 'Wikipedia' as const,
      title: p.title,
      thumb: p.thumbnail!.source,
      large: wikiSize(p.thumbnail!.source, WIKI_LARGE),
      license: 'see source page',
      page: p.fullurl,
    }))
}

/** Commons file search with image info → pictures with author and licence. */
export function parseCommons(data: WikiPages): Picture[] {
  return ordered(data).flatMap((p) => {
    const info = p.imageinfo?.[0]
    if (!info?.thumburl) return []
    const meta = info.extmetadata ?? {}
    return [{
      id: `wc:${p.title}`,
      provider: 'Wikimedia Commons' as const,
      title: stripHtml(meta.ObjectName?.value) || p.title.replace(/^File:/, '').replace(/\.\w+$/, ''),
      thumb: info.thumburl,
      large: wikiSize(info.thumburl, WIKI_LARGE),
      author: stripHtml(meta.Artist?.value).slice(0, 80) || undefined,
      license: stripHtml(meta.LicenseShortName?.value) || undefined,
      page: info.descriptionurl,
    }]
  })
}

interface OpenverseResult {
  id: string
  title?: string
  url: string
  thumbnail?: string
  creator?: string
  license?: string
  license_version?: string
  foreign_landing_url?: string
}

export function parseOpenverse(data: { results?: OpenverseResult[] }): Picture[] {
  return (data.results ?? []).map((r) => ({
    id: `ov:${r.id}`,
    provider: 'Openverse' as const,
    title: r.title || 'Untitled',
    thumb: r.thumbnail || r.url,
    large: r.thumbnail || r.url,
    author: r.creator || undefined,
    license: r.license ? `CC ${r.license.toUpperCase()}${r.license_version ? ' ' + r.license_version : ''}`.replace('CC PDM', 'Public domain').replace('CC CC0', 'CC0') : undefined,
    page: r.foreign_landing_url,
  }))
}

/** Puts the best matches first and drops repeats: Wikipedia's article picture, then a mix of the others. */
export function rankPictures(groups: Picture[][], limit = 12): Picture[] {
  const seen = new Set<string>()
  const out: Picture[] = []
  const add = (p: Picture) => {
    const k = p.thumb.replace(/\/\d+px-/, '/')
    if (seen.has(k) || out.length >= limit) return
    seen.add(k)
    out.push(p)
  }
  const [first, ...rest] = groups
  first?.slice(0, 2).forEach(add)
  const longest = Math.max(0, ...rest.map((g) => g.length))
  for (let i = 0; i < longest; i++) for (const g of rest) if (g[i]) add(g[i])
  first?.slice(2).forEach(add)
  return out
}

const FILLER = new Set('what which who whom whose why how when where does do did is are was were be been can could should would will the a an of in on at to for from by with and or but use used uses using its it this that these those your my our their there here into than then about between difference explain define meaning mean means pick'.split(' '))

/** Picture searches work better on the key words: "to grasp" → "grasp", questions lose their filler words. */
export function pictureQuery(front: string): string {
  const words = front
    .replace(/^(to|a|an|the)\s+/i, '')
    .replace(/[?!.,;:()"“”]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
  const kept = words.length > 3 ? words.filter((w) => !FILLER.has(w.toLowerCase())) : words
  return (kept.length ? kept : words).slice(0, 4).join(' ')
}

/* ---------- searching ---------- */

/** Fetches JSON and, when it fails, says why in plain words (shown to you instead of a vague error). */
async function getJson<T>(name: string, url: string, problems: string[], signal?: AbortSignal): Promise<T | null> {
  try {
    const res = await httpFetch(url, { signal, headers: { Accept: 'application/json' } })
    if (!res.ok) {
      problems.push(`${name} refused the search (error ${res.status}${res.status === 403 ? ', blocked' : res.status === 429 ? ', too many requests: wait a minute' : ''})`)
      return null
    }
    return (await res.json()) as T
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError') problems.push(`${name} couldn’t be reached (${String((e as Error)?.message ?? e).slice(0, 120)})`)
    return null
  }
}

export interface PictureSearch {
  query: string
  kind?: PictureKind
  /** Two-letter language for Wikipedia, e.g. "en", "de", "pl". */
  lang?: string
  signal?: AbortSignal
}

export interface PictureResults {
  pictures: Picture[]
  /** Why a library gave nothing, e.g. "Wikipedia refused the search (error 403)". */
  problems: string[]
}

export async function searchPictures({ query, kind = 'photo', lang = 'en', signal }: PictureSearch): Promise<PictureResults> {
  const q = pictureQuery(query)
  const problems: string[] = []
  if (!q) return { pictures: [], problems }
  const wiki = `https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrsearch: kind === 'diagram' ? `${q} diagram` : q,
    gsrlimit: '4', prop: 'pageimages|info', piprop: 'thumbnail|name', pithumbsize: String(WIKI_THUMB), inprop: 'url',
  })
  const commons = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({
    action: 'query', format: 'json', origin: '*', generator: 'search', gsrnamespace: '6',
    gsrsearch: `${q} ${kind === 'diagram' ? 'filetype:drawing' : 'filetype:bitmap'}`, gsrlimit: '8',
    prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: String(WIKI_THUMB), iiextmetadatafilter: 'Artist|LicenseShortName|ObjectName',
  })
  const openverse = 'https://api.openverse.org/v1/images/?' + new URLSearchParams({ q, page_size: '8', mature: 'false' })

  const [w, c, o] = await Promise.all([
    getJson<WikiPages>('Wikipedia', wiki, problems, signal),
    getJson<WikiPages>('Wikimedia Commons', commons, problems, signal),
    kind === 'photo' ? getJson<{ results: OpenverseResult[] }>('Openverse', openverse, problems, signal) : Promise.resolve(null),
  ])
  return { pictures: rankPictures([w ? parseWikipedia(w) : [], c ? parseCommons(c) : [], o ? parseOpenverse(o) : []]), problems }
}

/** Downloads the picture and stores it inside the card, so it works offline. */
export async function downloadPicture(p: Picture): Promise<{ image: string; credit: string }> {
  let res = await httpFetch(p.large).catch(() => null)
  if (!res?.ok) res = await httpFetch(p.thumb)
  if (!res.ok) throw new Error(`Couldn’t download that picture (error ${res.status} from ${p.provider}).`)
  const blob = await res.blob()
  const typed = blob.type.startsWith('image/') ? blob : new Blob([blob], { type: 'image/jpeg' })
  return { image: await imageToDataUrl(typed, 900), credit: creditOf(p) }
}

/** Which Wikipedia to search: the language of the card's words ("pl-PL" → "pl"), English by default. */
export const wikiLang = (speechLang?: string) => (speechLang || 'en').slice(0, 2).toLowerCase()
