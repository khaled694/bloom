import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'light' | 'dark' | 'system'
export type Mode = 'focus' | 'balanced' | 'playful'
export type Motion = 'off' | 'subtle' | 'full'
export type Density = 'comfortable' | 'compact'
export type CaptureDestination = 'direct' | 'inbox'

export interface Settings {
  name: string
  theme: Theme
  mode: Mode
  motion: Motion
  density: Density
  readSize: number
  sprout: boolean
  achievements: boolean
  sound: boolean
  autoSpeak: boolean
  retention: number // 0.8–0.97
  newPerDay: number
  captureDeckId: string | null
  translateTo: string // '' = off, 'ar' = Arabic
  notionAutoSync: boolean // sync when Bloom opens and every 30 minutes
  set: (patch: Partial<Omit<Settings, 'set'>>) => void
}

export const useSettings = create<Settings>()(
  persist(
    (set) => ({
      name: '',
      theme: 'light',
      mode: 'balanced',
      motion: 'subtle',
      density: 'comfortable',
      readSize: 16,
      sprout: true,
      achievements: true,
      sound: false,
      autoSpeak: false,
      retention: 0.9,
      newPerDay: 20,
      captureDeckId: null,
      translateTo: 'ar',
      notionAutoSync: true,
      set: (patch) => set(patch),
    }),
    { name: 'bloom-settings' },
  ),
)

export function resolvedDark(theme: Theme): boolean {
  if (theme === 'system') return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
  return theme === 'dark'
}
