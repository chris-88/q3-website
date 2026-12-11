import { test as base } from '@playwright/test'

export { expect, type Page } from '@playwright/test'

/** The call-now status: closed unless a test routes it again (the later route wins). */
export const CLOSED = {
  open: false,
  closes_at: null,
  opens_at: null,
  checked_at: '2026-12-11T18:30:00.000Z',
}

/**
 * Every test gets a fake "Call now" backend, closed, so the pages never ask the real one.
 */
export const test = base.extend<{ callNowClosed: void }>({
  callNowClosed: [
    async ({ page }, use) => {
      await page.route('**/functions/v1/call-now', (r) => r.fulfill({ json: CLOSED }))
      await use()
    },
    { auto: true },
  ],
})
