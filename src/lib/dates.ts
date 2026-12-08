export const DAY = 86_400_000

/** Local midnight for a timestamp. Study "days" start at 4 am so late-night sessions count for the evening. */
export function dayStart(t = Date.now(), hour = 4): number {
  const d = new Date(t)
  if (d.getHours() < hour) d.setDate(d.getDate() - 1)
  d.setHours(hour, 0, 0, 0)
  return d.getTime()
}

export function endOfStudyDay(t = Date.now()): number {
  return dayStart(t) + DAY
}

export function isoDate(t: number | Date = Date.now()): string {
  const d = new Date(t)
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function daysUntil(iso: string, now = Date.now()): number {
  const [y, m, d] = iso.split('-').map(Number)
  const target = new Date(y, m - 1, d).getTime()
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  return Math.round((target - today.getTime()) / DAY)
}

export const weekdayShort = (t: number) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short' })
export const longDate = (t: number | Date = Date.now()) =>
  new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
export const shortDate = (t: number | Date) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })

export function formatDuration(ms: number): string {
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  const h = Math.floor(m / 60)
  return `${h}h ${m % 60}m`
}
