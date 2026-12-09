import { describe, expect, it } from 'vitest'
import { calculatorHref, costFigures, figureFor } from './costs'

describe('Costs figures', () => {
  it('holds one range per calculator job, with the checked month', () => {
    expect(Object.keys(costFigures.jobs).toSorted()).toEqual(['bathroom', 'kitchen', 'whole_home'])
    expect(costFigures.checkedLabel).toMatch(/^[A-Z][a-z]+ \d{4}$/)
    expect(figureFor('bathroom').range).toBe('€9,000 – €13,000')
  })

  it('links each post to the calculator with its job and its slug as from', () => {
    expect(calculatorHref('whole_home', 'house-renovation-cost')).toBe(
      '/price-calculator/?job=whole_home&from=house-renovation-cost',
    )
  })
})
