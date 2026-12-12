import { isDesktop } from './desktop'

/**
 * fetch() that works for sites which don't allow browser requests (like Notion's API).
 * In the Windows app the request is made by Rust (Tauri's HTTP plugin), so CORS doesn't apply.
 * In the browser it falls back to the normal fetch.
 */
export async function httpFetch(url: string, init?: RequestInit): Promise<Response> {
  if (isDesktop()) {
    const { fetch } = await import('@tauri-apps/plugin-http')
    return fetch(url, init)
  }
  return fetch(url, init)
}

/** Secrets live in Windows Credential Manager (desktop only). */
export const secrets = {
  async get(name: 'notion'): Promise<string | null> {
    if (!isDesktop()) return null
    const { invoke } = await import('@tauri-apps/api/core')
    return invoke<string | null>('secret_get', { name })
  },
  async set(name: 'notion', value: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('secret_set', { name, value })
  },
  async remove(name: 'notion'): Promise<void> {
    if (!isDesktop()) return
    const { invoke } = await import('@tauri-apps/api/core')
    await invoke('secret_delete', { name })
  },
}
