import { describe, expect, it } from 'vitest'
import { effectForText } from './wordEffects'

const id = (text: string) => effectForText(text)?.id ?? null

describe('effects from words', () => {
  it('finds the phrases people actually type', () => {
    expect(id('Happy birthday Asha!!')).toBe('birthday')
    expect(id('happy bday')).toBe('birthday')
    expect(id('HBD bro')).toBe('birthday')
    expect(id('Congrats on the new job')).toBe('congrats')
    expect(id('i love you')).toBe('love')
    expect(id('love u ❤️')).toBe('love')
    expect(id('miss you so much')).toBe('love')
    expect(id('Happy New Year 2027 🎆')).toBe('newyear')
    expect(id('Merry Christmas!')).toBe('christmas')
    expect(id('good night 😴')).toBe('night')
    expect(id('gn')).toBe('night')
    expect(id('Good morning sunshine')).toBe('morning')
    expect(id('hahaha')).toBe('laugh')
    expect(id('lol that was funny')).toBe('laugh')
    expect(id('😂😂')).toBe('laugh')
  })

  it('ignores lookalike words', () => {
    expect(id('I love pizza')).toBe('pizza') // "love" alone is not "love you"
    expect(id('lollipop')).toBeNull()
    expect(id('the party was cancelled, congratsless')).toBe('party')
    expect(id('gnome')).toBeNull()
    expect(id('ha')).toBeNull()
    expect(id('see you tomorrow')).toBeNull()
    expect(id('')).toBeNull()
  })

  it('birthday wins over other words in the same message', () => {
    expect(id('Happy birthday, love you!')).toBe('birthday')
  })
})
