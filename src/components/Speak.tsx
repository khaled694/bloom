import { Volume2 } from 'lucide-react'
import { canSpeak, speak } from '../lib/speech'

/** Speaker button. Renders nothing when the subject has no language or the device can't speak. */
export function SpeakButton({ text, lang, label, slow, spell, small, children }: { text: string; lang: string; label?: string; slow?: boolean; spell?: boolean; small?: boolean; children?: React.ReactNode }) {
  if (!lang || !canSpeak()) return null
  return (
    <button
      type="button"
      className={children ? 'ghost' : 'iconbtn'}
      aria-label={label ?? `Hear “${text}”`}
      title={label ?? 'Hear it'}
      onClick={(e) => { e.stopPropagation(); speak(text, lang, { slow, spell }) }}
      onPointerDown={(e) => e.stopPropagation()}
      style={small ? { padding: 6 } : undefined}
    >
      <Volume2 size={small ? 15 : 18} aria-hidden />{children}
    </button>
  )
}
