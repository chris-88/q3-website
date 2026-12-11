import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { fixtureCalculation } from '../src/lib/calculator/fixture'

const ID = fixtureCalculation.id
const NO = '/price-calculator/not-yet/'
const NOT_SENT = 'That didn’t send. Please try again, or ring us.'

interface Reply {
  status?: number
  json?: unknown
  delayMs?: number
}

/** The backend's `follow_up` (docs/calculator.md); never the real one. */
async function mockFollowUp(page: Page, replies: Reply[] = [{}]) {
  const bodies: Record<string, unknown>[] = []
  await page.route('**/functions/v1/calculator', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown>
    bodies.push(body)
    const r = replies[Math.min(bodies.length - 1, replies.length - 1)] ?? {}
    if (r.delayMs) await new Promise((res) => setTimeout(res, r.delayMs))
    await route.fulfill({ status: r.status ?? 200, json: r.json ?? { ok: true } })
  })
  return bodies
}

const form = (page: Page) => page.locator('[data-follow-up]')

async function fill(page: Page, v: { name?: string; phone?: string; email?: string } = {}) {
  await page.getByLabel('Name').fill(v.name ?? 'Aoife')
  if (v.phone !== undefined) await page.getByLabel('Phone', { exact: true }).fill(v.phone)
  if (v.email !== undefined) await page.getByLabel('Email').fill(v.email)
  await page.getByRole('radio', { name: 'In about 6 months' }).check()
}

for (const reason of ['timing', 'budget']) {
  test(`the form shows for ${reason} with a calculation`, async ({ page }) => {
    await mockFollowUp(page)
    await page.goto(`${NO}?reason=${reason}&calc=${ID}`)
    await expect(form(page)).toBeVisible()
    await expect(
      page.getByRole('heading', { name: 'Want us to check in when you’re closer?' }),
    ).toBeVisible()
    await expect(page.getByLabel('Name')).toHaveAttribute('autocomplete', 'name')
    const phone = page.getByLabel('Phone', { exact: true })
    await expect(phone).toHaveAttribute('type', 'tel')
    await expect(phone).toHaveAttribute('autocomplete', 'tel')
    await expect(page.getByLabel('Email')).toHaveAttribute('autocomplete', 'email')
    for (const r of await page.getByRole('radio').all()) await expect(r).not.toBeChecked()
    await expect(page.getByRole('button', { name: 'Ask us to get in touch' })).toBeEnabled()
    await expect(
      page.getByText(
        'We’ll use this to contact you once about your renovation, and for nothing else.',
      ),
    ).toBeVisible()
    await expect(page.getByText('Think we’ve got this wrong? Book a call anyway.')).toBeVisible()
  })
}

for (const q of [
  'reason=area&calc=' + ID,
  'reason=rent&calc=' + ID,
  'reason=timing',
  'reason=budget',
]) {
  test(`no form for ${q}`, async ({ page }) => {
    const bodies = await mockFollowUp(page)
    await page.goto(`${NO}?${q}`)
    await expect(page.locator('h1:visible')).toBeVisible()
    await expect(form(page)).toBeHidden()
    expect(bodies).toEqual([])
  })
}

test('sends follow_up and the thanks replaces the form and takes focus', async ({ page }) => {
  const bodies = await mockFollowUp(page, [{ delayMs: 400 }])
  await page.goto(`${NO}?reason=timing&calc=${ID}`)
  await fill(page, { phone: '087 123 4567' })
  await page.getByLabel('A short note').fill(' Kitchen first. ')
  const button = page.getByRole('button', { name: 'Ask us to get in touch' })
  await button.click()
  await expect(page.getByRole('button', { name: 'Sending…' })).toBeDisabled()
  const thanks = page.getByText('Thanks. We’ll be in touch around then.')
  await expect(thanks).toBeVisible()
  await expect(thanks).toBeFocused()
  await expect(thanks).toBeInViewport()
  await expect(page.locator('[data-follow-up] form')).toBeHidden()
  expect(bodies).toEqual([
    {
      action: 'follow_up',
      id: ID,
      name: 'Aoife',
      phone: '087 123 4567',
      when: '6m',
      note: 'Kitchen first.',
    },
  ])
  await expect(page.getByText('Think we’ve got this wrong? Book a call anyway.')).toBeVisible()
  const stored = await page.evaluate(() => [
    localStorage.length,
    sessionStorage.length,
    document.cookie,
  ])
  expect(stored).toEqual([0, 0, ''])
})

test('one of phone or email is required, shown on the pair', async ({ page }) => {
  const bodies = await mockFollowUp(page)
  await page.goto(`${NO}?reason=budget&calc=${ID}`)
  await page.getByRole('button', { name: 'Ask us to get in touch' }).click()
  await expect(page.getByText('Please add your name.')).toBeVisible()
  await expect(page.getByText('Please choose when to get in touch.')).toBeVisible()
  await expect(page.getByLabel('Name')).toBeFocused()
  await fill(page)
  await page.getByRole('button', { name: 'Ask us to get in touch' }).click()
  const contact = page.getByText('Please add a phone number or an email address.')
  await expect(contact).toBeVisible()
  await expect(page.getByText('Please add your name.')).toBeHidden()
  const phone = page.getByLabel('Phone', { exact: true })
  await expect(phone).toBeFocused()
  await expect(phone).toHaveAttribute('aria-invalid', 'true')
  await expect(phone).toHaveAccessibleDescription(/Please add a phone number or an email address\./)
  await expect(page.getByRole('group', { name: 'Phone or email' })).toHaveAccessibleDescription(
    /We need one of them\. Please add a phone number/,
  )
  expect(bodies).toEqual([])
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
})

test('a server 422 shows on the field it names', async ({ page }) => {
  await mockFollowUp(page, [
    { status: 422, json: { error: 'invalid', field: 'email' } },
    { status: 422, json: { error: 'invalid', field: 'contact' } },
  ])
  await page.goto(`${NO}?reason=timing&calc=${ID}`)
  await fill(page, { email: 'aoife@example.com' })
  await page.getByRole('button', { name: 'Ask us to get in touch' }).click()
  const email = page.getByLabel('Email')
  await expect(email).toHaveAttribute('aria-invalid', 'true')
  await expect(email).toHaveAccessibleDescription(/Please check the email address\./)
  await expect(email).toBeFocused()
  await expect(email).toHaveValue('aoife@example.com')
  await expect(page.getByText(NOT_SENT)).toBeHidden()
  await page.getByRole('button', { name: 'Ask us to get in touch' }).click()
  await expect(page.getByText('Please add a phone number or an email address.')).toBeVisible()
  await expect(page.getByText('Please check the email address.')).toBeHidden()
})

for (const [what, reply] of [
  ['a server error', { status: 500, json: { error: 'server_error' } }],
  ['an unknown calculation', { status: 404, json: { error: 'unknown_calculation' } }],
  ['not eligible', { status: 409, json: { error: 'not_eligible' } }],
  ['a 422 on the id', { status: 422, json: { error: 'invalid', field: 'id' } }],
] as const) {
  test(`${what}: keeps what was typed and says it didn't send`, async ({ page }) => {
    await mockFollowUp(page, [reply, {}])
    await page.goto(`${NO}?reason=timing&calc=${ID}`)
    await fill(page, { name: 'Aoife Byrne', phone: '01 234 5678' })
    await page.getByRole('button', { name: 'Ask us to get in touch' }).click()
    await expect(page.getByRole('alert')).toHaveText(NOT_SENT)
    await expect(page.getByLabel('Name')).toHaveValue('Aoife Byrne')
    await expect(page.getByLabel('Phone', { exact: true })).toHaveValue('01 234 5678')
    await expect(page.getByRole('radio', { name: 'In about 6 months' })).toBeChecked()
    await expect(page.getByRole('button', { name: 'Ask us to get in touch' })).toBeEnabled()
    await page.getByRole('button', { name: 'Ask us to get in touch' }).click()
    await expect(page.getByText('Thanks. We’ll be in touch around then.')).toBeFocused()
  })
}

test('the privacy page explains the follow-up', async ({ page }) => {
  await page.goto('/privacy/#follow-up')
  const s = page.locator('#follow-up')
  await expect(s).toContainText('contact you once about your renovation')
  await expect(s).toContainText('up to 13 months')
  await expect(s).toContainText('delete them sooner')
})
