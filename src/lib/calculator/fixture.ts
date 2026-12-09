/**
 * A stand-in `config` and `calculate` response for tests only (unit and e2e). The figures are
 * test values, not Q3's rates: the live page only ever shows what the backend returns.
 */
export const fixtureConfig = {
  version: 'test-1',
  checkedMonth: 'December 2026',
  roomTypes: [
    {
      key: 'whole_home',
      label: 'Whole home',
      hint: 'Most or all of the house',
      plural: 'Homes',
      projectType: 'Whole home renovation',
      sizes: [
        { key: 'apartment', label: 'Apartment', hint: '2 bedrooms', m2: 70 },
        { key: 'typical', label: 'Typical', hint: '3-bed semi', m2: 100 },
        { key: 'large', label: 'Large', hint: '4 bedrooms or more', m2: 150 },
      ],
      parts: [],
      levels: [
        { key: 'light', label: 'Light refresh', hint: 'Paint, floors, small repairs' },
        { key: 'mid', label: 'Mid', hint: 'New kitchen and bathrooms, floors, decoration' },
        { key: 'full', label: 'Full', hint: 'Rewire, replumb, insulation, windows as well' },
      ],
    },
    {
      key: 'bathroom',
      label: 'Bathroom',
      hint: 'Including en-suites',
      plural: 'Bathrooms',
      projectType: 'Bathroom',
      sizes: [
        { key: 'small', label: 'Small', hint: 'En-suite or downstairs toilet', m2: 3 },
        { key: 'typical', label: 'Typical', hint: 'Family bathroom in a 3-bed semi', m2: 5 },
        { key: 'large', label: 'Large', hint: null, m2: 8 },
      ],
      parts: [
        { key: 'strip_out', label: 'Strip out the old room', defaultOn: true },
        { key: 'plumbing', label: 'Plumbing', defaultOn: true },
        { key: 'suite', label: 'New suite and fittings', defaultOn: true },
        { key: 'electrics', label: 'Electrics and lighting', defaultOn: true },
        { key: 'wall_tiles', label: 'Wall tiles', defaultOn: true },
        { key: 'floor', label: 'Floor', defaultOn: true },
        { key: 'plaster', label: 'Plaster, paint and making good', defaultOn: true },
      ],
      levels: [],
    },
    {
      key: 'kitchen',
      label: 'Kitchen',
      plural: 'Kitchens',
      projectType: 'Kitchen',
      sizes: [
        { key: 'small', label: 'Small', hint: 'Galley', m2: 7 },
        { key: 'typical', label: 'Typical', m2: 12 },
        { key: 'large', label: 'Large', hint: 'Open-plan kitchen and dining', m2: 20 },
      ],
      parts: [
        { key: 'strip_out', label: 'Strip out the old kitchen', defaultOn: true },
        { key: 'units', label: 'Units, worktops and fitting', defaultOn: true },
        { key: 'services', label: 'Plumbing and electrics', defaultOn: true },
        { key: 'floor', label: 'Floor', defaultOn: true },
      ],
      levels: [],
    },
    {
      key: 'bedroom',
      label: 'Bedroom',
      plural: 'Bedrooms',
      group: 'other',
      projectType: 'Something else',
      sizes: [
        { key: 'small', label: 'Small', m2: 9 },
        { key: 'typical', label: 'Typical', m2: 14 },
      ],
      parts: [
        { key: 'skim', label: 'Plaster skim', defaultOn: true },
        { key: 'paint', label: 'Paint', defaultOn: true },
      ],
      levels: [],
    },
    {
      key: 'living_room',
      label: 'Living room',
      group: 'other',
      projectType: 'Something else',
      sizes: [{ key: 'typical', label: 'Typical', m2: 16 }],
      parts: [{ key: 'paint', label: 'Paint', defaultOn: true }],
      levels: [],
      someNewField: { anything: true },
    },
    // Things a newer backend might send that this page does not know: left out one at a time.
    { key: 'garage', label: 'Garage conversion', sizes: [], parts: [], levels: [] },
    { label: 'No key' },
    'not an object',
  ],
  newTopLevelField: 'ignored',
}

export const fixtureCalculation = {
  id: 'calc_test_123',
  range: { low: 9000, high: 13000 },
  lines: [
    { label: 'Strip out the old room', low: 600, high: 900 },
    { label: 'Plumbing', low: 1300, high: 1900 },
    { label: 'New suite and fittings', low: 3100, high: 3400 },
  ],
  leftOut: [
    'Electrics and lighting (you took it out)',
    'Structural work, planning and design fees',
  ],
  checkedMonth: 'December 2026',
  version: 'test-1',
}
