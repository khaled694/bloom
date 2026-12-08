import { create } from 'zustand'

export type Overlay = null | 'search' | 'create' | 'newDeck' | 'quickAdd' | 'sprout'

interface UIState {
  overlay: Overlay
  quickText: string
  sproutContext: { front: string; back: string; example?: string } | null
  toast: string | null
  open: (o: Overlay, extra?: Partial<Pick<UIState, 'quickText' | 'sproutContext'>>) => void
  close: () => void
  notify: (msg: string) => void
}

let timer: ReturnType<typeof setTimeout> | undefined

export const useUI = create<UIState>()((set) => ({
  overlay: null,
  quickText: '',
  sproutContext: null,
  toast: null,
  open: (overlay, extra) => set({ overlay, ...extra }),
  close: () => set({ overlay: null }),
  notify: (toast) => {
    clearTimeout(timer)
    set({ toast })
    timer = setTimeout(() => set({ toast: null }), 2400)
  },
}))

export const notify = (msg: string) => useUI.getState().notify(msg)
