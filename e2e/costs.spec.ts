import { expect, test } from '@playwright/test'
import data from '../src/data/costs.json' with { type: 'json' }
import { mockCalculator } from './calculator-mock'
import { COST_POSTS } from './pages'

test.beforeEach(async ({ page }) => {
  await mockCalculator(page)
})

type Figure = keyof typeof data.figures
interface Post {
  title: string
  group: 'costs' | 'rules'
  /** The calculator figures in the answer box, if any: each its own range, never added. */
  figures?: Figure[]
  /** The calculator job it hands over to, if any. */
  job?: keyof typeof data.ctas
  /** Carries the "rules checked" note. */
  rules?: boolean
  /** Grant amounts quoted from an official source: the only € allowed outside the answer box. */
  grants?: string[]
}

const POSTS: Record<string, Post> = {
  'bathroom-renovation-cost': {
    title: 'How much does a bathroom renovation cost in Ireland?',
    group: 'costs',
    figures: ['bathroom'],
    job: 'bathroom',
  },
  'en-suite-cost': {
    title: 'How much does an en suite cost in Ireland?',
    group: 'costs',
    figures: ['bathroom_small'],
    job: 'bathroom',
  },
  'downstairs-toilet-cost': {
    title: 'How much does it cost to put a toilet downstairs?',
    group: 'costs',
    figures: ['bathroom_small'],
    job: 'bathroom',
  },
  'new-kitchen-cost': {
    title: 'How much does a new kitchen cost in Ireland?',
    group: 'costs',
    figures: ['kitchen'],
    job: 'kitchen',
  },
  'kitchen-extension-cost': {
    title: 'How much does a kitchen extension cost in Ireland?',
    group: 'costs',
    figures: ['extension', 'kitchen'],
    job: 'several_rooms',
    rules: true,
  },
  'extension-cost': {
    title: 'How much does an extension cost in Ireland?',
    group: 'costs',
    figures: ['extension'],
    job: 'extension',
    rules: true,
  },
  'attic-conversion-cost': {
    title: 'How much does an attic conversion cost in Dublin?',
    group: 'costs',
    figures: ['attic'],
    job: 'attic',
    rules: true,
  },
  'garage-conversion-cost': {
    title: 'How much does a garage conversion cost in Ireland?',
    group: 'costs',
    figures: ['garage'],
    job: 'garage',
    rules: true,
  },
  'house-renovation-cost': {
    title: 'How much does it cost to renovate a house in Ireland?',
    group: 'costs',
    figures: ['whole_home'],
    job: 'whole_home',
  },
  '1930s-semi-renovation': {
    title: 'What does renovating a 1930s semi involve?',
    group: 'costs',
    figures: ['whole_home_full'],
    job: 'whole_home',
  },
  'derelict-house-renovation-cost': {
    title: 'How much does it cost to renovate a derelict house?',
    group: 'costs',
    figures: ['whole_home_full'],
    job: 'whole_home',
    rules: true,
    grants: ['€50,000', '€20,000', '€70,000'],
  },
  'planning-exemptions-2026': {
    title: 'What are the new planning exemptions in Ireland for 2026?',
    group: 'rules',
    job: 'extension',
    rules: true,
  },
  'extension-without-planning-permission': {
    title: 'How big can an extension be without planning permission in Ireland?',
    group: 'rules',
    job: 'extension',
    rules: true,
  },
  'dormer-without-planning-permission': {
    title: 'Can you build a dormer without planning permission?',
    group: 'rules',
    job: 'attic',
    rules: true,
  },
  'attic-conversion-bedroom': {
    title: 'Can an attic conversion be classed as a bedroom?',
    group: 'rules',
    job: 'attic',
    rules: true,
  },
  'granny-flat-ireland': {
    title: 'Can you build a granny flat without planning permission in Ireland?',
    group: 'rules',
    rules: true,
  },
  'housing-adaptation-grant': {
    title: 'What is the housing adaptation grant, and what can it pay for?',
    group: 'rules',
    job: 'bathroom',
    rules: true,
    grants: ['€40,000', '€10,700', '€8,000'],
  },
  'seai-grants-windows-doors': {
    title: 'Are there SEAI grants for windows and doors?',
    group: 'rules',
    rules: true,
    grants: ['€4,000', '€1,600', '€3,000', '€800', '€1,500', '€1,300', '€3,500', '€6,000'],
  },
}

const euro = (n: number) => `€${n.toLocaleString('en-IE')}`
const RULES_NOTE =
  'We checked these rules on 9 December 2026. They change, so check them again before you start. This page is general information, not planning or legal advice.'
/** The only places a post may link out to: official documents. */
const OFFICIAL =
  /^https:\/\/(assets\.gov\.ie|www\.gov\.ie|www\.seai\.ie|www\.revenue\.ie|www\.sdcc\.ie|www\.dublincity\.ie)\//

// No competitor or source names, no claims the site has not made, none of the unfixed terms.
const BANNED =
  /build ?me|untangle|\bbark\b|scsi|conwell|hb architects|houserenovations|irish times|renovation dublin|credit union|designtransition|osholding|dwco|boards\.ie|journal\.ie|permission\.ie|homeupgrade|atticlist|archaus|brightdesigns|cheaper|testimonial|review|guarantee|award|since 20\d\d|years in business|\d+ (jobs|projects|homes)|estimating tool|through q3|subcontract|contractor|tradesperson|quotation|full quote|formal quote|estimated range|rough guide|indicative|fixed price|one team|—/i

test('no post shows a calculator figure without both labels', async ({ page }) => {
  for (const slug of COST_POSTS) {
    await page.goto(`/costs/${slug}/`)
    const pairs = await page.locator('[data-figure-pair]').evaluateAll((els) =>
      els.map((e) => ({
        text: (e as HTMLElement).innerText,
        ranges: ((e as HTMLElement).innerText.match(/€[\d,]+ – €[\d,]+/g) ?? []).length,
      })),
    )
    for (const p of pairs) {
      expect(p.ranges, slug).toBe(2)
      expect(p.text.indexOf('Typical in Ireland'), slug).toBeGreaterThan(-1)
      expect(p.text.indexOf('Typical with Q3'), slug).toBeGreaterThan(
        p.text.indexOf('Typical in Ireland'),
      )
    }
    // Any € range anywhere in the answer box sits inside a labelled pair.
    const loose = await page
      .locator('[data-figure]')
      .evaluateAll((els) =>
        els.flatMap((box) =>
          [...box.querySelectorAll('p')]
            .filter((p) => /€[\d,]+/.test(p.textContent ?? '') && !p.closest('[data-row]'))
            .map((p) => p.textContent),
        ),
      )
    expect(loose, slug).toEqual([])
  }
})

test('every post is in the list', () => {
  expect(Object.keys(POSTS).toSorted()).toEqual([...COST_POSTS].toSorted())
})

test('the index lists the posts in two groups, in order, each a 48px link', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto('/costs/')
  await expect(page.locator('h1')).toHaveText('Renovation costs, rules and grants')
  await expect(page).toHaveTitle('Guides | Q3 Interiors')
  await expect(page.locator('main .eyebrow')).toHaveText('Guides')
  await expect(
    page.getByRole('navigation', { name: 'Footer' }).getByRole('link', { name: 'Guides' }),
  ).toHaveAttribute('href', '/costs/')
  await expect(page.getByRole('link', { name: 'Costs', exact: true })).toHaveCount(0)
  for (const group of ['costs', 'rules'] as const) {
    const titles = COST_POSTS.filter((s) => POSTS[s]?.group === group).map((s) => POSTS[s]!.title)
    await expect(page.locator(`#${group} li a`)).toHaveText(titles)
    for (const box of await page
      .locator(`#${group} li a`)
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height)))
      expect(box).toBeGreaterThanOrEqual(47.5)
  }
  const text = await page.locator('main').innerText()
  expect(text).not.toMatch(/€/)
})

for (const slug of COST_POSTS) {
  const post = POSTS[slug]!
  test(`${slug}: answer, sources, claims and the hand-over`, async ({ page }) => {
    await page.goto(`/costs/${slug}/`)
    await expect(page.locator('h1')).toHaveText(post.title)
    const main = page.locator('main')

    // The calculator figure, worded as the calculator words it, only where the post has one.
    const box = page.locator('[data-figure]')
    let outside = await main.innerText()
    if (post.figures) {
      // Every figure is the two ranges on one scale, Ireland first and Q3 second (review 12).
      const pairs = box.locator('[data-figure-pair]')
      await expect(pairs).toHaveCount(post.figures.length)
      for (const [n, k] of post.figures.entries()) {
        const f = data.figures[k]
        const pair = pairs.nth(n)
        await expect(pair.locator('p').first()).toHaveText(`${f.typicalCase}:`)
        const rows = pair.locator('[data-compare] [data-row]')
        await expect(rows).toHaveCount(2)
        await expect(rows.nth(0).locator('[data-label]')).toHaveText('Typical in Ireland')
        await expect(rows.nth(0).locator('[data-value]')).toHaveText(
          `${euro(f.industry.low)} – ${euro(f.industry.high)}`,
        )
        await expect(rows.nth(1).locator('[data-label]')).toHaveText('Typical with Q3')
        await expect(rows.nth(1).locator('[data-value]')).toHaveText(
          `${euro(f.q3.low)} – ${euro(f.q3.high)}`,
        )
      }
      await expect(box.locator('[data-same-job]')).toHaveText(
        post.figures.length > 1
          ? 'Two separate jobs, each priced on its own; they are not added together. In each, both figures are for the same job, to the same standard. VAT included.'
          : 'Both are for the same job, to the same standard. VAT included.',
      )
      await expect(box.locator('[data-guide]')).toHaveText(
        `Guide prices, checked ${data.checkedLabel}. Neither is our price for your job: most jobs need a site visit before we can price them.`,
      )
      // The four items, once, with the heading the ranges call for.
      await expect(page.locator('[data-why]')).toHaveCount(1)
      await expect(page.locator('[data-why] h2')).toHaveText('How we keep the price down')
      await expect(page.locator('[data-why] li')).toHaveCount(4)
      // Review 12's words are allowed; these stay banned.
      await expect(box).not.toContainText(/cheapest|cheaper|\bsave\b|saving|guarantee|%|differen/i)
      outside = outside.replace(await box.innerText(), '')
    } else {
      await expect(box).toHaveCount(0)
      await expect(page.locator('[data-why]')).toHaveCount(0)
    }

    // No price anywhere else; only the official grant amounts this post quotes.
    for (const g of post.grants ?? []) outside = outside.replaceAll(g, '')
    expect(outside).not.toMatch(/€|\beuro\b|\d+,\d{3}/i)
    expect(await main.innerText()).not.toMatch(BANNED)

    // The rules note near the top, and every outside link an official document.
    if (post.rules) await expect(page.locator('[data-rules-note]')).toHaveText(RULES_NOTE)
    else await expect(page.locator('[data-rules-note]')).toHaveCount(0)
    const links = await main
      .locator('a[href^="http"]')
      .evaluateAll((as) => as.map((a) => a.getAttribute('href') ?? ''))
    for (const href of links) expect(href).toMatch(OFFICIAL)
    if (post.rules) {
      expect(links.length).toBeGreaterThan(0)
      // Each official document is followed by the date it was checked.
      const body = await main.innerText()
      expect((body.match(/checked 9 December 2026/g) ?? []).length).toBeGreaterThanOrEqual(1)
    }

    // The hand-over to the calculator: the job when one fits, otherwise no job.
    const cta = page.locator('[data-calculator-block] a')
    if (post.job) {
      await expect(cta).toHaveText(data.ctas[post.job])
      await expect(cta).toHaveAttribute('href', `/price-calculator/?job=${post.job}&from=${slug}`)
    } else {
      await expect(cta).toHaveText('Open the price calculator')
      await expect(cta).toHaveAttribute('href', `/price-calculator/?from=${slug}`)
    }

    // Article structured data and Open Graph.
    const ld = await page.$$eval('script[type="application/ld+json"]', (s) =>
      s.map((e) => JSON.parse(e.textContent ?? '{}') as Record<string, unknown>),
    )
    expect(ld).toContainEqual(
      expect.objectContaining({
        '@type': 'Article',
        headline: post.title,
        datePublished: '2026-12-09',
        articleSection: 'Guides',
      }),
    )
    expect(ld).toContainEqual(
      expect.objectContaining({
        '@type': 'BreadcrumbList',
        itemListElement: [
          expect.objectContaining({ name: 'Home' }),
          expect.objectContaining({ name: 'Guides', item: 'https://q3interiors.ie/costs/' }),
          expect.objectContaining({ name: post.title }),
        ],
      }),
    )
    await expect(page.getByRole('link', { name: 'Guides' }).first()).toHaveAttribute(
      'href',
      '/costs/',
    )
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article')
    await expect(main).toContainText('Published 9 December 2026. Checked 9 December 2026.')

    // No script beyond the site's campaign-tag script; never the calculator's.
    const scripts = await page.$$eval('script[src]', (s) =>
      s.map((e) => e.getAttribute('src') ?? ''),
    )
    for (const src of scripts) expect(src).not.toMatch(/calculator/i)
  })
}

test('a planning post opens the calculator at step 1 and passes the post as from', async ({
  page,
}) => {
  const bodies = await mockCalculator(page)
  await page.goto('/costs/granny-flat-ireland/')
  await page.locator('[data-calculator-block] a').click()
  await expect(page.locator('[data-step-heading]')).toHaveText('What are you doing?')
  await page.locator('label', { hasText: 'Kitchen' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.locator('label', { hasText: 'Typical' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'See the typical price' }).click()
  await expect(page.locator('[data-step-heading]')).toHaveText('Kitchens like this typically cost')
  expect(bodies.find((b) => b.action === 'calculate')).toMatchObject({
    from: 'blog:granny-flat-ireland',
  })
})

test('a cost post opens the calculator at the size step with its job', async ({ page }) => {
  await page.goto('/costs/en-suite-cost/')
  await page.locator('[data-calculator-block] a').click()
  await expect(page.locator('[data-step-heading]')).toHaveText('How big is the bathroom?')
})
