import { describe, expect, it } from 'vitest'
import { calculatorHref, costFigures, ctaFor, figureFor } from './costs'

describe('Costs figures', () => {
  it('holds each figure the posts use, with the checked month', () => {
    expect(Object.keys(costFigures.figures).toSorted()).toEqual([
      'attic',
      'bathroom',
      'bathroom_small',
      'extension',
      'garage',
      'kitchen',
      'whole_home',
      'whole_home_full',
    ])
    expect(figureFor('extension').range).toBe('€64,000 – €81,000')
    expect(costFigures.checkedLabel).toMatch(/^[A-Z][a-z]+ \d{4}$/)
    expect(figureFor('bathroom').range).toBe('€9,000 – €13,000')
    expect(figureFor('bathroom_small').range).toBe('€7,500 – €10,500')
    expect(() => figureFor('loft_pod')).toThrow()
  })

  it('links to the calculator with the job when one fits, and plainly when none does', () => {
    expect(calculatorHref('whole_home', 'house-renovation-cost')).toBe(
      '/price-calculator/?job=whole_home&from=house-renovation-cost',
    )
    expect(calculatorHref(undefined, 'granny-flat-ireland')).toBe(
      '/price-calculator/?from=granny-flat-ireland',
    )
    expect(ctaFor(undefined)).toBe('Open the price calculator')
    expect(ctaFor('kitchen')).toBe('See what a kitchen like yours typically costs')
  })
})
