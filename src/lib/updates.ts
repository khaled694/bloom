import { isDesktop } from './desktop'

declare const __APP_VERSION__: string
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0'
export const REPO = 'khaled694/bloom'
export const RELEASES_URL = `https://github.com/${REPO}/releases/latest`

export interface UpdateInfo {
  version: string
  url: string // direct installer download, or the release page
  page: string
  notes: string
}

/** -1 if a < b, 0 if equal, 1 if a > b ("0.10.0" > "0.9.3"). */
export function compareVersions(a: string, b: string): number {
  const pa = a.replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0)
  const pb = b.replace(/^v/, '').split(/[.-]/).map((x) => parseInt(x, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d) return d > 0 ? 1 : -1
  }
  return 0
}

/** Asks GitHub for the newest published release. Returns null when Bloom is up to date or offline. */
export async function checkForUpdate(current = APP_VERSION): Promise<UpdateInfo | null> {
  try {
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } })
    if (!res.ok) return null
    const rel = (await res.json()) as { tag_name: string; html_url: string; body?: string; assets?: { name: string; browser_download_url: string }[] }
    if (compareVersions(rel.tag_name, current) <= 0) return null
    const setup = rel.assets?.find((a) => /setup\.exe$/i.test(a.name)) ?? rel.assets?.find((a) => /\.msi$/i.test(a.name))
    return { version: rel.tag_name.replace(/^v/, ''), url: setup?.browser_download_url ?? rel.html_url, page: rel.html_url, notes: rel.body ?? '' }
  } catch {
    return null
  }
}

/** Opens a link in the user's browser (desktop app) or a new tab (web). */
export async function openExternal(url: string) {
  if (isDesktop()) {
    try {
      const { openUrl } = await import('@tauri-apps/plugin-opener')
      await openUrl(url)
      return
    } catch { /* fall through */ }
  }
  window.open(url, '_blank', 'noopener')
}

const KEY = 'bloom-update-check'
/** Checks at most once a day, desktop only. */
export async function dailyUpdateCheck(): Promise<UpdateInfo | null> {
  if (!isDesktop()) return null
  try {
    const last = Number(localStorage.getItem(KEY) || 0)
    if (Date.now() - last < 20 * 3_600_000) return null
    localStorage.setItem(KEY, String(Date.now()))
  } catch { /* storage unavailable */ }
  return checkForUpdate()
}
