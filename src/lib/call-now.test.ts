import { describe, expect, it } from 'vitest'
import { parseCallNowStatus, showFor, tapBody } from './call-now'

const NOW = Date.parse('2026-12-11T14:00:00Z')

describe('call now', () => {
  it('reads the status only with a boolean open', () => {
    expect(parseCallNowStatus({ open: true, closes_at: '2026-12-11T17:00:00.000Z' })).toEqual({
      open: true,
      closesAt: Date.parse('2026-12-11T17:00:00Z'),
    })
    expect(parseCallNowStatus({ open: 'yes' })).toBeNull()
    expect(parseCallNowStatus(null)).toBeNull()
    expect(parseCallNowStatus({ open: false, closes_at: null })).toEqual({
      open: false,
      closesAt: null,
    })
  })

  it('shows until closing time, never when closed or already past it', () => {
    expect(showFor({ open: true, closesAt: NOW + 60_000 }, NOW)).toBe(60_000)
    expect(showFor({ open: true, closesAt: NOW - 1 }, NOW)).toBeNull()
    expect(showFor({ open: false, closesAt: null }, NOW)).toBeNull()
    expect(showFor(null, NOW)).toBeNull()
    expect(showFor({ open: true, closesAt: null }, NOW)).toBe(Number.POSITIVE_INFINITY)
  })

  it('counts a tap with the path and the campaign tags only', () => {
    expect(tapBody('/', '?utm_source=instagram&utm_campaign=spring&fbclid=x')).toEqual({
      action: 'tap',
      path: '/',
      utm: { source: 'instagram', medium: null, campaign: 'spring', content: null, term: null },
    })
  })
})
