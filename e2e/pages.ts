import projects from '../src/data/projects.json' with { type: 'json' }

export const slugs = projects.map((p) => p.slug)

/** The Costs posts, by slug (the Markdown files in src/content/costs/). */
export const COST_POSTS = [
  // What things cost, in index order.
  'bathroom-renovation-cost',
  'en-suite-cost',
  'downstairs-toilet-cost',
  'new-kitchen-cost',
  'kitchen-extension-cost',
  'extension-cost',
  'attic-conversion-cost',
  'garage-conversion-cost',
  'house-renovation-cost',
  '1930s-semi-renovation',
  'derelict-house-renovation-cost',
  // Planning, building rules and grants, in index order.
  'planning-exemptions-2026',
  'extension-without-planning-permission',
  'dormer-without-planning-permission',
  'attic-conversion-bedroom',
  'granny-flat-ireland',
  'housing-adaptation-grant',
  'seai-grants-windows-doors',
]
export const COST_POST_PATHS = COST_POSTS.map((s) => `/costs/${s}/`)

export const PAGES = [
  '/',
  '/our-work/',
  ...slugs.map((s) => `/our-work/${s}/`),
  '/costs/',
  ...COST_POST_PATHS,
  '/price-calculator/',
  '/for-trades/',
  '/privacy/',
] as const

/** The homeowner pages: no prices, no planner, nothing about working with trades. */
export const HOMEOWNER_PAGES = PAGES.filter(
  (p) => p !== '/for-trades/' && !COST_POST_PATHS.includes(p),
)

export const BOOKING = 'https://book.q3interiors.ie/'

/** The website's own tags, on every booking link when the visitor brought none. */
export const site = (page: string) => `utm_source=q3website&utm_medium=referral&utm_content=${page}`

/** The exact booking links each project page must carry (the contract in CLAUDE.md). */
export const PROJECT_LINKS: Record<string, string> = {
  donabate: 'inspiration=donabate',
  fairview: 'inspiration=fairview&project_type=Kitchen',
  'fitzwilliam-office': 'inspiration=fitzwilliam-office&project_type=Workplace%20fit-out',
  castleknock: 'inspiration=castleknock&project_type=Bathroom',
  'fitzwilliam-bathroom': 'inspiration=fitzwilliam-bathroom&project_type=Bathroom',
  adelaide: 'inspiration=adelaide',
}

export const bookingHrefs = async (page: import('@playwright/test').Page) =>
  page.$$eval('a[href^="https://book.q3interiors.ie"]', (as) =>
    as.map((a) => a.getAttribute('href') ?? ''),
  )
