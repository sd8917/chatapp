import type { MomentKind } from '../../types'

export interface MomentInfo {
  kind: MomentKind
  icon: string
  title: string
  description: string
  defaultText: string
  /** background of the picker card and chat bubble */
  gradient: string
}

export const MOMENTS: MomentInfo[] = [
  {
    kind: 'rose',
    icon: '🌹',
    title: 'A rose for you',
    description: 'A rose is handed over, blooms, and petals fall',
    defaultText: 'A rose for the most beautiful person in my life 🌹',
    gradient: 'linear-gradient(135deg, #5c0a1e, #c8102e)',
  },
  {
    kind: 'letter',
    icon: '💌',
    title: 'Love letter',
    description: 'An envelope flies in and opens to your card',
    defaultText: 'I love you more than words can say 💌',
    gradient: 'linear-gradient(135deg, #ff8fab, #e8395c)',
  },
  {
    kind: 'ride',
    icon: '🚗',
    title: 'Love ride',
    description: 'A little car drives in at sunset with a heart balloon',
    defaultText: "Life's a beautiful ride with you 🚗💕",
    gradient: 'linear-gradient(135deg, #ff9a8b, #ff6a88 55%, #8e3b62)',
  },
  {
    kind: 'proposal',
    icon: '💍',
    title: 'Proposal',
    description: 'Starry night, a ring box opens… they answer Yes or No',
    defaultText: 'Will you be mine forever? 💍',
    gradient: 'linear-gradient(135deg, #0b1026, #3a1c5a)',
  },
  {
    kind: 'celebrate',
    icon: '🎉',
    title: 'Celebrate',
    description: 'Confetti and balloons for birthdays and anniversaries',
    defaultText: 'Happy Anniversary, my love! 🎉',
    gradient: 'linear-gradient(135deg, #2b1055, #7b2ff7 60%, #f107a3)',
  },
  {
    kind: 'christmas',
    icon: '🎄',
    title: 'Merry Christmas',
    description: 'Snowy night, the tree lights up and Santa flies by',
    defaultText: 'Wishing you a cosy, magical Christmas 🎄✨',
    gradient: 'linear-gradient(135deg, #0f2350, #1d6b36 60%, #c8102e)',
  },
  {
    kind: 'newyear',
    icon: '🎆',
    title: 'Happy New Year',
    description: '3-2-1 countdown, golden year and fireworks',
    defaultText: 'Here’s to us and an amazing year ahead 🥂',
    gradient: 'linear-gradient(135deg, #05061a, #2a1f5c 55%, #b8860b)',
  },
]

/** Only offered to accounts allowed to use AI (see AI_MOMENT_EMAILS on the server). */
export const AI_MOMENT: MomentInfo = {
  kind: 'custom',
  icon: '🪄',
  title: 'AI custom moment',
  description: 'Describe any scene and Gemini animates it just for them',
  defaultText: 'You are my favourite person in the whole world 💖',
  gradient: 'linear-gradient(135deg, #1a73e8, #8e24aa 55%, #e8395c)',
}

export const momentInfo = (kind: MomentKind | undefined) =>
  kind === 'custom' ? AI_MOMENT : (MOMENTS.find((m) => m.kind === kind) ?? MOMENTS[0])
