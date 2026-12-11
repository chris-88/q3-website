import { describe, expect, it } from 'vitest'
import { jobForProjectType, jobLink } from './calculator-links'

describe('links into the calculator', () => {
  it('carries the job and says typically costs', () => {
    expect(jobLink('bathroom')).toEqual({
      href: '/price-calculator/?job=bathroom',
      text: 'See what a bathroom typically costs',
    })
    expect(jobLink('extension').text).toBe('See what an extension typically costs')
    expect(jobLink('several_rooms').text).toBe('See what several rooms typically cost')
  })

  it('matches a project to a job only for kitchens and bathrooms', () => {
    expect(jobForProjectType('Kitchen')).toBe('kitchen')
    expect(jobForProjectType('Bathroom')).toBe('bathroom')
    expect(jobForProjectType('Workplace fit-out')).toBeNull()
    expect(jobForProjectType(null)).toBeNull()
  })
})
