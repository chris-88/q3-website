/**
 * Test data only (unit and e2e): the live `config` of 2026-12-11 (rate table version 2, contract v1,
 * chris-88/q3-interiors docs/calculator.md) plus things a newer backend might send, which the page
 * must leave out or ignore; and a `calculate` response with test figures. The live page only ever
 * shows what the backend returns.
 */
export const fixtureConfig = {
  version: 2,
  checked_month: '2026-12',
  checked_label: 'December 2026',
  jobs: [
    {
      key: 'one_room',
      label: 'One room',
    },
    {
      key: 'several_rooms',
      label: 'Several rooms',
      max_rooms: 8,
    },
    {
      key: 'whole_home',
      label: 'Whole home renovation',
    },
    {
      key: 'new_build',
      label: 'New build',
    },
  ],
  room_types: [
    {
      key: 'bathroom',
      label: 'Bathroom',
      hint: 'Also an en suite or a downstairs toilet',
      project_type_label: 'Bathroom',
      min_m2: 1,
      max_m2: 30,
      sizes: [
        {
          key: 'small',
          label: 'Small',
          m2: 3,
        },
        {
          key: 'typical',
          label: 'Typical',
          m2: 5,
        },
        {
          key: 'large',
          label: 'Large',
          m2: 8,
        },
      ],
      parts: [
        {
          key: 'strip_out',
          label: 'Strip out the old room',
          default_on: true,
        },
        {
          key: 'plumbing',
          label: 'Plumbing',
          default_on: true,
        },
        {
          key: 'suite',
          label: 'New suite and fittings',
          default_on: true,
        },
        {
          key: 'electrics',
          label: 'Electrics and lighting',
          default_on: true,
        },
        {
          key: 'wall_tiles',
          label: 'Wall tiles',
          default_on: true,
        },
        {
          key: 'floor',
          label: 'Floor',
          default_on: true,
        },
        {
          key: 'plaster_paint',
          label: 'Plaster, paint and making good',
          default_on: true,
        },
        {
          label: 'Part with no key',
          default_on: true,
        },
      ],
      always_left_out: [],
      some_new_field: {
        x: 1,
      },
    },
    {
      key: 'kitchen',
      label: 'Kitchen',
      hint: null,
      project_type_label: 'Kitchen',
      min_m2: 3,
      max_m2: 60,
      sizes: [
        {
          key: 'small',
          label: 'Small',
          m2: 7,
        },
        {
          key: 'typical',
          label: 'Typical',
          m2: 12,
        },
        {
          key: 'large',
          label: 'Large',
          m2: 20,
        },
      ],
      parts: [
        {
          key: 'strip_out',
          label: 'Strip out the old kitchen',
          default_on: true,
        },
        {
          key: 'units',
          label: 'Units, worktops and fitting',
          default_on: true,
        },
        {
          key: 'plumbing_electrics',
          label: 'Plumbing and electrics',
          default_on: true,
        },
        {
          key: 'splashback',
          label: 'Splashback and wall tiles',
          default_on: true,
        },
        {
          key: 'floor',
          label: 'Floor',
          default_on: true,
        },
        {
          key: 'plaster_paint',
          label: 'Plaster and paint',
          default_on: true,
        },
      ],
      always_left_out: ['Appliances'],
    },
    {
      key: 'other_room',
      label: 'Another room',
      hint: 'Bedroom, living room, utility, hall and stairs',
      project_type_label: 'Something else',
      min_m2: 3,
      max_m2: 80,
      sizes: [
        {
          key: 'small',
          label: 'Small',
          m2: 9,
        },
        {
          key: 'typical',
          label: 'Typical',
          m2: 14,
        },
        {
          key: 'large',
          label: 'Large',
          m2: 22,
        },
      ],
      parts: [
        {
          key: 'plaster',
          label: 'Plaster skim',
          default_on: true,
        },
        {
          key: 'paint',
          label: 'Paint',
          default_on: true,
        },
        {
          key: 'floor',
          label: 'Floor',
          default_on: true,
        },
      ],
      always_left_out: ['Fitted wardrobes and other fitted furniture'],
    },
    {
      key: 'extension',
      label: 'Extension',
      hint: 'Single storey',
      project_type_label: 'Extension',
      min_m2: 5,
      max_m2: 80,
      sizes: [
        {
          key: 'small',
          label: 'Small',
          m2: 15,
        },
        {
          key: 'typical',
          label: 'Typical',
          m2: 25,
        },
        {
          key: 'large',
          label: 'Large',
          m2: 40,
        },
      ],
      parts: [
        {
          key: 'build',
          label: 'Building the extension, finished inside',
          default_on: true,
        },
      ],
      always_left_out: [
        'Professional fees, planning and design',
        'A kitchen or bathroom fitted inside (priced as its own room)',
      ],
    },
    {
      key: 'attic',
      label: 'Attic conversion',
      hint: null,
      project_type_label: 'Attic conversion',
      min_m2: 8,
      max_m2: 80,
      sizes: [
        {
          key: 'small',
          label: 'Small',
          m2: 15,
        },
        {
          key: 'typical',
          label: 'Typical',
          m2: 25,
        },
        {
          key: 'large',
          label: 'Large',
          m2: 40,
        },
      ],
      parts: [
        {
          key: 'convert',
          label: 'Converting the attic, finished inside',
          default_on: true,
        },
      ],
      always_left_out: [
        'Professional fees, planning and design',
        'A kitchen or bathroom fitted inside (priced as its own room)',
      ],
    },
    {
      key: 'garage',
      label: 'Garage conversion',
      hint: null,
      project_type_label: 'Something else',
      min_m2: 8,
      max_m2: 50,
      sizes: [
        {
          key: 'small',
          label: 'Small',
          m2: 15,
        },
        {
          key: 'typical',
          label: 'Typical',
          m2: 18,
        },
        {
          key: 'large',
          label: 'Large',
          m2: 25,
        },
      ],
      parts: [
        {
          key: 'convert',
          label: 'Converting the garage, finished inside',
          default_on: true,
        },
      ],
      always_left_out: [
        'Professional fees, planning and design',
        'A kitchen or bathroom fitted inside (priced as its own room)',
      ],
    },
    {
      key: 'loft_pod',
      label: 'Loft pod',
      sizes: [],
      parts: [],
      always_left_out: [],
    },
    {
      label: 'No key',
    },
    'not an object',
  ],
  whole_home: {
    label: 'Whole home renovation',
    project_type_label: 'Whole home renovation',
    min_m2: 20,
    max_m2: 600,
    levels: [
      {
        key: 'light',
        label: 'Light refresh',
        hint: 'Paint, floors, small repairs',
      },
      {
        key: 'mid',
        label: 'Mid',
        hint: 'New kitchen and bathrooms, floors, decoration',
      },
      {
        key: 'full',
        label: 'Full',
        hint: 'Rewire, replumb, insulation, windows as well',
      },
    ],
  },
  several_rooms_project_type_label: 'Several rooms',
  new_top_level: true,
}

export const fixtureCalculation = {
  id: '6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b',
  version: 2,
  checked_month: '2026-12',
  checked_label: 'December 2026',
  shown: {
    low_eur: 9000,
    high_eur: 13000,
  },
  rooms: [
    {
      type: 'bathroom',
      label: 'Bathroom',
      m2: 5,
      size: 'typical',
      shown: {
        low_eur: 9000,
        high_eur: 13000,
      },
      parts: [
        {
          key: 'strip_out',
          label: 'Strip out the old room',
          low_eur: 650,
          high_eur: 850,
        },
        {
          key: 'plumbing',
          label: 'Plumbing',
          low_eur: 1350,
          high_eur: 1900,
        },
        {
          key: 'suite',
          label: 'New suite and fittings',
          low_eur: 3150,
          high_eur: 3400,
        },
      ],
      left_out: ['Electrics and lighting'],
    },
  ],
}

/** An extension: one room, one part, no parts step. Test figures. */
export const fixtureExtension = {
  id: '0e5a7c1d-2b3f-4a5e-9c8d-7f6e5d4c3b2a',
  version: 2,
  checked_month: '2026-12',
  checked_label: 'December 2026',
  shown: { low_eur: 64000, high_eur: 81000 },
  rooms: [
    {
      type: 'extension',
      label: 'Extension',
      m2: 25,
      size: 'typical',
      shown: { low_eur: 64000, high_eur: 81000 },
      parts: [
        {
          key: 'build',
          label: 'Building the extension, finished inside',
          low_eur: 64000,
          high_eur: 81000,
        },
      ],
      left_out: [
        'Professional fees, planning and design',
        'A kitchen or bathroom fitted inside (priced as its own room)',
      ],
    },
  ],
}

/** The four questions as live `config` sends them (contract field names). */
export const fixtureQuestions = [
  {
    id: 'where',
    label: 'Where is the home?',
    answers: [
      { id: 'dublin', label: 'Dublin' },
      { id: 'meath', label: 'Meath' },
      { id: 'kildare', label: 'Kildare' },
      { id: 'wicklow', label: 'Wicklow' },
      { id: 'elsewhere', label: 'Somewhere else' },
    ],
  },
  {
    id: 'home',
    label: 'Whose home is it?',
    answers: [
      { id: 'own', label: 'I own it' },
      { id: 'buying', label: 'I’m buying it' },
      { id: 'family', label: 'It’s a family member’s' },
      { id: 'rent', label: 'I rent it' },
    ],
  },
  {
    id: 'start',
    label: 'When would you like the work to start?',
    answers: [
      { id: 'asap', label: 'As soon as possible' },
      { id: '3m', label: 'In the next 3 months' },
      { id: '6m', label: 'In 3 to 6 months' },
      { id: 'later', label: 'More than 6 months away' },
      { id: 'looking', label: 'I’m only looking at prices for now' },
    ],
  },
  {
    id: 'budget',
    label: 'Is the range you saw about what you planned to spend?',
    answers: [
      { id: 'yes', label: 'Yes, about that' },
      { id: 'stretch', label: 'It’s more than I planned, but I could get there' },
      { id: 'unset', label: 'I haven’t set a budget yet' },
      { id: 'no', label: 'It’s a lot more than I can spend' },
    ],
  },
]
