import type { Subject } from '../db/types'

/** Languages Bloom can read aloud, as BCP-47 tags. '' = don't read this subject aloud. */
export const LANGUAGES: [string, string][] = [
  ['', 'No pronunciation'],
  ['en-GB', 'English (UK)'],
  ['en-US', 'English (US)'],
  ['pl-PL', 'Polish'],
  ['de-DE', 'German'],
  ['ar-SA', 'Arabic'],
  ['fr-FR', 'French'],
  ['es-ES', 'Spanish'],
]

/** The subject's chosen language, or a guess from its name for subjects made before the setting existed. */
export function subjectLang(s?: Pick<Subject, 'name' | 'lang'>): string {
  if (!s) return ''
  if (s.lang !== undefined) return s.lang
  const n = s.name.toLowerCase()
  if (/english|vocab/.test(n)) return 'en-GB'
  if (/polish|polski/.test(n)) return 'pl-PL'
  if (/german|deutsch/.test(n)) return 'de-DE'
  if (/arabic|عرب/.test(n)) return 'ar-SA'
  if (/french/.test(n)) return 'fr-FR'
  if (/spanish/.test(n)) return 'es-ES'
  return ''
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices()
  const base = lang.split('-')[0]
  return (
    voices.find((v) => v.lang === lang && /natural|online|neural/i.test(v.name)) ??
    voices.find((v) => v.lang === lang) ??
    voices.find((v) => v.lang.startsWith(base))
  )
}

export function hasVoiceFor(lang: string): boolean {
  if (!canSpeak() || !lang) return false
  const voices = window.speechSynthesis.getVoices()
  return voices.length === 0 || !!pickVoice(lang) // voices load late on some systems: assume yes until known
}

/** Reads text aloud. `slow` is for careful listening; `spell` reads it letter by letter. */
export function speak(text: string, lang: string, opts: { slow?: boolean; spell?: boolean } = {}) {
  if (!canSpeak() || !text.trim() || !lang) return
  const synth = window.speechSynthesis
  synth.cancel()
  const clean = text.replace(/\s*\(.*?\)\s*/g, ' ').split('\n')[0].trim()
  const say = opts.spell ? spellOut(clean) : clean
  const u = new SpeechSynthesisUtterance(say)
  u.lang = lang
  const v = pickVoice(lang)
  if (v) u.voice = v
  u.rate = opts.spell ? 0.7 : opts.slow ? 0.6 : 0.95
  synth.speak(u)
}

/** "to put up" → "t, o. p, u, t. u, p" so a voice reads each letter, pausing between words. */
export function spellOut(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => [...w.replace(/[^\p{L}\p{N}'-]/gu, '')].join(', '))
    .join('. ')
}

// Some browsers load voices asynchronously; touching the list early warms it up.
if (canSpeak()) {
  window.speechSynthesis.getVoices()
  window.speechSynthesis.addEventListener?.('voiceschanged', () => window.speechSynthesis.getVoices())
}
