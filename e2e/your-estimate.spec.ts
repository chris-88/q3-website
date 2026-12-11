import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import video from '../src/data/your-estimate.json' with { type: 'json' }

const PATH = '/your-estimate/'

function builtPages(dir = 'dist'): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name)
    if (e.isDirectory()) return builtPages(p)
    return /\.(html|xml)$/.test(e.name) ? [p] : []
  })
}

test('the video page: the logo, one line and nothing to tap away to', async ({ page }) => {
  const res = await page.goto(PATH)
  expect(res?.status()).toBe(200)
  await expect(page).toHaveTitle('While we work out your estimate | Q3 Interiors')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex')
  await expect(page.locator('link[rel="canonical"]')).toHaveCount(0)
  await expect(page.locator('h1')).toHaveText('While we work out your estimate')
  await expect(page.getByRole('img', { name: 'Q3 Interiors' })).toBeVisible()
  // No menus, no links: the only link is the hidden "Skip to content".
  await expect(page.locator('nav')).toHaveCount(0)
  const hrefs = await page
    .locator('a[href]')
    .evaluateAll((as) => as.map((a) => a.getAttribute('href')))
  expect(hrefs).toEqual(['#main'])
  await expect(page.locator('footer')).toContainText('Q3 Interiors')
})

test('the video page has no serious accessibility problems and fits 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(PATH)
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()
  expect(r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')).toEqual([])
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  expect(overflow).toBe(false)
})

test('the video page is not in the sitemap and no other page links to it', async () => {
  const sitemap = readFileSync('dist/sitemap.xml', 'utf8')
  expect(sitemap).not.toContain('your-estimate')
  const linking = builtPages().filter(
    (f) =>
      f !== join('dist', 'your-estimate', 'index.html') &&
      readFileSync(f, 'utf8').includes('your-estimate'),
  )
  expect(linking).toEqual([])
})

if (video.ready) {
  test('the video: 4:5, native controls, inline, captions, no autoplay', async ({ page }) => {
    await page.goto(PATH)
    const v = page.locator('video[data-estimate-video]')
    await expect(v).toHaveAttribute('controls', '')
    await expect(v).toHaveAttribute('playsinline', '')
    await expect(v).toHaveAttribute('preload', 'metadata')
    await expect(v).toHaveAttribute('poster', video.poster)
    await expect(v).not.toHaveAttribute('autoplay')
    await expect(v.locator('track[kind="captions"]')).toHaveAttribute('src', video.captions)
    // Caption timings are estimated, so the track is offered, not switched on.
    await expect(v.locator('track')).not.toHaveAttribute('default')
    for (const p of [video.src, video.poster, video.captions]) {
      expect((await page.request.get(p)).status()).toBe(200)
    }
    // A phone: the full width less the gutters. An iPad either way and a desktop: centred.
    const box = async () => (await v.boundingBox())!
    expect((await box()).width).toBeGreaterThan(390 - 40)
    for (const [w, h] of [
      [820, 1180],
      [1180, 820],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width: w, height: h })
      const b = await box()
      expect(b.height).toBeLessThanOrEqual(h)
      expect(Math.abs(b.x + b.width / 2 - w / 2)).toBeLessThan(2)
      expect(b.width / b.height).toBeCloseTo(0.8, 1)
    }
  })
} else {
  test('until the video is ready the page says it will be here shortly', async ({ page }) => {
    await page.goto(PATH)
    await expect(page.getByText('The video will be here shortly.')).toBeVisible()
    await expect(page.locator('video')).toHaveCount(0)
  })
}
