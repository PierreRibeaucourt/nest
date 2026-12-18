import { describe, expect, it } from 'vitest'
import { inMinutes } from './dates'

describe('inMinutes', () => {
  it('arrondit aux 5 minutes du dessus', () => {
    expect(inMinutes(60, new Date(2026, 11, 18, 14, 32, 40))).toEqual({ date: '2026-12-18', time: '15:35' })
    expect(inMinutes(30, new Date(2026, 11, 18, 14, 30, 0))).toEqual({ date: '2026-12-18', time: '15:00' })
  })
  it("passe l'heure et minuit", () => {
    expect(inMinutes(30, new Date(2026, 11, 18, 9, 57))).toEqual({ date: '2026-12-18', time: '10:30' })
    expect(inMinutes(120, new Date(2026, 11, 18, 23, 1))).toEqual({ date: '2026-12-19', time: '01:05' })
  })
})
