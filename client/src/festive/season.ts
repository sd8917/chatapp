/**
 * Festive season rules (everyone's own local time):
 *   1–30 December   → Christmas season: snowfall + greeting; the Christmas scene plays once on the 25th
 *   31 December     → New Year's Eve: countdown to midnight, then fireworks
 *   1–6 January     → New Year: greeting; the New Year scene plays once on the 1st or 2nd
 *
 * For previewing outside the season, add ?festive=christmas | newyear | countdown to the URL.
 */
export type Season = 'christmas' | 'newyear' | null

export function seasonFor(date: Date): Season {
  const m = date.getMonth() // 0 = January
  const d = date.getDate()
  if (m === 11 && d === 31) return 'newyear'
  if (m === 0 && d <= 6) return 'newyear'
  if (m === 11) return 'christmas'
  return null
}

/** The year being celebrated: in December that's next year. */
export const newYearFor = (date: Date) => (date.getMonth() === 11 ? date.getFullYear() + 1 : date.getFullYear())

export const isChristmasDay = (date: Date) => date.getMonth() === 11 && (date.getDate() === 25 || date.getDate() === 24)
export const isNewYearsDay = (date: Date) => date.getMonth() === 0 && date.getDate() <= 2
export const isNewYearsEve = (date: Date) => date.getMonth() === 11 && date.getDate() === 31

/** Local midnight that starts the next year. */
export const nextMidnight = (date: Date) => new Date(newYearFor(date), 0, 1, 0, 0, 0, 0)

/** Greeting shown in the chat list during the season. */
export function greetingFor(date: Date, name?: string): { icon: string; title: string; text: string } | null {
  const who = name ? `, ${name.split(' ')[0]}` : ''
  const year = newYearFor(date)
  if (isNewYearsEve(date)) {
    return {
      icon: '🎆',
      title: "New Year's Eve!",
      text: `Keep the app open at midnight for the countdown to ${year} 🥂`,
    }
  }
  if (date.getMonth() === 0 && date.getDate() <= 6) {
    return {
      icon: '🎆',
      title: `Happy New Year${who}!`,
      text: `Wishing you a wonderful ${year}. Send someone a New Year moment ✨`,
    }
  }
  if (isChristmasDay(date)) {
    return {
      icon: '🎄',
      title: `Merry Christmas${who}!`,
      text: 'Send someone special a Christmas moment with ✨ in any chat',
    }
  }
  if (date.getMonth() === 11) {
    const days = 25 - date.getDate()
    return days > 0
      ? {
          icon: '🎄',
          title: 'Season’s greetings!',
          text: `${days} day${days === 1 ? '' : 's'} to Christmas. Send a festive moment with ✨`,
        }
      : { icon: '❄️', title: 'Happy holidays!', text: `The countdown to ${year} is almost here 🥂` }
  }
  return null
}

export type FestivePreview = 'christmas' | 'newyear' | 'countdown' | null

export function festivePreviewFromUrl(
  search = typeof window === 'undefined' ? '' : window.location.search,
): FestivePreview {
  const v = new URLSearchParams(search).get('festive')
  return v === 'christmas' || v === 'newyear' || v === 'countdown' ? v : null
}
