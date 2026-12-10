import { describe, expect, it } from 'vitest'
import { sharedScale, whyHeading } from './comparison'

describe('the shared scale', () => {
  it('covers both ranges with a quarter of their spread on each side', () => {
    // 9,000 to 13,500: spread 4,500, margin 1,125, scale 7,875 to 14,625 (6,750 wide).
    const s = sharedScale({ low: 9500, high: 13500 }, { low: 9000, high: 13000 })
    expect(s.industry).toEqual({ left: 24.1, width: 59.3 })
    expect(s.q3).toEqual({ left: 16.7, width: 59.3 })
    // Both bars sit inside the track, with the margin left and right.
    expect(s.q3.left).toBeGreaterThan(0)
    expect(s.industry.left + s.industry.width).toBeLessThan(100)
  })

  it('draws equal ranges as the same bar', () => {
    const s = sharedScale({ low: 9000, high: 13000 }, { low: 9000, high: 13000 })
    expect(s.industry).toEqual(s.q3)
  })
})

describe('the heading over the four items', () => {
  it('says how we keep the price down, unless the two ranges are the same', () => {
    const a = { low: 9500, high: 13500 }
    const b = { low: 9000, high: 13000 }
    expect(whyHeading([{ industry: a, q3: b }])).toBe('How we keep the price down')
    expect(whyHeading([{ industry: b, q3: b }])).toBe('How we run your job')
  })
})
