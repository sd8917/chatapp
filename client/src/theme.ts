export type ThemeMode = 'system' | 'light' | 'dark'
export type ThemeAccent = 'mint' | 'ocean' | 'rose' | 'violet' | 'sunset'

export interface ThemeSettings {
  mode: ThemeMode
  accent: ThemeAccent
}

export const DEFAULT_THEME: ThemeSettings = { mode: 'system', accent: 'mint' }

export const THEME_MODES: Array<{ id: ThemeMode; label: string }> = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
]

/** `swatch` is what the picker shows; the real colours live in themes.css. */
export const THEME_ACCENTS: Array<{ id: ThemeAccent; label: string; swatch: string; bubble: string }> = [
  { id: 'mint', label: 'Mint', swatch: '#2a8f6c', bubble: '#d9f5e6' },
  { id: 'ocean', label: 'Ocean', swatch: '#2a66cc', bubble: '#dbe8fd' },
  { id: 'rose', label: 'Rose', swatch: '#c73e66', bubble: '#fbdde7' },
  { id: 'violet', label: 'Violet', swatch: '#6a4fd0', bubble: '#e6e0fb' },
  { id: 'sunset', label: 'Sunset', swatch: '#b45f14', bubble: '#fde4cc' },
]

const STORAGE_KEY = 'chat_theme'
const isMode = (v: unknown): v is ThemeMode => THEME_MODES.some((m) => m.id === v)
const isAccent = (v: unknown): v is ThemeAccent => THEME_ACCENTS.some((a) => a.id === v)

/** Accepts anything (server data, localStorage) and returns valid settings. */
export function normalizeTheme(raw: unknown): ThemeSettings {
  const r = (raw ?? {}) as Partial<Record<keyof ThemeSettings, unknown>>
  return {
    mode: isMode(r.mode) ? r.mode : DEFAULT_THEME.mode,
    accent: isAccent(r.accent) ? r.accent : DEFAULT_THEME.accent,
  }
}

export function loadStoredTheme(): ThemeSettings {
  try {
    return normalizeTheme(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return DEFAULT_THEME
  }
}

export function storeTheme(theme: ThemeSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(theme))
  } catch {
    // private mode / storage full – the theme still applies for this visit
  }
}

const systemPrefersDark = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-color-scheme: dark)').matches

export const resolveMode = (mode: ThemeMode): 'light' | 'dark' =>
  mode === 'system' ? (systemPrefersDark() ? 'dark' : 'light') : mode

/** Writes the theme onto <html> (and the mobile browser bar colour). */
export function applyTheme(theme: ThemeSettings, { animate = false } = {}): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (animate) {
    root.classList.add('theme-transition')
    window.setTimeout(() => root.classList.remove('theme-transition'), 300)
  }
  root.dataset.theme = resolveMode(theme.mode)
  root.dataset.accent = theme.accent
  const accent = getComputedStyle(root).getPropertyValue('--accent').trim()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', accent || '#2A8F6C')
}

/** Calls `onChange` when the operating system switches between light and dark. */
export function watchSystemMode(onChange: () => void): () => void {
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)')
  if (!mq) return () => {}
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}
