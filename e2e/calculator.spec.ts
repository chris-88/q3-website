import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { fixtureCalculation, fixtureExtension } from '../src/lib/calculator/fixture'
import { mockCalculator } from './calculator-mock'
import { BOOKING, PAGES } from './pages'

const CALC_PATH = '/price-calculator/'
const GUIDE =
  'A guide price, checked December 2026. It is not our price for your job: most jobs need a site visit before we can price them.'
const UNDER_BUTTON =
  'We save your answers and the range we show, without your name. If you book a call, we’ll see them.'
const tags = 'utm_source=q3website&utm_medium=referral&utm_content=calculator'

const heading = (page: Page) => page.locator('[data-step-heading]')
const next = (page: Page) => page.getByRole('button', { name: 'Continue' })
const see = (page: Page) => page.getByRole('button', { name: 'See the typical price' })

async function bathroomToStep3(page: Page) {
  await page.goto(CALC_PATH)
  await page.locator('label', { hasText: 'Bathroom' }).first().click()
  await next(page).click()
  await expect(heading(page)).toHaveText('How big is the bathroom?')
  await page.locator('label', { hasText: 'Typical' }).click()
  await next(page).click()
  await expect(heading(page)).toHaveText('What does the job include?')
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag22aa']).analyze()
  return r.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)
}

async function noSideways(page: Page) {
  return page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
}

test('a bathroom, start to finish: the request, the result and the booking links', async ({
  page,
}) => {
  const bodies = await mockCalculator(page)
  await bathroomToStep3(page)
  await expect(page.getByText(UNDER_BUTTON)).toBeVisible()
  await expect(page.getByRole('link', { name: 'How we use them' })).toHaveAttribute(
    'href',
    '/privacy/#calculator',
  )
  await page.locator('label', { hasText: 'Electrics and lighting' }).click()
  await see(page).click()

  // Focus moves to the result heading.
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
  await expect(heading(page)).toBeFocused()
  await expect(page.locator('[data-range]')).toContainText('€9,000 – €13,000')
  await expect(page.locator('[data-range]')).toContainText('VAT included')
  await expect(page.locator('[data-range]')).toContainText(
    'Typical bathroom, about 5 m², 6 of 7 usual parts',
  )
  await expect(page.locator('[data-guide]')).toHaveText(GUIDE)
  await expect(page.locator('[data-industry]')).toHaveCount(0)
  // The parts are rounded on their own and are never presented as adding up to the range.
  await expect(page.getByText('What each part typically costs')).toBeVisible()
  await expect(
    page.getByText(
      'Each part is rounded on its own, so the parts will not add up exactly to the range.',
    ),
  ).toBeVisible()
  await expect(page.locator('#calc-left-out + ul li')).toHaveText([
    'Electrics and lighting',
    'Structural work, planning and design fees',
  ])

  const calc = bodies.find((b) => b.action === 'calculate')
  expect(calc).toEqual({
    action: 'calculate',
    version: 2,
    from: 'calculator',
    utm: {
      source: 'q3website',
      medium: 'referral',
      campaign: null,
      content: 'calculator',
      term: null,
    },
    job: 'one_room',
    rooms: [
      {
        type: 'bathroom',
        size: { preset: 'typical' },
        parts: ['strip_out', 'plumbing', 'suite', 'wall_tiles', 'floor', 'plaster_paint'],
      },
    ],
  })

  // One filled button for the call, a quieter link for the visit, both with the calculation id.
  await expect(page.locator('main a.btn')).toHaveCount(1)
  await expect(page.locator('[data-book="call"]')).toHaveText('Talk it through: book a free call')
  await expect(page.locator('[data-book="call"]')).toHaveAttribute(
    'href',
    `${BOOKING}?appointment=call&project_type=Bathroom&calc=6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b&${tags}`,
  )
  await expect(page.locator('[data-book="visit"]')).toHaveText('Or book a site visit')
  await expect(page.locator('[data-book="visit"]')).toHaveAttribute(
    'href',
    `${BOOKING}?appointment=visit&project_type=Bathroom&calc=6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b&${tags}`,
  )
  await expect(
    page.getByText('We’ll see the range you saw here, so you won’t need to explain it again.'),
  ).toBeVisible()

  // Change my answers goes back to step 3 with the answers kept.
  await page.getByRole('button', { name: 'Change my answers' }).click()
  await expect(heading(page)).toHaveText('What does the job include?')
  await expect(
    page.locator('label', { hasText: 'Electrics and lighting' }).locator('input'),
  ).not.toBeChecked()
  await expect(page.locator('label', { hasText: 'Plumbing' }).locator('input')).toBeChecked()
})

test('never calls the figure an estimate or a quote, in any state', async ({ page }) => {
  await mockCalculator(page, { calculation: withIndustry })
  const texts: string[] = []
  await bathroomToStep3(page)
  texts.push(await page.locator('main').innerText())
  await see(page).click()
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
  texts.push(await page.locator('main').innerText())
  for (const t of texts)
    expect(t).not.toMatch(/estimat|quot|rough guide|guarantee|fixed price|cheapest|%/i)
})

const withIndustry = { ...fixtureCalculation, industry: { low_eur: 9500, high_eur: 14000 } }
const GUIDE_BOTH =
  'Guide prices, checked December 2026. Neither is our price for your job: most jobs need a site visit before we can price them.'

const SAME_JOB = 'Both are for the same job, to the same standard. VAT included.'
const WHY = [
  'LabourWe plan the work so each trade comes in when the job is ready for them, and nobody is paid to wait.',
  'MaterialsWe order what your job needs, when it needs it, so less is wasted or sent back.',
  'Running the jobOne person runs your job from the first visit to the finish, to one plan.',
  'Right first timeWe check each stage before the next one starts, so nothing has to be done twice.',
]
/** UX review 12's exact wording is allowed; these stay banned. */
const STILL_BANNED = /cheapest|cheaper|\bsave\b|saving|guarantee|%|estimat|quot|differen/i

test('with the industry figure: two ranges on one scale, the four items, the plural lines', async ({
  page,
}) => {
  await mockCalculator(page, { calculation: withIndustry })
  await bathroomToStep3(page)
  await see(page).click()
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
  const rows = page.locator('[data-compare] [data-row]')
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(0).locator('[data-label]')).toHaveText('Typical in Ireland')
  await expect(rows.nth(0).locator('[data-value]')).toHaveText('€9,500 – €14,000')
  await expect(rows.nth(1).locator('[data-label]')).toHaveText('Typical with Q3')
  await expect(rows.nth(1).locator('[data-value]')).toHaveText('€9,000 – €13,000')
  // Bars sit on the shared scale (a quarter of the combined spread each side) and are hidden.
  await expect(page.locator('[data-bar="industry"]')).toHaveAttribute(
    'style',
    'left:23.3%;width:60%',
  )
  await expect(page.locator('[data-bar="q3"]')).toHaveAttribute('style', 'left:16.7%;width:53.3%')
  for (const t of await page.locator('[data-bar]').all())
    await expect(t.locator('..')).toHaveAttribute('aria-hidden', 'true')
  await expect(page.locator('[data-same-job]')).toHaveText(SAME_JOB)
  await expect(page.locator('[data-summary]')).toContainText(
    'Typical bathroom, about 5 m², 7 of 7 usual parts',
  )
  await expect(page.locator('#calc-why')).toHaveText('How we keep the price down')
  await expect(page.locator('[data-why] li')).toHaveText(WHY)
  await expect(page.locator('[data-guide]')).toHaveText(GUIDE_BOTH)
  await expect(
    page.getByText('We’ll see the ranges you saw here, so you won’t need to explain them again.'),
  ).toBeVisible()
  await expect(page.locator('#calc-parts')).toHaveText('With Q3, part by part')
  // On a phone the four items come before the guide line and the button.
  const why = await page.locator('[data-why]').boundingBox()
  const guide = await page.locator('[data-guide]').boundingBox()
  expect(why!.y).toBeLessThan(guide!.y)
  expect(await page.locator('main').innerText()).not.toMatch(STILL_BANNED)
  expect(await axe(page)).toEqual([])
})

test('on desktop the four items sit beside the comparison and the button stays up', async ({
  page,
}) => {
  await mockCalculator(page, { calculation: withIndustry })
  await page.setViewportSize({ width: 1280, height: 900 })
  await bathroomToStep3(page)
  await see(page).click()
  const cmp = (await page.locator('[data-compare]').boundingBox())!
  const why = (await page.locator('[data-why]').boundingBox())!
  const call = (await page.locator('[data-book="call"]').boundingBox())!
  expect(why.x).toBeGreaterThan(cmp.x + cmp.width)
  expect(call.x).toBeLessThan(why.x)
  expect(call.y + call.height).toBeLessThan(900)
  // "Change my answers" joins the summary line.
  await expect(
    page.locator('[data-summary]').getByRole('button', { name: 'Change my answers' }),
  ).toBeVisible()
  await page.setViewportSize({ width: 320, height: 700 })
  expect(await noSideways(page)).toBeLessThanOrEqual(0)
})

test('when the two ranges are the same the heading says how we run your job', async ({ page }) => {
  await mockCalculator(page, {
    calculation: { ...fixtureCalculation, industry: { low_eur: 9000, high_eur: 13000 } },
  })
  await bathroomToStep3(page)
  await see(page).click()
  await expect(page.locator('#calc-why')).toHaveText('How we run your job')
  await expect(page.locator('[data-why] li')).toHaveText(WHY)
  await expect(page.locator('[data-bar="industry"]')).toHaveAttribute(
    'style',
    (await page.locator('[data-bar="q3"]').getAttribute('style')) ?? '',
  )
})

test('without the industry figure the result is unchanged: one range, the single guide line', async ({
  page,
}) => {
  await mockCalculator(page)
  await bathroomToStep3(page)
  await see(page).click()
  await expect(page.locator('[data-compare]')).toHaveCount(0)
  await expect(page.locator('[data-why]')).toHaveCount(0)
  await expect(page.locator('[data-range]')).toContainText('€9,000 – €13,000')
  await expect(page.locator('[data-guide]')).toHaveText(GUIDE)
  await expect(page.locator('#calc-parts')).toHaveText('What each part typically costs')
  const main = await page.locator('main').innerText()
  for (const w of ['Typical in Ireland', 'Typical with Q3', 'same standard', 'keep the price down'])
    expect(main).not.toContain(w)
  await expect(
    page.getByText('We’ll see the range you saw here, so you won’t need to explain it again.'),
  ).toBeVisible()
})

test('an extension with the industry figure: the scale, the four items, no breakdown', async ({
  page,
}) => {
  await mockCalculator(page, {
    calculation: { ...fixtureExtension, industry: { low_eur: 67000, high_eur: 85000 } },
  })
  await page.goto(`${CALC_PATH}?job=extension`)
  await page.locator('label', { hasText: 'Typical' }).click()
  await see(page).click()
  await expect(heading(page)).toHaveText('Extensions like this typically cost')
  await expect(page.locator('[data-row="industry"] [data-value]')).toHaveText('€67,000 – €85,000')
  await expect(page.locator('[data-row="q3"] [data-value]')).toHaveText('€64,000 – €81,000')
  await expect(page.locator('[data-summary]')).toContainText('Typical extension, about 25 m²')
  await expect(page.locator('#calc-parts')).toHaveCount(0)
  await expect(page.locator('#calc-why')).toHaveText('How we keep the price down')
})

test('?job= opens at the size step and &from= goes to the calculation', async ({ page }) => {
  const bodies = await mockCalculator(page)
  await page.goto(`${CALC_PATH}?job=kitchen&from=kitchen-costs-dublin`)
  await expect(heading(page)).toHaveText('How big is the kitchen?')
  await page.locator('label', { hasText: 'Small' }).click()
  await next(page).click()
  await see(page).click()
  await expect(heading(page)).toHaveText('Kitchens like this typically cost')
  expect(bodies.find((b) => b.action === 'calculate')).toMatchObject({
    job: 'one_room',
    from: 'blog:kitchen-costs-dublin',
    rooms: [{ type: 'kitchen', size: { preset: 'small' } }],
  })
  // Back from step 2 reaches step 1 with the job kept.
  await page.getByRole('button', { name: 'Change my answers' }).click()
  await page.getByRole('button', { name: 'Back' }).click()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.locator('label', { hasText: 'Kitchen' }).locator('input')).toBeChecked()
})

test('an unknown job in the link is ignored: step 1', async ({ page }) => {
  await mockCalculator(page)
  await page.goto(`${CALC_PATH}?job=loft_pod&from=../../etc`)
  await expect(heading(page)).toHaveText('What are you doing?')
})

test('draws only what it can use: unknown jobs, room types and parts are left out', async ({
  page,
}) => {
  await mockCalculator(page)
  await page.goto(CALC_PATH)
  const cards = page.locator('fieldset label')
  await expect(cards.locator('span.font-medium')).toHaveText([
    'Whole home renovation',
    'Bathroom',
    'Kitchen',
    'Another room',
    'Extension',
    'Attic conversion',
    'Garage conversion',
    'Several rooms',
  ])
  await page.locator('label', { hasText: 'Bathroom' }).click()
  await next(page).click()
  await page.locator('label', { hasText: 'Typical' }).click()
  await next(page).click()
  await expect(page.locator('fieldset input[type="checkbox"]')).toHaveCount(7)
})

test('campaign tags on the page go to the calculation and replace the defaults on the booking links', async ({
  page,
}) => {
  const bodies = await mockCalculator(page)
  await page.goto(`${CALC_PATH}?job=bathroom&utm_source=instagram&utm_campaign=bathrooms&fbclid=x`)
  await page.locator('label', { hasText: 'Small' }).click()
  await next(page).click()
  await see(page).click()
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
  expect(bodies.find((b) => b.action === 'calculate')).toMatchObject({
    utm: { source: 'instagram', medium: null, campaign: 'bathrooms', content: null, term: null },
  })
  await expect(page.locator('[data-book="call"]')).toHaveAttribute(
    'href',
    `${BOOKING}?appointment=call&project_type=Bathroom&calc=6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b&utm_source=instagram&utm_campaign=bathrooms`,
  )
})

test('whole home: a floor area and a level, not parts', async ({ page }) => {
  const bodies = await mockCalculator(page)
  await page.goto(CALC_PATH)
  await page.locator('label', { hasText: 'Whole home renovation' }).click()
  await next(page).click()
  await expect(heading(page)).toHaveText('How big is the home?')
  await page.getByLabel('Floor area (m²)').fill('900')
  await next(page).click()
  await expect(page.getByRole('alert')).toHaveText('Enter a size between 20 and 600 m².')
  await page.getByLabel('Floor area (m²)').fill('112')
  await expect(page.getByText('About 112 m²')).toBeVisible()
  await next(page).click()
  await expect(heading(page)).toHaveText('How much work does the home need?')
  await see(page).click()
  await expect(page.getByRole('alert')).toHaveText('Choose how much work the home needs.')
  await page.locator('label', { hasText: 'Full' }).click()
  await see(page).click()
  await expect(heading(page)).toHaveText('Homes like this typically cost')
  expect(bodies.find((b) => b.action === 'calculate')).toMatchObject({
    job: 'whole_home',
    home: { level: 'full', m2: 112 },
  })
  await expect(page.locator('[data-book="call"]')).toHaveAttribute(
    'href',
    /project_type=Whole%20home%20renovation&calc=6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b/,
  )
})

test('several rooms: counters, a size each, parts per room', async ({ page }) => {
  const bodies = await mockCalculator(page)
  await page.goto(CALC_PATH)
  await page.locator('label', { hasText: 'Several rooms' }).click()
  await next(page).click()
  await expect(heading(page)).toHaveText('Which rooms?')
  await next(page).click()
  await expect(page.getByRole('alert')).toHaveText('Add at least one room.')
  await page.getByRole('button', { name: 'One more: bathroom' }).click()
  await page.getByRole('button', { name: 'One more: bathroom' }).click()
  await page.getByRole('button', { name: 'One more: kitchen' }).click()
  await page.getByLabel('Size of each: kitchen').selectOption('large')
  await next(page).click()
  await expect(page.locator('legend')).toHaveText(['Bathroom', 'Kitchen'])
  await see(page).click()
  await expect(heading(page)).toHaveText('Rooms like these typically cost')
  const calc = bodies.find((b) => b.action === 'calculate') as {
    rooms: { type: string; size: unknown }[]
  }
  expect(calc.rooms.map((r) => r.type)).toEqual(['bathroom', 'bathroom', 'kitchen'])
  expect(calc.rooms[2]?.size).toEqual({ preset: 'large' })
})

test('several rooms stops at the most rooms the backend allows', async ({ page }) => {
  await mockCalculator(page)
  await page.goto(`${CALC_PATH}?job=several_rooms`)
  for (let i = 0; i < 8; i++) await page.getByRole('button', { name: 'One more: kitchen' }).click()
  await expect(page.getByRole('button', { name: 'One more: bathroom' })).toBeDisabled()
  await expect(page.getByText('Up to 8 rooms.')).toBeVisible()
})

test('a price list that changed underneath: says so, reloads it, keeps the answers', async ({
  page,
}) => {
  let first = true
  await mockCalculator(page)
  await page.route('**/functions/v1/calculator', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as { action: string }
    if (body.action === 'calculate' && first) {
      first = false
      return route.fulfill({
        status: 422,
        json: { error: 'unknown_option', field: 'rooms.0.parts.1' },
      })
    }
    return route.fallback()
  })
  await bathroomToStep3(page)
  await see(page).click()
  await expect(page.getByRole('alert')).toContainText('Our price list has just been updated.')
  await see(page).click()
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
})

test('too many tries: the contract’s wording', async ({ page }) => {
  await mockCalculator(page, { calculateStatus: 429 })
  await bathroomToStep3(page)
  await see(page).click()
  await expect(page.getByRole('alert')).toContainText('Please try again in a while.')
})

test('a failed calculation keeps the answers, says so plainly, and tries again', async ({
  page,
}) => {
  let fail = true
  // Registered after the stub, so it runs first and falls back to the stub for config.
  await mockCalculator(page)
  await page.route('**/functions/v1/calculator', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as { action: string }
    if (body.action === 'config') return route.fallback()
    if (fail) return route.fulfill({ status: 500, json: {} })
    return route.fulfill({ json: fixtureCalculation })
  })
  await bathroomToStep3(page)
  await page.locator('label', { hasText: 'Floor' }).click()
  await see(page).click()
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('We could not work out the price.')
  await expect(alert).toContainText('Your answers are kept: try again.')
  await expect(alert).toBeFocused()
  await expect(page.locator('label', { hasText: 'Floor' }).locator('input')).not.toBeChecked()
  fail = false
  await see(page).click()
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
})

test('a slow calculation shows that it is working, then the result', async ({ page }) => {
  await mockCalculator(page, { delayMs: 1500 })
  await bathroomToStep3(page)
  await see(page).click()
  await expect(page.getByRole('button', { name: 'Working it out…' })).toBeVisible()
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost', { timeout: 10_000 })
})

test('a result without an id still offers the call, but does not promise we saw it', async ({
  page,
}) => {
  await mockCalculator(page, { calculation: { ...fixtureCalculation, id: null } })
  await bathroomToStep3(page)
  await see(page).click()
  await expect(page.locator('[data-book="call"]')).toHaveAttribute(
    'href',
    `${BOOKING}?appointment=call&project_type=Bathroom&${tags}`,
  )
  await expect(page.getByText('We’ll see the range you saw here')).toHaveCount(0)
})

test('when the calculator cannot load, it says so, offers a call, and can try again', async ({
  page,
}) => {
  let fail = true
  await mockCalculator(page)
  await page.route('**/functions/v1/calculator', async (route) => {
    if (fail) return route.abort('failed')
    return route.fallback()
  })
  await page.goto(CALC_PATH)
  await expect(page.getByRole('alert')).toContainText('The price calculator did not load.')
  await expect(page.getByRole('link', { name: 'book a free call' })).toHaveAttribute(
    'href',
    `${BOOKING}?appointment=call&${tags}`,
  )
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(heading(page)).toHaveText('What are you doing?')
})

test('keyboard only: choose, continue, and land on the result', async ({ page }) => {
  await mockCalculator(page)
  await page.goto(`${CALC_PATH}?job=bathroom`)
  await expect(heading(page)).toHaveText('How big is the bathroom?')
  await page.locator('input[name="calc-size"]').first().focus()
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('input[name="calc-size"]').nth(1)).toBeChecked()
  await next(page).focus()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toBeFocused()
  await see(page).focus()
  await page.keyboard.press('Enter')
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
  await expect(heading(page)).toBeFocused()
})

test('every step and the result: axe clean and no sideways scroll at 320px', async ({ page }) => {
  await mockCalculator(page)
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto(CALC_PATH)
  expect(await axe(page)).toEqual([])
  expect(await noSideways(page)).toBeLessThanOrEqual(0)
  await page.locator('label', { hasText: 'Bathroom' }).first().click()
  await next(page).click()
  await page.getByRole('button', { name: 'I know the size' }).click()
  expect(await axe(page)).toEqual([])
  expect(await noSideways(page)).toBeLessThanOrEqual(0)
  await page.getByLabel('Length (m)').fill('2.5')
  await page.getByLabel('Width (m)').fill('2')
  await next(page).click()
  expect(await axe(page)).toEqual([])
  expect(await noSideways(page)).toBeLessThanOrEqual(0)
  await see(page).click()
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
  expect(await axe(page)).toEqual([])
  expect(await noSideways(page)).toBeLessThanOrEqual(0)
})

test('nothing is stored on the device', async ({ page, context }) => {
  await mockCalculator(page)
  await bathroomToStep3(page)
  await see(page).click()
  await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
  const storage = await page.evaluate(() => [localStorage.length, sessionStorage.length])
  expect(storage).toEqual([0, 0])
  expect(await context.cookies()).toEqual([])
})

test('no page but the calculator loads the calculator script', async ({ page }) => {
  await mockCalculator(page)
  for (const path of PAGES.filter((p) => p !== CALC_PATH)) {
    await page.goto(path)
    const scripts = await page.$$eval('script[src]', (s) =>
      s.map((e) => e.getAttribute('src') ?? ''),
    )
    for (const src of scripts) {
      expect(src, path).toMatch(/^\/_assets\//)
      expect(src, path).not.toMatch(/calculator/i)
    }
  }
})

test('eight choices on step 1 fit a 320px phone in one column of 48px cards', async ({ page }) => {
  await mockCalculator(page)
  await page.setViewportSize({ width: 320, height: 700 })
  await page.goto(CALC_PATH)
  const cards = page.locator('fieldset label')
  await expect(cards).toHaveCount(8)
  const boxes = await cards.evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))
  for (const b of boxes) {
    expect(b.height).toBeGreaterThanOrEqual(47.5)
    expect(b.right).toBeLessThanOrEqual(320)
  }
  // One column: every card starts at the same left edge.
  expect(new Set(boxes.map((b) => Math.round(b.left))).size).toBe(1)
  expect(await noSideways(page)).toBeLessThanOrEqual(0)
})

test('an extension: two steps, its one part sent, a plain result and the right booking type', async ({
  page,
}) => {
  const bodies = await mockCalculator(page, { calculation: fixtureExtension })
  await page.goto(CALC_PATH)
  await page.locator('label', { hasText: 'Extension' }).click()
  await next(page).click()
  await expect(heading(page)).toHaveText('How big is the extension?')
  await expect(page.getByText('Step 2 of 2')).toBeVisible()
  await expect(next(page)).toHaveCount(0)
  await expect(page.getByText(UNDER_BUTTON)).toBeVisible()
  await page.locator('label', { hasText: 'Typical' }).click()
  await see(page).click()

  await expect(heading(page)).toHaveText('Extensions like this typically cost')
  await expect(heading(page)).toBeFocused()
  await expect(page.locator('[data-range]')).toContainText('€64,000 – €81,000')
  await expect(page.locator('[data-range]')).toContainText('Typical extension, about 25 m²')
  await expect(page.locator('[data-range]')).not.toContainText('usual parts')
  // One part is not broken down.
  await expect(page.locator('#calc-parts')).toHaveCount(0)
  await expect(page.locator('#calc-left-out + ul li')).toHaveText([
    'Professional fees, planning and design',
    'A kitchen or bathroom fitted inside (priced as its own room)',
  ])
  expect(bodies.find((b) => b.action === 'calculate')).toMatchObject({
    job: 'one_room',
    rooms: [{ type: 'extension', size: { preset: 'typical' }, parts: ['build'] }],
  })
  await expect(page.locator('[data-book="call"]')).toHaveAttribute(
    'href',
    `${BOOKING}?appointment=call&project_type=Extension&calc=${fixtureExtension.id}&${tags}`,
  )
  // Change my answers goes back to the size step.
  await page.getByRole('button', { name: 'Change my answers' }).click()
  await expect(heading(page)).toHaveText('How big is the extension?')
  expect(await axe(page)).toEqual([])
})

test('a garage conversion books as something else; ?job=attic opens at its size step', async ({
  page,
}) => {
  await mockCalculator(page, { calculation: fixtureExtension })
  await page.goto(`${CALC_PATH}?job=garage`)
  await expect(heading(page)).toHaveText('How big is the garage conversion?')
  await page.locator('label', { hasText: 'Small' }).click()
  await see(page).click()
  await expect(heading(page)).toHaveText('Garage conversions like this typically cost')
  await expect(page.locator('[data-book="call"]')).toHaveAttribute(
    'href',
    /project_type=Something%20else&calc=/,
  )
  await page.goto(`${CALC_PATH}?job=attic`)
  await expect(heading(page)).toHaveText('How big is the attic conversion?')
})

test('several rooms with an extension and a kitchen: parts only for the kitchen', async ({
  page,
}) => {
  const bodies = await mockCalculator(page)
  await page.goto(`${CALC_PATH}?job=several_rooms`)
  await page.getByRole('button', { name: 'One more: extension' }).click()
  await page.getByRole('button', { name: 'One more: kitchen' }).click()
  await next(page).click()
  await expect(page.locator('legend')).toHaveText(['Kitchen'])
  await see(page).click()
  await expect(heading(page)).toHaveText('Rooms like these typically cost')
  expect(bodies.find((b) => b.action === 'calculate')).toMatchObject({
    job: 'several_rooms',
    rooms: [
      {
        type: 'kitchen',
        parts: ['strip_out', 'units', 'plumbing_electrics', 'splashback', 'floor', 'plaster_paint'],
      },
      { type: 'extension', parts: ['build'] },
    ],
  })
})

test('an extension, attic or garage says what moves its own price, not a bathroom’s', async ({
  page,
}) => {
  await mockCalculator(page, { calculation: fixtureExtension })
  await page.goto(`${CALC_PATH}?job=extension`)
  await page.locator('label', { hasText: 'Typical' }).click()
  await see(page).click()
  const moves = page.locator('#calc-moves + ul li')
  await expect(moves).toHaveText([
    'The ground and the foundations',
    'Opening up the back of the house, and any steel to hold it',
    'Drains, water and power brought to the new room',
    'The finish you choose inside',
    'Access, parking and how materials get to the back',
  ])
  await page.goto(`${CALC_PATH}?job=attic`)
  await page.locator('label', { hasText: 'Typical' }).click()
  await see(page).click()
  await expect(moves.first()).toHaveText('Where the stairs can go')
  await expect(page.locator('#calc-moves + ul')).not.toContainText(/toilet|tiles/)
  await page.goto(`${CALC_PATH}?job=garage`)
  await page.locator('label', { hasText: 'Typical' }).click()
  await see(page).click()
  await expect(moves.first()).toHaveText('Raising and insulating the floor')
})

test('"Change my answers" shows once at every width, with and without the comparison', async ({
  page,
}) => {
  const visible = () =>
    page
      .locator('[data-change-answers]')
      .evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).length)
  await mockCalculator(page, { calculation: withIndustry })
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await bathroomToStep3(page)
    await see(page).click()
    await expect(heading(page)).toHaveText('Bathrooms like this typically cost')
    expect(await visible(), `with comparison at ${width}px`).toBe(1)
    // On desktop it joins the summary line; on a phone it sits on its own line.
    const inSummary = page.locator('[data-summary] [data-change-answers]')
    if (width === 1280) await expect(inSummary).toBeVisible()
    else await expect(inSummary).toBeHidden()
  }
})

test('"Change my answers" shows once when the comparison is switched off', async ({ page }) => {
  await mockCalculator(page)
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await bathroomToStep3(page)
    await see(page).click()
    const n = await page
      .locator('[data-change-answers]')
      .evaluateAll((els) => els.filter((e) => (e as HTMLElement).offsetParent !== null).length)
    expect(n, `switched off at ${width}px`).toBe(1)
  }
})
