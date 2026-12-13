import type { Message, MomentKind } from '../types'
import { festivePreviewFromUrl, type FestivePreview } from './season'

/** Sender id the moment player shows as "everyone at Chat". */
export const SYSTEM_SENDER = 'system'

/** A celebration the app plays by itself (not sent by anyone). */
export function festiveMoment(
  kind: Extract<MomentKind, 'christmas' | 'newyear'>,
  opts: { live?: boolean } = {},
): Message {
  return {
    id: `festive-${kind}-${Date.now()}`,
    conversation: '',
    sender: SYSTEM_SENDER,
    type: 'moment',
    text: '',
    image: null,
    clientId: null,
    moment: {
      kind,
      text:
        kind === 'christmas'
          ? 'Wishing you love, warmth and joy this Christmas 🎄✨'
          : 'Wishing you a year full of love and happy moments 🥂',
      imageUrl: null,
      live: opts.live,
    },
    createdAt: new Date().toISOString(),
  }
}

/** "Today", or a pretend date when previewing with ?festive=… */
export function festiveNow(preview: FestivePreview = festivePreviewFromUrl(), real = new Date()): Date {
  const y = real.getFullYear()
  const nextYear = real.getMonth() === 11 ? y + 1 : y
  if (preview === 'christmas') return new Date(y, 11, 25, 12)
  if (preview === 'newyear') return new Date(nextYear, 0, 1, 12)
  if (preview === 'countdown') return new Date(real.getMonth() === 11 ? y : y - 1, 11, 31, 23, 59)
  return real
}

/** Plays a celebration only once per year on this device. */
export function firstTimeThisYear(key: string, year: number): boolean {
  const flag = `chat_festive_${key}_${year}`
  try {
    if (localStorage.getItem(flag)) return false
    localStorage.setItem(flag, '1')
  } catch {
    // storage unavailable – play it
  }
  return true
}
