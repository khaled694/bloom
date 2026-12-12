import { useRef, useState } from 'react'
import { ImagePlus, Search, Trash2 } from 'lucide-react'
import { PictureSearchDialog } from './PictureSearch'
import { imageFromTransfer, imageToDataUrl } from '../lib/images'
import { notify } from '../store/ui'

/** Picture picker: drop, paste (Ctrl V while focused), browse, or search online for `searchFor`. Value is a data URL. */
export function ImageField({ label, value, onChange, searchFor, lang, credit, onCredit }: {
  label: string
  value?: string
  onChange: (v: string | undefined) => void
  /** The word to search pictures for. Leave out to hide online search. */
  searchFor?: string
  lang?: string
  credit?: string
  onCredit?: (credit: string | undefined) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [searching, setSearching] = useState(false)
  const set = (v: string | undefined, c?: string) => { onChange(v); onCredit?.(c) }
  const find = searchFor !== undefined && (
    <button type="button" className="ghost" onClick={() => setSearching(true)} disabled={!searchFor.trim()} title={searchFor.trim() ? undefined : 'Write the front of the card first'}>
      <Search size={16} aria-hidden />Find a picture
    </button>
  )
  const take = async (file: File | null | undefined) => {
    if (!file) return
    try { set(await imageToDataUrl(file)) } catch (e) { notify((e as Error).message) }
  }
  return (
    <div className="field">
      <span>{label}</span>
      {value ? (
        <div className="stack" style={{ gap: 8 }}>
          <img className="thumb" src={value} alt={`${label} preview`} />
          {credit && <span className="credit">Picture: {credit}</span>}
          <div className="row wrap">
            <button type="button" className="ghost" onClick={() => input.current?.click()}><ImagePlus size={16} />Replace</button>
            {find}
            <button type="button" className="ghost danger" onClick={() => set(undefined)}><Trash2 size={16} />Remove</button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={`dropzone${over ? ' over' : ''}`}
          onClick={() => input.current?.click()}
          onPaste={(e) => { const f = imageFromTransfer(e.clipboardData); if (f) { e.preventDefault(); take(f) } }}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); take(imageFromTransfer(e.dataTransfer)) }}
        >
          <ImagePlus size={26} color="var(--green-ink)" aria-hidden />
          <span><strong style={{ display: 'block', fontSize: 13 }}>Drop, paste (Ctrl V) or browse</strong><span className="small muted">JPG, PNG, GIF or WebP</span></span>
        </button>
      )}
      {!value && find && <div className="row">{find}</div>}
      {searching && searchFor && <PictureSearchDialog query={searchFor} lang={lang} onPick={(img, c) => set(img, c)} onClose={() => setSearching(false)} />}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}
