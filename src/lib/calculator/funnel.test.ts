import { describe, expect, it } from 'vitest'
import {
  cleanCalc,
  cleanPixelId,
  cleanProjectType,
  contextFrom,
  funnelBookingLink,
  funnelUrl,
  reasonOf,
} from './funnel'

const id = '6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b'
const tags = 'utm_source=q3website&utm_medium=referral&utm_content=calculator'

describe('the funnel addresses', () => {
  it('sends yes to the next-step page and no to not-yet with its reason', () => {
    expect(funnelUrl('yes', { calc: id, projectType: 'Bathroom' })).toBe(
      `/price-calculator/next-step/?calc=${id}&project_type=Bathroom`,
    )
    expect(funnelUrl('no', { calc: id, projectType: 'Whole home renovation' }, 'rent')).toBe(
      `/price-calculator/not-yet/?reason=rent&calc=${id}&project_type=Whole%20home%20renovation`,
    )
    expect(funnelUrl('yes', { calc: null, projectType: null })).toBe('/price-calculator/next-step/')
  })

  it('reads an unknown or missing reason as timing', () => {
    expect(reasonOf(null)).toBe('timing')
    expect(reasonOf('weather')).toBe('timing')
    expect(reasonOf('area')).toBe('area')
    expect(contextFrom('').reason).toBe('timing')
  })

  it('keeps only a real calculation id and a plain project type from the address', () => {
    expect(cleanCalc(id.toUpperCase())).toBe(id)
    expect(cleanCalc('abc')).toBeNull()
    expect(cleanProjectType('Something else')).toBe('Something else')
    expect(cleanProjectType('<script>')).toBeNull()
    expect(contextFrom(`?calc=${id}&project_type=Bathroom&reason=budget`)).toEqual({
      calc: id,
      projectType: 'Bathroom',
      reason: 'budget',
    })
  })

  it('builds the booking links exactly as the result did', () => {
    expect(funnelBookingLink('call', { calc: id, projectType: 'Bathroom' })).toBe(
      `https://book.q3interiors.ie/?appointment=call&project_type=Bathroom&calc=${id}&${tags}`,
    )
    expect(funnelBookingLink('visit', { calc: null, projectType: null })).toBe(
      `https://book.q3interiors.ie/?appointment=visit&${tags}`,
    )
  })

  it('takes a pixel id of digits only', () => {
    expect(cleanPixelId('')).toBeNull()
    expect(cleanPixelId(' 123456789012345 ')).toBe('123456789012345')
    expect(cleanPixelId('abc')).toBeNull()
  })
})
