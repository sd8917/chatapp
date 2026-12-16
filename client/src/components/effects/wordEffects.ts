/**
 * Words that set off a full-screen effect when a message is sent or arrives,
 * e.g. "happy birthday" → balloons and confetti, "love you" → hearts.
 */

export type EffectKind = 'confetti' | 'hearts' | 'fireworks' | 'snow' | 'emoji'

export interface WordEffect {
  id: string
  kind: EffectKind
  /** emoji that float across the screen (kind 'emoji', or alongside confetti) */
  emoji?: string[]
  /** emoji rise from the bottom (balloons) instead of falling */
  rise?: boolean
}

interface Rule {
  /** matched against the lower-cased message */
  test: RegExp
  effect: WordEffect
}

// Order matters: the first matching rule wins.
const RULES: Rule[] = [
  {
    test: /\b(happy\s*b(irth)?day|happy\s+bday|janam\s*din\s+mubarak|many\s+happy\s+returns)\b|^hbd\b/,
    effect: { id: 'birthday', kind: 'confetti', emoji: ['🎈', '🎈', '🎂', '🎈'], rise: true },
  },
  { test: /\bhappy\s+new\s+year\b|\bhny\b/, effect: { id: 'newyear', kind: 'fireworks' } },
  { test: /\bmerry\s+(christmas|xmas)\b/, effect: { id: 'christmas', kind: 'snow' } },
  {
    test: /\b(congrat(s|ulations)?|well\s+done|proud\s+of\s+you|badhai\s+ho)\b|🎉|🥳/,
    effect: { id: 'congrats', kind: 'confetti' },
  },
  {
    test: /\b(i\s+)?(love|luv)\s+(you|u|ya)\b|\bmiss(ing)?\s+(you|u)\b|\bily\b|❤️|😍|🥰|💕|\b(pyaar|i\s+love\s+u)\b/,
    effect: { id: 'love', kind: 'hearts' },
  },
  {
    test: /\bgood\s*night\b|^gn\b|\bsweet\s+dreams\b/,
    effect: { id: 'night', kind: 'emoji', emoji: ['🌙', '⭐', '✨', '⭐'] },
  },
  { test: /\bgood\s*morning\b|^gm\b/, effect: { id: 'morning', kind: 'emoji', emoji: ['☀️', '🌼', '🌤️'] } },
  { test: /\b(ha){2,}h?\b|\b(lol|lmao|rofl)\b|😂|🤣/, effect: { id: 'laugh', kind: 'emoji', emoji: ['😂', '🤣'] } },
  { test: /\b(kiss(es)?|muah+)\b|😘|💋/, effect: { id: 'kiss', kind: 'emoji', emoji: ['😘', '💋'] } },
  { test: /\b(hugs?)\b|🤗/, effect: { id: 'hug', kind: 'emoji', emoji: ['🤗', '💛'] } },
  { test: /\bcheers\b|🥂|🍻/, effect: { id: 'cheers', kind: 'emoji', emoji: ['🥂', '🍻'] } },
  { test: /\bpizza\b|🍕/, effect: { id: 'pizza', kind: 'emoji', emoji: ['🍕'] } },
  { test: /\bparty\b/, effect: { id: 'party', kind: 'confetti' } },
]

/** The effect a message's text sets off, or null. */
export function effectForText(text: string): WordEffect | null {
  const t = text.toLowerCase().trim()
  if (!t || t.length > 500) return null
  return RULES.find((r) => r.test.test(t))?.effect ?? null
}
