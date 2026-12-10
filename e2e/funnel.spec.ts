import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { fixtureCalculation, fixtureConfig, fixtureQuestions } from '../src/lib/calculator/fixture'
import { BOOKING } from './pages'

const ID = fixtureCalculation.id
const tags = 'utm_source=q3website&utm_medium=referral&utm_content=calculator'
const YES = '/price-calculator/next-step/'
const NO = '/price-calculator/not-yet/'
const PIXEL = '123456789012345'

interface Qualify {
  outcome?: 'yes' | 'no'
  reason?: string | null
  status?: number
  abort?: boolean
}

/** The calculator backend with questions and a `qualify` action (provisional contract fake). */
async function mockFunnel(page: Page, q: Qualify = { outcome: 'yes' }) {
  const bodies: Record<string, unknown>[] = []
  await page.route('**/functions/v1/calculator', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown>
    bodies.push(body)
    if (body.action === 'config')
      return route.fulfill({ json: { ...fixtureConfig, questions: fixtureQuestions } })
    if (body.action === 'calculate') return route.fulfill({ json: fixtureCalculation })
    if (q.abort) return route.abort('failed')
    if (q.status) return route.fulfill({ status: q.status, json: { error: 'server_error' } })
    return route.fulfill({ json: { outcome: q.outcome ?? 'yes', reason: q.reason ?? null } })
  })
  return bodies
}

async function toResult(page: Page) {
  await page.goto('/price-calculator/?job=bathroom')
  await page.locator('label', { hasText: 'Typical' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'See the typical price' }).click()
  await expect(page.locator('[data-step-heading]')).toHaveText('Bathrooms like this typically cost')
}

async function answerAll(
  page: Page,
  picks = ['Dublin', 'I own it', 'As soon as possible', 'Yes, about that'],
) {
  await page.getByRole('button', { name: 'Next: four quick questions' }).click()
  for (const label of picks) await page.getByRole('button', { name: label, exact: true }).click()
}

/** Serves the yes page or privacy page as if built with a pixel id. */
async function withPixelId(page: Page) {
  await page.route(/\/(price-calculator\/next-step|privacy)\/(\?.*)?$/, async (route) => {
    const res = await route.fetch()
    // An empty id renders as a bare attribute; either form becomes the test id.
    const html = (await res.text()).replace(
      /data-pixel-id(="")?(?=[\s>])/g,
      `data-pixel-id="${PIXEL}"`,
    )
    await route.fulfill({ response: res, body: html })
  })
}

test('the result leads to four questions instead of the booking buttons', async ({ page }) => {
  await mockFunnel(page)
  await toResult(page)
  await expect(page.locator('main [data-book]')).toHaveCount(0)
  await expect(page.getByText('We’ll see the ranges you saw here')).toHaveCount(0)
  await page.getByRole('button', { name: 'Next: four quick questions' }).click()
  const heading = page.locator('[data-step-heading]')
  await expect(heading).toHaveText('Where is the home?')
  await expect(heading).toBeFocused()
  await expect(page.locator('[data-progress]')).toHaveText('1 of 4')
  // The questions have their own opening; the calculator's is gone once the price is seen.
  await expect(page.locator('h1:visible')).toHaveText('Four quick questions')
  await expect(page.getByText('So we know whether a call is the right next step.')).toBeVisible()
  await expect(page.getByText('What does a job like yours cost?')).toHaveCount(0)
  await expect(page.getByText('Three short questions, then')).toHaveCount(0)
  await expect(page.locator('h1')).toHaveCount(1)
  for (const b of await page.locator('[data-answer]').all()) {
    const box = (await b.boundingBox())!
    expect(box.height).toBeGreaterThanOrEqual(44)
  }
  expect(
    await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa'])
      .analyze()
      .then(
        (r) => r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').length,
      ),
  ).toBe(0)
})

test('yes: the answers go to qualify and the yes page carries the calculation', async ({
  page,
}) => {
  const bodies = await mockFunnel(page, { outcome: 'yes' })
  await toResult(page)
  await answerAll(page)
  await expect(page).toHaveURL(`${YES}?calc=${ID}&project_type=Bathroom`)
  expect(bodies.find((b) => b.action === 'qualify')).toEqual({
    action: 'qualify',
    id: ID,
    answers: { where: 'dublin', home: 'own', start: 'asap', budget: 'yes' },
  })
  await expect(page.locator('h1')).toHaveText('This looks like a job for us.')
  await expect(page.locator('a[data-book="call"]')).toHaveText('Book a 20-minute call')
  await expect(page.locator('a[data-book="call"]')).toHaveAttribute(
    'href',
    `${BOOKING}?appointment=call&project_type=Bathroom&calc=${ID}&${tags}`,
  )
  await expect(page.locator('a[data-book="visit"]')).toHaveAttribute(
    'href',
    `${BOOKING}?appointment=visit&project_type=Bathroom&calc=${ID}&${tags}`,
  )
  await expect(
    page.getByText('We’ll see the ranges you saw here, so you won’t need to explain them again.'),
  ).toBeVisible()
  await expect(page.locator('[data-vsl]')).toHaveCount(0)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
})

test('no: the reason picks the wording and "Book a call anyway" carries the calculation', async ({
  page,
}) => {
  await mockFunnel(page, { outcome: 'no', reason: 'rent' })
  await toResult(page)
  await answerAll(page, ['Dublin', 'I rent it', 'As soon as possible', 'Yes, about that'])
  await expect(page).toHaveURL(`${NO}?reason=rent&calc=${ID}&project_type=Bathroom`)
  await expect(page.locator('h1:visible')).toHaveText('This one needs the owner.')
  await expect(
    page.getByRole('link', { name: 'Think we’ve got this wrong? Book a call anyway.' }),
  ).toHaveAttribute('href', `${BOOKING}?appointment=call&project_type=Bathroom&calc=${ID}&${tags}`)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
})

test('the no page: each reason its own words; none or unknown reads as timing', async ({
  page,
}) => {
  const words = {
    area: 'We don’t work in your area yet.',
    rent: 'This one needs the owner.',
    timing: 'You’re not ready yet, and that’s fine.',
    budget: 'The budget isn’t there yet.',
  }
  for (const [reason, heading] of Object.entries(words)) {
    await page.goto(`${NO}?reason=${reason}`)
    await expect(page.locator('h1:visible')).toHaveText(heading)
  }
  for (const url of [NO, `${NO}?reason=weather`]) {
    await page.goto(url)
    await expect(page.locator('h1:visible')).toHaveText(words.timing)
  }
  await expect(page.getByRole('link', { name: 'All guides' })).toHaveAttribute('href', '/costs/')
})

test('a failed or unreachable qualify sends the visitor to the yes page', async ({ page }) => {
  await mockFunnel(page, { status: 500 })
  await toResult(page)
  await answerAll(page)
  await expect(page).toHaveURL(`${YES}?calc=${ID}&project_type=Bathroom`)
  const p2 = await page.context().newPage()
  await mockFunnel(p2, { abort: true })
  await toResult(p2)
  await answerAll(p2)
  await expect(p2).toHaveURL(`${YES}?calc=${ID}&project_type=Bathroom`)
})

test('back goes to the previous question with its answer kept, then to the result', async ({
  page,
}) => {
  await mockFunnel(page)
  await toResult(page)
  await page.getByRole('button', { name: 'Next: four quick questions' }).click()
  await page.getByRole('button', { name: 'Meath', exact: true }).click()
  await expect(page.locator('[data-progress]')).toHaveText('2 of 4')
  await page.locator('[data-question-back]').click()
  await expect(page.locator('[data-step-heading]')).toHaveText('Where is the home?')
  await expect(page.locator('[data-answer="meath"]')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('[data-question-back]').click()
  await expect(page.locator('[data-step-heading]')).toHaveText('Bathrooms like this typically cost')
  // Back on the result, the calculator's own opening returns.
  await expect(page.locator('h1:visible')).toHaveText('What does a job like yours cost?')
})

test('campaign tags carry through to the yes page and its booking links', async ({ page }) => {
  await mockFunnel(page)
  await page.goto('/price-calculator/?job=bathroom&utm_source=instagram&utm_campaign=bathrooms')
  await page.locator('label', { hasText: 'Typical' }).click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'See the typical price' }).click()
  await answerAll(page)
  await expect(page).toHaveURL(/next-step\/\?calc=.*utm_source=instagram&utm_campaign=bathrooms/)
  await expect(page.locator('a[data-book="call"]')).toHaveAttribute(
    'href',
    `${BOOKING}?appointment=call&project_type=Bathroom&calc=${ID}&utm_source=instagram&utm_campaign=bathrooms`,
  )
})

test.describe('the Meta pixel', () => {
  test('with no pixel id: no panel, nothing from Meta, no errors', async ({ page }) => {
    const meta: string[] = []
    const errors: string[] = []
    page.on('request', (r) => {
      if (/facebook|fbcdn/.test(r.url())) meta.push(r.url())
    })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(`${YES}?calc=${ID}`)
    await expect(page.locator('[data-consent]')).toBeHidden()
    await page.waitForLoadState('networkidle')
    expect(meta).toEqual([])
    expect(errors).toEqual([])
    expect(await page.evaluate(() => 'fbq' in window)).toBe(false)
  })

  test('with an id: asked first; nothing from Meta before yes; PageView and Lead once', async ({
    page,
  }) => {
    await withPixelId(page)
    const meta: string[] = []
    await page.route('https://connect.facebook.net/**', (r) => {
      meta.push(r.request().url())
      return r.fulfill({ contentType: 'text/javascript', body: '/* stub */' })
    })
    await page.goto(`${YES}?calc=${ID}`)
    const panel = page.locator('[data-consent]')
    await expect(panel).toBeVisible()
    await expect(panel).toContainText(
      'Can we tell Meta you got this far? It helps our ads reach people planning work like yours. Meta sets a cookie to do it.',
    )
    await page.waitForLoadState('networkidle')
    expect(meta).toEqual([])
    // Two buttons of equal weight; the panel does not cover the booking button.
    const [yes, no] = await panel
      .locator('button')
      .evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))
    expect(Math.round(yes!.width)).toBe(Math.round(no!.width))
    const call = (await page.locator('a[data-book="call"]').boundingBox())!
    const box = (await panel.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(call.y + call.height)

    await page.getByRole('button', { name: 'Yes, that’s fine' }).click()
    await expect(panel).toBeHidden()
    await expect.poll(() => meta.length).toBe(1)
    const calls = await page.evaluate(() =>
      ((window as unknown as { fbq: { queue: unknown[][] } }).fbq.queue ?? []).map((c) =>
        c.join(':'),
      ),
    )
    expect(calls).toEqual([`init:${PIXEL}`, 'track:PageView', 'track:Lead'])

    // Asked once: a reload loads it straight away with no panel.
    await page.reload()
    await expect(page.locator('[data-consent]')).toBeHidden()
    await expect.poll(() => meta.length).toBe(2)
  })

  test('with an id: "No thanks" loads nothing, now or on a reload', async ({ page }) => {
    await withPixelId(page)
    const meta: string[] = []
    page.on('request', (r) => {
      if (/facebook|fbcdn/.test(r.url())) meta.push(r.url())
    })
    await page.goto(`${YES}?calc=${ID}`)
    await page.getByRole('button', { name: 'No thanks' }).click()
    await expect(page.locator('[data-consent]')).toBeHidden()
    await page.reload()
    await expect(page.locator('[data-consent]')).toBeHidden()
    await page.waitForLoadState('networkidle')
    expect(meta).toEqual([])
    expect(await page.evaluate(() => localStorage.getItem('q3.metaConsent'))).toBe('no')
  })

  test('the privacy page shows the choice and lets it be changed', async ({ page }) => {
    await withPixelId(page)
    await page.goto('/privacy/#meta')
    const control = page.locator('[data-consent-control]')
    await expect(control).toBeVisible()
    await expect(control.locator('[data-consent-status]')).toHaveText(
      'You have not made a choice on this device.',
    )
    await control.getByRole('button', { name: 'Yes, that’s fine' }).click()
    await expect(control.locator('[data-consent-status]')).toHaveText(
      'Your choice on this device: yes, we may tell Meta.',
    )
    await control.getByRole('button', { name: 'No thanks' }).click()
    expect(await page.evaluate(() => localStorage.getItem('q3.metaConsent'))).toBe('no')
  })

  test('without an id the privacy page shows no control', async ({ page }) => {
    await page.goto('/privacy/#meta')
    await expect(page.locator('[data-consent-control]')).toBeHidden()
    await expect(page.locator('#meta-heading')).toHaveText('Meta')
  })
})

test('the yes and no pages: axe clean and no sideways scroll at 390 and 1280', async ({ page }) => {
  await withPixelId(page)
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    for (const url of [`${YES}?calc=${ID}`, `${NO}?reason=area&calc=${ID}`]) {
      await page.goto(url)
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
      expect(
        r.violations
          .filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => v.id),
        url,
      ).toEqual([])
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
        url,
      ).toBeLessThanOrEqual(0)
    }
  }
})

test('the yes and no pages are not in the sitemap', async ({ request }) => {
  const xml = await (await request.get('/sitemap.xml')).text()
  expect(xml).not.toContain('next-step')
  expect(xml).not.toContain('not-yet')
})
