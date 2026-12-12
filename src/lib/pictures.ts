/**
 * Picture search for cards, through Openverse (free, no account or key).
 * Openverse indexes hundreds of millions of openly licensed images from Wikimedia Commons, Flickr,
 * museums and more, and serves them from its own thumbnail server.
 *
 * Why not ask Wikipedia/Commons directly? Since 2026 Wikimedia's image server refuses most requests
 * from apps (HTTP 429/403), which showed up as broken pictures in Bloom. Openverse still includes
 * Wikimedia's pictures, so nothing is lost. Every picture keeps a credit line, as the licences require.
 */
import { imageToDataUrl } from './images'
import { httpFetch } from './net'

export type PictureKind = 'photo' | 'diagram'

export interface Picture {
  id: string
  provider: 'Openverse'
  /** Where the picture originally comes from, e.g. "Wikimedia Commons", "Flickr". */
  source?: string
  title: string
  thumb: string
  /** The version saved on the card. */
  large: string
  author?: string
  license?: string
  page?: string
}

export const creditOf = (p: Picture) => [p.author, p.license, p.source ?? p.provider].filter(Boolean).join(' · ')

const SOURCE_NAMES: Record<string, string> = {
  wikimedia: 'Wikimedia Commons', flickr: 'Flickr', nasa: 'NASA', smithsonian: 'Smithsonian', rawpixel: 'rawpixel',
  stocksnap: 'StockSnap', europeana: 'Europeana', met: 'The Met', nypl: 'NYPL', sciencemuseum: 'Science Museum',
}
const sourceName = (s?: string) => (s ? SOURCE_NAMES[s] ?? s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()) : undefined)

interface OpenverseResult {
  id: string
  title?: string
  url: string
  thumbnail?: string
  creator?: string
  license?: string
  license_version?: string
  foreign_landing_url?: string
  source?: string
}

export function parseOpenverse(data: { results?: OpenverseResult[] }): Picture[] {
  return (data.results ?? [])
    // Only Openverse's own thumbnails: the original hosts (like upload.wikimedia.org) may refuse apps.
    .filter((r) => r.thumbnail)
    .map((r) => ({
      id: `ov:${r.id}`,
      provider: 'Openverse' as const,
      source: sourceName(r.source),
      title: r.title || 'Untitled',
      thumb: r.thumbnail!,
      large: r.thumbnail!,
      author: r.creator || undefined,
      license: r.license ? `CC ${r.license.toUpperCase()}${r.license_version ? ' ' + r.license_version : ''}`.replace('CC PDM', 'Public domain').replace('CC CC0', 'CC0') : undefined,
      page: r.foreign_landing_url,
    }))
}

/** Drops repeats and keeps the best matches (Openverse already sorts by relevance). */
export function rankPictures(pictures: Picture[], limit = 12): Picture[] {
  const seen = new Set<string>()
  return pictures.filter((p) => !seen.has(p.thumb) && seen.add(p.thumb)).slice(0, limit)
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
  signal?: AbortSignal
}

export interface PictureResults {
  pictures: Picture[]
  /** Why nothing came back, e.g. "Openverse refused the search (error 429…)". */
  problems: string[]
}

export async function searchPictures({ query, kind = 'photo', signal }: PictureSearch): Promise<PictureResults> {
  const q = pictureQuery(query)
  const problems: string[] = []
  if (!q) return { pictures: [], problems }
  // Photos: real photographs. Diagrams: drawings and illustrations (where most diagrams are filed).
  const params = new URLSearchParams({ q, page_size: '12', mature: 'false', category: kind === 'diagram' ? 'illustration' : 'photograph' })
  const data = await getJson<{ results: OpenverseResult[] }>('Openverse', 'https://api.openverse.org/v1/images/?' + params, problems, signal)
  return { pictures: rankPictures(data ? parseOpenverse(data) : []), problems }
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

