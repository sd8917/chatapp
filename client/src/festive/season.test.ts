import { describe, expect, it } from 'vitest'
import { greetingFor, isChristmasDay, isNewYearsDay, isNewYearsEve, newYearFor, nextMidnight, seasonFor } from './season'
import { festiveNow } from './celebrations'

const d = (y: number, m: number, day: number, h = 12) => new Date(y, m - 1, day, h)

describe('festive season', () => {
  it('knows which season it is', () => {
    expect(seasonFor(d(2026, 11, 30))).toBeNull()
    expect(seasonFor(d(2026, 12, 1))).toBe('christmas')
    expect(seasonFor(d(2026, 12, 25))).toBe('christmas')
    expect(seasonFor(d(2026, 12, 31))).toBe('newyear')
    expect(seasonFor(d(2027, 1, 6))).toBe('newyear')
    expect(seasonFor(d(2027, 1, 7))).toBeNull()
  })

  it('celebrates next year in December and this year in January', () => {
    expect(newYearFor(d(2026, 12, 31, 23))).toBe(2027)
    expect(newYearFor(d(2027, 1, 1, 0))).toBe(2027)
    expect(nextMidnight(d(2026, 12, 31, 23)).getTime()).toBe(new Date(2027, 0, 1).getTime())
  })

  it('spots the special days', () => {
    expect(isChristmasDay(d(2026, 12, 25))).toBe(true)
    expect(isChristmasDay(d(2026, 12, 23))).toBe(false)
    expect(isNewYearsEve(d(2026, 12, 31))).toBe(true)
    expect(isNewYearsDay(d(2027, 1, 2))).toBe(true)
    expect(isNewYearsDay(d(2027, 1, 3))).toBe(false)
  })

  it('writes a greeting for each part of the season', () => {
    expect(greetingFor(d(2026, 12, 14), 'Sudhanshu Raj')?.text).toContain('11 days to Christmas')
    expect(greetingFor(d(2026, 12, 24), 'Sudhanshu Raj')?.title).toBe('Merry Christmas, Sudhanshu!')
    expect(greetingFor(d(2026, 12, 31))?.text).toContain('2027')
    expect(greetingFor(d(2027, 1, 1), 'Asha')?.title).toBe('Happy New Year, Asha!')
    expect(greetingFor(d(2027, 3, 1))).toBeNull()
  })

  it('previews pretend dates', () => {
    const real = d(2026, 12, 14)
    expect(festiveNow('christmas', real).getDate()).toBe(25)
    expect(festiveNow('newyear', real).getFullYear()).toBe(2027)
    expect(isNewYearsEve(festiveNow('countdown', real))).toBe(true)
    expect(festiveNow(null, real)).toBe(real)
  })
})
