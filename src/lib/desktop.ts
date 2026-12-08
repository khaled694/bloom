import { useUI } from '../store/ui'

export const isDesktop = () => typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window

/**
 * Windows app only: Ctrl+Shift+B anywhere copies nothing itself — it reads what you last copied,
 * brings Bloom to the front and opens Quick add with that word.
 */
export async function setupDesktop() {
  if (!isDesktop()) return
  try {
    const [{ register, isRegistered }, { readText }, { getCurrentWindow }] = await Promise.all([
      import('@tauri-apps/plugin-global-shortcut'),
      import('@tauri-apps/plugin-clipboard-manager'),
      import('@tauri-apps/api/window'),
    ])
    const combo = 'CommandOrControl+Shift+B'
    if (await isRegistered(combo)) return
    await register(combo, async (event) => {
      if (event.state !== 'Pressed') return
      let text = ''
      try { text = (await readText())?.trim() ?? '' } catch { /* clipboard empty or not text */ }
      const win = getCurrentWindow()
      await win.unminimize().catch(() => {})
      await win.show().catch(() => {})
      await win.setFocus().catch(() => {})
      useUI.getState().open('quickAdd', { quickText: text.length < 60 && !text.includes('\n') ? text : '' })
    })
  } catch (e) {
    console.warn('Desktop features unavailable', e)
  }
}
