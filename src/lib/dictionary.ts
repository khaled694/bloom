export interface WordInfo {
  word: string
  meaning: string
  partOfSpeech?: string
  phonetic?: string
  example?: string
  translation?: string
  found: boolean
}

interface DictEntry {
  word: string
  phonetic?: string
  phonetics?: { text?: string }[]
  meanings?: { partOfSpeech?: string; definitions?: { definition: string; example?: string }[] }[]
}

/** Splits "candid - honest, direct" into word and the meaning the user typed. */
export function parseLine(line: string): { word: string; meaning?: string } | null {
  const clean = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()
  if (!clean) return null
  const m = clean.match(/^(.+?)\s+(?:-|–|—|:|=)\s+(.+)$/) ?? clean.match(/^(.+?)\t(.+)$/)
  if (m) return { word: m[1].trim(), meaning: m[2].trim() }
  return { word: clean }
}

export function parseList(text: string): { word: string; meaning?: string }[] {
  const seen = new Set<string>()
  const out: { word: string; meaning?: string }[] = []
  for (const line of text.split(/\r?\n/)) {
    const p = parseLine(line)
    if (!p) continue
    const k = p.word.toLowerCase()
    if (seen.has(k)) continue
    seen.add(k)
    out.push(p)
  }
  return out
}

/** Looks a word up in the free Dictionary API (English). Needs internet; returns found:false otherwise. */
export async function lookupEnglish(word: string, signal?: AbortSignal): Promise<WordInfo> {
  const base = word.replace(/^to\s+/i, '').trim()
  try {
    const res = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(base)}`, { signal })
    if (!res.ok) return { word, meaning: '', found: false }
    const data = (await res.json()) as DictEntry[]
    const entry = data[0]
    const meaningBlock = entry?.meanings?.find((m) => m.definitions?.length)
    const def = meaningBlock?.definitions?.find((d) => d.example) ?? meaningBlock?.definitions?.[0]
    const exampleDef = entry?.meanings?.flatMap((m) => m.definitions ?? []).find((d) => d.example)
    return {
      word,
      meaning: def?.definition ?? '',
      partOfSpeech: meaningBlock?.partOfSpeech,
      phonetic: entry?.phonetic ?? entry?.phonetics?.find((p) => p.text)?.text,
      example: def?.example ?? exampleDef?.example,
      found: !!def,
    }
  } catch {
    return { word, meaning: '', found: false }
  }
}

/** Optional translation through the free MyMemory API. Returns '' when unavailable. */
export async function translate(text: string, to: string, signal?: AbortSignal): Promise<string> {
  if (!to) return ''
  try {
    const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${to}`, { signal })
    if (!res.ok) return ''
    const data = (await res.json()) as { responseData?: { translatedText?: string } }
    const t = data.responseData?.translatedText ?? ''
    return t.toLowerCase() === text.toLowerCase() ? '' : t
  } catch {
    return ''
  }
}

export async function lookupWithTranslation(word: string, to: string, signal?: AbortSignal): Promise<WordInfo> {
  const [info, tr] = await Promise.all([lookupEnglish(word, signal), translate(word.replace(/^to\s+/i, ''), to, signal)])
  return { ...info, translation: tr || undefined }
}

/** Builds the back of a vocabulary card from looked-up info. */
export function backFromInfo(info: WordInfo, userMeaning?: string): string {
  const parts: string[] = []
  const head = [info.partOfSpeech, info.phonetic].filter(Boolean).join(' · ')
  parts.push(userMeaning || info.meaning || '')
  if (head) parts.push(head)
  if (info.translation) parts.push(info.translation)
  return parts.filter(Boolean).join('\n')
}
