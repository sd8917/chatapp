import type { ImagePurpose, User } from './types'

const TOKEN_KEY = 'chat_token'

export const getToken = (): string | null =>
  typeof localStorage === 'undefined' ? null : localStorage.getItem(TOKEN_KEY)
export const setToken = (t: string | null): void => {
  if (typeof localStorage === 'undefined') return
  if (t) localStorage.setItem(TOKEN_KEY, t)
  else localStorage.removeItem(TOKEN_KEY)
}

export class ApiError extends Error {
  status: number
  /** the full error response, for errors that carry data (e.g. extra details on a conflict) */
  data: Record<string, unknown>
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message)
    this.status = status
    this.data = data
  }
}

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export async function api<T = unknown>(
  path: string,
  { method = 'GET', body }: { method?: HttpMethod; body?: unknown } = {},
): Promise<T> {
  const token = getToken()
  const res = await fetch('/api' + path, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data)
  return data as T
}

// Works on http:// LAN addresses too, where crypto.randomUUID is unavailable
export const uid = (): string =>
  globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`

/**
 * Shrinks big photos before upload (keeps GIFs untouched so they stay animated).
 * Returns { blob, width, height, contentType }.
 */
export interface PreparedImage {
  blob: Blob
  width: number
  height: number
  contentType: string
}

export async function prepareImage(file: File, maxSide = 1920): Promise<PreparedImage> {
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image()
      i.onload = () => resolve(i)
      i.onerror = () => reject(new Error('That file is not a readable image'))
      i.src = url
    })
    const { naturalWidth: w, naturalHeight: h } = img
    const scale = Math.min(1, maxSide / Math.max(w, h))
    if (file.type === 'image/gif' || (scale === 1 && file.size < 1.5 * 1024 * 1024)) {
      return { blob: file, width: w, height: h, contentType: file.type }
    }
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * scale)
    canvas.height = Math.round(h * scale)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not process image'))), type, 0.85),
    )
    return { blob, width: canvas.width, height: canvas.height, contentType: type }
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Uploads to S3 (or local storage) via a presigned form. Returns the storage key. */
export async function uploadImage(blob: Blob, contentType: string, purpose: ImagePurpose = 'message'): Promise<string> {
  const { key, url, fields } = await api<{ key: string; url: string; fields: Record<string, string> }>(
    '/uploads/presign',
    {
      method: 'POST',
      body: { contentType, size: blob.size, purpose },
    },
  )
  const form = new FormData()
  Object.entries(fields).forEach(([k, v]) => form.append(k, v))
  form.append('file', blob) // must be the last field for S3
  const res = await fetch(url, { method: 'POST', body: form })
  if (!res.ok) {
    const text = await res.text().catch(() => '')
    throw new Error(text.includes('EntityTooLarge') ? 'Image is too large' : `Upload failed (${res.status})`)
  }
  return key
}

export function formatTime(d: string | Date): string {
  return new Date(d).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

export function formatDay(d: string | Date): string {
  const date = new Date(d)
  const today = new Date()
  const yesterday = new Date(Date.now() - 864e5)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return date.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' })
}

export function formatListTime(d: string | Date | undefined | null): string {
  if (!d) return ''
  const date = new Date(d)
  if (date.toDateString() === new Date().toDateString()) return formatTime(d)
  if (Date.now() - date.getTime() < 6 * 864e5) return date.toLocaleDateString([], { weekday: 'short' })
  return date.toLocaleDateString([], { day: 'numeric', month: 'short' })
}

export function lastSeenText(user: User | null | undefined): string {
  if (!user) return ''
  if (user.online) return 'online'
  if (!user.lastSeenAt) return ''
  const d = new Date(user.lastSeenAt)
  const day = formatDay(d)
  return `last seen ${day === 'Today' ? 'today' : day === 'Yesterday' ? 'yesterday' : day} at ${formatTime(d)}`
}

export const displayName = (u: Partial<User> | null | undefined): string => u?.name || u?.phone || u?.email || 'Unknown'
