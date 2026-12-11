import type { Page, Route } from '@playwright/test'
import { fixtureCalculation, fixtureConfig } from '../src/lib/calculator/fixture'

/** The one backend host the calculator page may call, and the function's path on it. */
export const CALCULATOR_HOST = 'api.chrisquinn.ie'
export const CALCULATOR_PATH = '/q3-interiors/functions/v1/calculator'
export const CALL_NOW_PATH = '/q3-interiors/functions/v1/call-now'

export interface MockOptions {
  config?: unknown
  calculation?: unknown
  /** HTTP status for `config` / `calculate` (default 200). */
  configStatus?: number
  calculateStatus?: number
  delayMs?: number
}

/**
 * Stubs the booking backend's `calculator` function, so e2e never writes to the real database.
 * Returns the request bodies the page sent, in order.
 */
export async function mockCalculator(page: Page, options: MockOptions = {}) {
  const bodies: Record<string, unknown>[] = []
  const handler = async (route: Route) => {
    const body = JSON.parse(route.request().postData() ?? '{}') as Record<string, unknown>
    bodies.push(body)
    if (options.delayMs) await new Promise((r) => setTimeout(r, options.delayMs))
    if (body.action === 'config') {
      const status = options.configStatus ?? 200
      await route.fulfill({ status, json: status === 200 ? (options.config ?? fixtureConfig) : {} })
      return
    }
    const status = options.calculateStatus ?? 200
    await route.fulfill({
      status,
      json: status === 200 ? (options.calculation ?? fixtureCalculation) : { error: 'x' },
    })
  }
  await page.route('**/functions/v1/calculator', handler)
  return bodies
}
