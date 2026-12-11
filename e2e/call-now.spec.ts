import { expect, test, type Page } from './fixtures'

const API = 'https://api.chrisquinn.ie/q3-interiors'
const KEY = 'test-anon-key'
const TEL = 'tel:0872392436'

/** Serves the pages as built with the backend's address and key, whatever the local build had. */
async function withBackend(page: Page) {
  await page.route(/^http:\/\/127\.0\.0\.1:\d+\/[^.]*$/, async (route) => {
    if (route.request().resourceType() !== 'document') return route.fallback()
    const res = await route.fetch()
    const html = (await res.text())
      .replace(/data-api(="[^"]*")?(?=[\s>])/g, `data-api="${API}"`)
      .replace(/data-key(="[^"]*")?(?=[\s>])/g, `data-key="${KEY}"`)
    await route.fulfill({ response: res, body: html })
  })
}

interface Status {
  json?: unknown
  status?: number
  abort?: boolean
  delayMs?: number
}

/** The call-now function: GET answers the status, POST records the tap bodies. */
async function callNow(page: Page, s: Status) {
  const taps: { body: unknown; headers: Record<string, string> }[] = []
  await page.route('**/functions/v1/call-now', async (route) => {
    const req = route.request()
    if (req.method() === 'POST') {
      taps.push({ body: JSON.parse(req.postData() ?? '{}'), headers: req.headers() })
      return route.fulfill({ status: 204 })
    }
    if (s.delayMs) await new Promise((r) => setTimeout(r, s.delayMs))
    if (s.abort) return route.abort('failed')
    await route.fulfill({ status: s.status ?? 200, json: s.json ?? {} })
  })
  return taps
}

const open = (ms = 3_600_000) => ({
  json: {
    open: true,
    closes_at: new Date(Date.now() + ms).toISOString(),
    opens_at: null,
    checked_at: new Date().toISOString(),
  },
})

const hero = (page: Page) => page.locator('#book [data-call-now] a')

test.beforeEach(async ({ page }) => {
  await withBackend(page)
})

test('closed: no Call now anywhere', async ({ page }) => {
  await callNow(page, { json: { open: false, closes_at: null, opens_at: null, checked_at: '' } })
  for (const path of ['/', '/price-calculator/next-step/']) {
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('[data-call-now] a').filter({ visible: true })).toHaveCount(0)
  }
})

test('open: Call now under the booking tiles on a phone, a real tel link', async ({ page }) => {
  await callNow(page, open())
  await page.goto('/')
  const before = await page.locator('[data-appointment="call"]').first().boundingBox()
  await expect(hero(page)).toBeVisible()
  await expect(hero(page)).toHaveAttribute('href', TEL)
  await expect(hero(page)).toHaveAccessibleName('Call now')
  // The main button did not move when it arrived, and Call now sits below both tiles.
  const after = await page.locator('[data-appointment="call"]').first().boundingBox()
  expect(after?.y).toBe(before?.y)
  const visit = await page.locator('[data-appointment="visit"]').first().boundingBox()
  const call = await hero(page).boundingBox()
  expect(call && visit && call.y >= visit.y + visit.height).toBe(true)
  // Not in the phone header: no room beside Book at 320 or 390.
  await expect(page.locator('header [data-call-now] a').filter({ visible: true })).toHaveCount(0)
  await page.goto('/price-calculator/next-step/')
  await expect(page.locator('#book [data-call-now] a')).toHaveAccessibleName('Call now')
})

test('nothing shows before the answer is in', async ({ page }) => {
  await callNow(page, { ...open(), delayMs: 1500 })
  await page.goto('/')
  await expect(hero(page)).toBeHidden()
  await expect(hero(page)).toBeVisible({ timeout: 5000 })
})

for (const [what, s] of [
  ['a failed request', { abort: true }],
  ['a server error', { status: 500, json: { error: 'server_error' } }],
  ['a rate limit', { status: 429, json: { error: 'rate_limited' } }],
  ['an answer without a boolean open', { json: { open: 'true' } }],
  ['a closing time already passed', open(-1000)],
] as const) {
  test(`${what}: no button`, async ({ page }) => {
    await callNow(page, s)
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('[data-call-now] a').filter({ visible: true })).toHaveCount(0)
  })
}

test('the button goes at closing time', async ({ page }) => {
  await callNow(page, open(2500))
  await page.goto('/')
  await expect(hero(page)).toBeVisible()
  await expect(hero(page)).toBeHidden({ timeout: 6000 })
})

test('a tap is counted with the path and tags, and the call is not held up', async ({ page }) => {
  const taps = await callNow(page, open())
  await page.goto('/?utm_source=instagram&utm_campaign=spring&fbclid=abc')
  await expect(hero(page)).toBeVisible()
  // Record whether anything stopped the link, then stop it ourselves (no dialler in a test).
  await page.evaluate(() => {
    document.addEventListener('click', (e) => {
      ;(window as unknown as { held: boolean }).held = e.defaultPrevented
      e.preventDefault()
    })
  })
  const posted = page.waitForRequest((r) => r.url().endsWith('/call-now') && r.method() === 'POST')
  await hero(page).click()
  await posted
  expect(await page.evaluate(() => (window as unknown as { held: boolean }).held)).toBe(false)
  await expect.poll(() => taps.length).toBe(1)
  expect(taps[0]?.body).toEqual({
    action: 'tap',
    path: '/',
    utm: { source: 'instagram', medium: null, campaign: 'spring', content: null, term: null },
  })
  expect(taps[0]?.headers.apikey).toBe(KEY)
  expect(taps[0]?.headers.authorization).toBe(`Bearer ${KEY}`)
  expect(taps[0]?.headers['content-type']).toBe('application/json')
})

test('the status call carries the key; nothing is stored on the device', async ({
  page,
  context,
}) => {
  await callNow(page, open())
  const get = page.waitForRequest((r) => r.url().endsWith('/call-now') && r.method() === 'GET')
  await page.goto('/')
  const req = await get
  expect(req.url()).toBe(`${API}/functions/v1/call-now`)
  expect(req.headers().apikey).toBe(KEY)
  await expect(hero(page)).toBeVisible()
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0])
  expect(await context.cookies()).toEqual([])
})

test.describe('where a tap cannot dial', () => {
  test.use({ isMobile: false, hasTouch: false, viewport: { width: 1280, height: 900 } })

  test('the number is shown and the tap still counted, beside Book in the header', async ({
    page,
  }) => {
    const taps = await callNow(page, open())
    await page.goto('/')
    const header = page.locator('header [data-call-now] a')
    await expect(header).toBeVisible()
    await expect(header).toHaveAccessibleName('Call 087 239 2436')
    await expect(header).toHaveAttribute('href', TEL)
    await expect(hero(page)).toHaveAccessibleName('Call 087 239 2436')
    await page.evaluate(() => document.addEventListener('click', (e) => e.preventDefault()))
    await header.click()
    await expect.poll(() => taps.length).toBe(1)
  })
})

test('the privacy page says what a tap records', async ({ page }) => {
  await page.goto('/privacy/#call-now')
  await expect(page.locator('#call-now')).toContainText(
    'Taps on “Call now” are counted with the page and the campaign tags only; nothing is stored on your device.',
  )
})
