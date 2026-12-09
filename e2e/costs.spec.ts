import { expect, test } from '@playwright/test'
import figures from '../src/data/costs.json' with { type: 'json' }
import { mockCalculator } from './calculator-mock'
import { COST_POSTS } from './pages'

test.beforeEach(async ({ page }) => {
  await mockCalculator(page)
})

const JOBS: Record<string, keyof typeof figures.jobs> = {
  'bathroom-renovation-cost': 'bathroom',
  'new-kitchen-cost': 'kitchen',
  'house-renovation-cost': 'whole_home',
}
const TITLES: Record<string, string> = {
  'bathroom-renovation-cost': 'How much does a bathroom renovation cost in Ireland?',
  'new-kitchen-cost': 'How much does a new kitchen cost in Ireland?',
  'house-renovation-cost': 'How much does it cost to renovate a house in Ireland?',
}
const euro = (n: number) => `€${n.toLocaleString('en-IE')}`

// No competitor or source names, no claims the site has not made, none of the unfixed terms.
const BANNED =
  /build ?me|untangle|\bbark\b|scsi|conwell|hb architects|houserenovations|irish times|renovation dublin|credit union|designtransition|osholding|dwco|boards\.ie|journal\.ie|cheaper|testimonial|review|guarantee|award|since 20\d\d|years in business|\d+ (jobs|projects|homes)|estimating tool|through q3|subcontract|contractor|tradesperson|quotation|full quote|formal quote|estimated range|rough guide|indicative|fixed price|one team|—/i

test('the Costs index lists the three posts by their questions', async ({ page }) => {
  await page.goto('/costs/')
  await expect(page.locator('h1')).toHaveText('What renovations typically cost')
  await expect(page.locator('main h2 a')).toHaveText(COST_POSTS.map((s) => TITLES[s] ?? ''))
  await expect(page.getByRole('link', { name: 'Costs' }).last()).toHaveAttribute('href', '/costs/')
})

for (const slug of COST_POSTS) {
  test(`${slug}: the answer first, the figure from the data file only, the calculator last`, async ({
    page,
  }) => {
    const job = JOBS[slug]!
    const f = figures.jobs[job]
    await page.goto(`/costs/${slug}/`)
    await expect(page.locator('h1')).toHaveText(TITLES[slug] ?? '')

    // The direct answer, worded as the calculator words it.
    const box = page.locator('[data-figure]')
    await expect(box).toContainText(
      `${f.typicalCase} typically costs ${euro(f.low)} – ${euro(f.high)}, VAT included.`,
    )
    await expect(box.locator('[data-guide]')).toHaveText(
      `A guide price, checked ${figures.checkedLabel}. It is not our price for your job: most jobs need a site visit before we can price them.`,
    )
    await expect(box).not.toContainText(/estimat|quot/i)

    // No other price anywhere on the page: every € is inside the answer box.
    const main = await page.locator('main').innerText()
    const boxText = await box.innerText()
    expect(main.replace(boxText, '')).not.toMatch(/€|\beuro\b|\d+,\d{3}/i)
    expect(main).not.toMatch(BANNED)

    // The hand-over to the calculator.
    const cta = page.locator('[data-calculator-block] a')
    await expect(cta).toHaveText(f.cta)
    await expect(cta).toHaveAttribute('href', `/price-calculator/?job=${job}&from=${slug}`)

    // Article structured data and Open Graph.
    const ld = await page.$$eval('script[type="application/ld+json"]', (s) =>
      s.map((e) => JSON.parse(e.textContent ?? '{}') as Record<string, unknown>),
    )
    expect(ld).toContainEqual(
      expect.objectContaining({
        '@type': 'Article',
        headline: TITLES[slug],
        datePublished: '2026-12-09',
      }),
    )
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article')
    await expect(page.locator('main')).toContainText(
      'Published 9 December 2026. Checked 9 December 2026.',
    )

    // No script beyond the site's campaign-tag script; never the calculator's.
    const scripts = await page.$$eval('script[src]', (s) =>
      s.map((e) => e.getAttribute('src') ?? ''),
    )
    for (const src of scripts) expect(src).not.toMatch(/calculator/i)
  })
}

test('the calculator opens at the size step with the post’s job and passes the post as from', async ({
  page,
}) => {
  const bodies = await mockCalculator(page)
  await page.goto('/costs/new-kitchen-cost/')
  await page.locator('[data-calculator-block] a').click()
  await expect(page.locator('[data-step-heading]')).toHaveText('How big is the kitchen?')
  await page.locator('label', { hasText: 'Typical' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'See the typical price' }).click()
  await expect(page.locator('[data-step-heading]')).toHaveText('Kitchens like this typically cost')
  expect(bodies.find((b) => b.action === 'calculate')).toMatchObject({
    from: 'blog:new-kitchen-cost',
  })
})
