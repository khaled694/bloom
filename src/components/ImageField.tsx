import { useRef, useState } from 'react'
import { ImagePlus, Trash2 } from 'lucide-react'
import { imageFromTransfer, imageToDataUrl } from '../lib/images'
import { notify } from '../store/ui'

/** Picture picker: drop, paste (Ctrl V while focused) or browse. Value is a data URL. */
export function ImageField({ label, value, onChange }: { label: string; value?: string; onChange: (v: string | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const take = async (file: File | null | undefined) => {
    if (!file) return
    try { onChange(await imageToDataUrl(file)) } catch (e) { notify((e as Error).message) }
  }
  return (
    <div className="field">
      <span>{label}</span>
      {value ? (
        <div className="stack" style={{ gap: 8 }}>
          <img className="thumb" src={value} alt={`${label} preview`} />
          <div className="row">
            <button type="button" className="ghost" onClick={() => input.current?.click()}><ImagePlus size={16} />Replace</button>
            <button type="button" className="ghost danger" onClick={() => onChange(undefined)}><Trash2 size={16} />Remove</button>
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
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}
