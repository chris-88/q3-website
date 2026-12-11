import { existsSync, readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from './fixtures'
import { CALCULATOR_HOST, CALCULATOR_PATH, CALL_NOW_PATH, mockCalculator } from './calculator-mock'
import { BOOKING, HOMEOWNER_PAGES, PAGES, PROJECT_LINKS, bookingHrefs, site, slugs } from './pages'

// The calculator page calls the booking backend; every test here gets the stub, never the real one.
test.beforeEach(async ({ page }) => {
  await mockCalculator(page)
})

test.describe('every page', () => {
  for (const path of PAGES) {
    test(`${path} returns, has one h1, a title and a canonical URL`, async ({ page }) => {
      const res = await page.goto(path)
      expect(res?.status()).toBe(200)
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page).toHaveTitle(/Q3 Interiors/)
      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href')
      expect(canonical).toBe(`https://q3interiors.ie${path}`)
      expect(await page.locator('meta[name="description"]').getAttribute('content')).toBeTruthy()
      expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toMatch(
        /^https:\/\/q3interiors\.ie\//,
      )
    })
  }

  test('an unknown address gets the 404 page', async ({ page }) => {
    const res = await page.goto('/no-such-page/')
    expect(res?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText("We can't find that page.")
  })

  test('sitemap lists every page and robots points at it', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text()
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])
    expect(locs).toEqual(PAGES.map((p) => `https://q3interiors.ie${p}`))
    const robots = await (await request.get('/robots.txt')).text()
    expect(robots).toContain('Sitemap: https://q3interiors.ie/sitemap.xml')
    // The preview server does not serve extensionless files; check the build output directly.
    expect(readFileSync('dist/CNAME', 'utf8').trim()).toBe('q3interiors.ie')
    expect(existsSync('dist/.nojekyll')).toBe(true)
  })
})

test.describe('phase 1 scope', () => {
  // Prices and the planner are not on the homeowner pages; /for-trades/ is checked on its own.
  const banned =
    /contractor|subcontract|tradesperson|partner|planner|day rate|€|\bEUR\b|\d+\s?k\b|fixed price|guarantee|on time|construction confidence|full quote|formal quote|quotation|estimated range|rough guide|fully insured|indicative|one team/i

  for (const path of [...HOMEOWNER_PAGES, '/no-such-page/']) {
    test(`${path} has no contractor, price or planner content`, async ({ page }) => {
      await page.goto(path)
      const text = await page.locator('body').innerText()
      expect(text).not.toMatch(banned)
      const html = await page.content()
      expect(html).not.toMatch(/contractor|planner|homeowners/i)
    })
  }
})

test.describe('the price calculator in the header and on the pages', () => {
  for (const width of [320, 390, 1280]) {
    test(`every page's header leads with Price calculator at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      for (const path of [...PAGES, '/price-calculator/next-step/', '/price-calculator/not-yet/']) {
        await page.goto(path)
        const links = page.locator('header nav a:not(.btn)').filter({ visible: true })
        expect(
          (await links.allInnerTexts()).map((t) => t.trim()),
          path,
        ).toEqual(['Price calculator', 'Our work', 'For trades'])
        await expect(links.first()).toHaveAttribute('href', '/price-calculator/')
        const current = await links.first().getAttribute('aria-current')
        expect(current, path).toBe(path.startsWith('/price-calculator/') ? 'page' : null)
        await expect(page.locator('header a.btn').filter({ visible: true })).toHaveCount(1)
      }
    })
  }

  test('the home page offers the calculator high on the page, after the booking choices', async ({
    page,
  }) => {
    await page.goto('/')
    const prompt = page.locator('main [data-calculator-prompt]')
    await expect(prompt).toHaveAttribute('href', '/price-calculator/')
    await expect(prompt).toContainText('See what jobs like yours typically cost')
    await expect(prompt).toContainText('Three questions. No name or number needed.')
    const book = await page.locator('#book').boundingBox()
    const box = await prompt.boundingBox()
    expect(book && box && box.y >= book.y + book.height).toBe(true)
    expect(box && box.y + box.height <= 844 * 1.6).toBe(true)
  })

  test('the services that the calculator prices link to it with the job chosen', async ({
    page,
  }) => {
    await page.goto('/')
    const links = page.locator('[data-job-link]')
    expect(
      await links.evaluateAll((as) =>
        as.map((a) => [a.textContent?.trim(), a.getAttribute('href')]),
      ),
    ).toEqual([
      ['See what a kitchen typically costs', '/price-calculator/?job=kitchen'],
      ['See what a bathroom typically costs', '/price-calculator/?job=bathroom'],
      ['See what several rooms typically cost', '/price-calculator/?job=several_rooms'],
      ['See what a whole-home renovation typically costs', '/price-calculator/?job=whole_home'],
      ['See what an extension typically costs', '/price-calculator/?job=extension'],
      ['See what an attic conversion typically costs', '/price-calculator/?job=attic'],
    ])
  })

  test('kitchen and bathroom projects link to their job; others do not', async ({ page }) => {
    const want: Record<string, string | null> = {
      fairview: 'kitchen',
      castleknock: 'bathroom',
      'fitzwilliam-bathroom': 'bathroom',
      'fitzwilliam-office': null,
      donabate: null,
      adelaide: null,
    }
    for (const [slug, job] of Object.entries(want)) {
      await page.goto(`/our-work/${slug}/`)
      const link = page.locator('[data-job-link]')
      if (job) await expect(link).toHaveAttribute('href', `/price-calculator/?job=${job}`)
      else await expect(link).toHaveCount(0)
    }
    await page.goto('/our-work/')
    await expect(page.locator('main [data-calculator-prompt]')).toHaveText(
      'See what jobs like these typically cost',
    )
  })

  test('a job link opens the calculator with that job chosen', async ({ page }) => {
    await page.goto('/')
    await page.locator('[data-job-link="kitchen"]').click()
    await expect(page).toHaveURL(/\/price-calculator\/\?job=kitchen$/)
    await expect(page.locator('[data-step-heading]')).toHaveText('How big is the kitchen?')
  })
})

test.describe('for trades', () => {
  test('the page offers the estimating tool and nothing else', async ({ page }) => {
    await page.goto('/for-trades/')
    const main = page.locator('main')
    await expect(page.locator('h1')).toHaveText('Do the work. Not the paperwork.')
    // One filled button, to the tool, with nothing added to the link.
    const buttons = main.locator('a.btn')
    await expect(buttons).toHaveCount(1)
    await expect(buttons).toHaveText('Try the estimating tool')
    await expect(buttons).toHaveAttribute('href', 'https://est.q3interiors.ie/')
    await expect(main.locator('[data-cost]')).toHaveText(
      'Your first 3 estimates are free. After that, €1 per estimate, charged only when your customer opens it. Put €10 in and we add €10: that is 20 estimates. No subscription.',
    )
    await expect(main.locator('[data-topups-status]')).toHaveText('Top-ups are in testing.')
    await expect(main.locator('[data-free-line]')).toHaveText('Your first 3 estimates are free.')
    await expect(page.locator('meta[name="description"]')).toHaveAttribute(
      'content',
      /Your first 3 estimates are free\.$/,
    )
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute(
      'content',
      /Your first 3 estimates are free\.$/,
    )
    // The only figures (not counting the name Q3) are the approved ones: 3 free, €1 each, €10 plus €10, 20 estimates.
    const figures = ((await main.innerText()).match(/(?<![A-Za-z])€?\d+/g) ?? []).toSorted()
    expect(figures).toEqual(['01', '02', '03', '20', '3', '3', '€1', '€10', '€10'].toSorted())
    await expect(main).toContainText('It is clearly an estimate, not a quote.')
    const text = await main.innerText()
    // Nothing about working with or through Q3, no rates, no counts per top-up, no untested claims.
    expect(text).not.toMatch(
      /contractor|subcontract|partner|work offer|through Q3|with Q3|calculator|rate|minute|cheaper|than |compared|instead of|planner|rough guide|fixed|quotation|guarantee|save|saving|em dash|—/i,
    )
    // No booking links on this page.
    expect(await bookingHrefs(page)).toEqual([])
  })

  test('For trades is in the footer everywhere and in the header at every width', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(
      page.getByRole('navigation', { name: 'Footer' }).getByRole('link', { name: 'For trades' }),
    ).toHaveAttribute('href', '/for-trades/')
    const header = page.locator('header')
    for (const width of [320, 360, 390, 480, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      for (const path of ['/', '/for-trades/']) {
        await page.goto(path)
        const links = header.getByRole('link').filter({ visible: true })
        const names = (await links.allInnerTexts()).map((t) => t.trim())
        expect(names, `${path} at ${width}px`).toEqual(
          expect.arrayContaining(['Price calculator', 'Our work', 'For trades']),
        )
        // For trades is a plain text link, never a button; Book stays the one button.
        await expect(header.locator('a.btn').filter({ visible: true })).toHaveCount(1)
        await expect(
          header.locator('a.btn', { hasText: 'For trades' }).filter({ visible: true }),
        ).toHaveCount(0)
        const boxes = await links.evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect()
            return { h: r.height, left: r.left, right: r.right }
          }),
        )
        for (const b of boxes) {
          expect(b.h, `${path} at ${width}px`).toBeGreaterThanOrEqual(47.5)
          expect(b.left).toBeGreaterThanOrEqual(0)
          expect(b.right).toBeLessThanOrEqual(width)
        }
        // No header item wraps onto a second line inside itself.
        const wrapped = await links.evaluateAll(
          (els) =>
            els.filter((e) => e.getClientRects().length > 1 || e.scrollWidth > e.clientWidth + 1)
              .length,
        )
        expect(wrapped, `${path} at ${width}px`).toBe(0)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0)
      }
    }
  })
})

test.describe('booking links', () => {
  test('home and gallery link to a plain call or visit, tagged as from the website', async ({
    page,
  }) => {
    for (const [path, name] of [
      ['/', 'home'],
      ['/our-work/', 'our-work'],
    ] as const) {
      await page.goto(path)
      const hrefs = [...new Set(await bookingHrefs(page))].toSorted()
      expect(hrefs).toEqual([
        `${BOOKING}?appointment=call&${site(name)}`,
        `${BOOKING}?appointment=visit&${site(name)}`,
      ])
    }
  })

  for (const slug of slugs) {
    test(`${slug} links carry its inspiration and suggestion exactly`, async ({ page }) => {
      await page.goto(`/our-work/${slug}/`)
      const hrefs = [...new Set(await bookingHrefs(page))].toSorted()
      const extra = PROJECT_LINKS[slug]
      expect(hrefs).toEqual([
        `${BOOKING}?appointment=call&${extra}&${site(slug)}`,
        `${BOOKING}?appointment=visit&${extra}&${site(slug)}`,
      ])
    })
  }

  test('privacy and 404 send the header button to the home page choices', async ({ page }) => {
    for (const path of ['/privacy/', '/for-trades/', '/no-such-page/']) {
      await page.goto(path)
      await expect(
        page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Book' }),
      ).toHaveAttribute('href', '/#book')
    }
  })

  test('the home page explains the steps and who you deal with', async ({ page }) => {
    await page.goto('/')
    const steps = page.locator('section[aria-labelledby="how-it-works"] ol > li h3')
    await expect(steps).toHaveText([
      'Talk to us',
      'Get an estimate',
      'Get a quote',
      'Book your start date',
    ])
    const how = page.locator('section[aria-labelledby="how-it-works"]')
    await expect(how).toContainText(
      'An estimate is a price range. A quote is one price for an agreed scope.',
    )
    await expect(how).toContainText(
      'We send you an estimate: a price range for the work, VAT included. Most jobs need a site visit first.',
    )
    await expect(how).toContainText("Nothing extra is done until you've agreed the price.")
    await expect(page.locator('section[aria-labelledby="who"] li')).toHaveText([
      "Chris Quinn visits your home and runs your job. He's your one contact from the first visit to the finish.",
      'We bring in the trades your job needs.',
      'We carry public liability insurance.',
      'Trading since 2015.',
    ])
    await expect(how).toContainText(
      'Start with a free 20-minute phone call, a free 60-minute site visit, or both.',
    )
    await expect(page.locator('section[aria-labelledby="who"]')).toContainText(
      'We carry public liability insurance.',
    )
    await expect(page.locator('main')).toContainText('You talk to one person.')
  })

  test('project pages label the kind of project and the visit plainly', async ({ page }) => {
    await page.goto('/our-work/fitzwilliam-office/')
    await expect(page.locator('main .eyebrow')).toHaveText('Workplace project')
    await page.goto('/our-work/fairview/')
    await expect(page.locator('main .eyebrow')).toHaveText('Home project')
    await expect(page.locator('main dl')).toContainText('How long')
    await expect(page.locator('main dl')).toContainText('1 month')
    await expect(page.locator('#book')).toContainText(
      'Tell us about it on a call, or we come out and look at the space.',
    )
    await expect(page.locator('#book')).toContainText(
      'Both are free. You can change or cancel the time online.',
    )
  })

  test("email links are kept out of Cloudflare's email obfuscation", async ({ request }) => {
    for (const path of ['/', '/privacy/']) {
      const html = await (await request.get(path)).text()
      expect(html.indexOf('<!--email_off-->')).toBeGreaterThan(-1)
      expect(html.indexOf('<!--email_off-->')).toBeLessThan(html.indexOf('mailto:'))
      expect(html.lastIndexOf('<!--/email_off-->')).toBeGreaterThan(html.lastIndexOf('mailto:'))
    }
  })

  test('the privacy page names both services that carry the site', async ({ page }) => {
    await page.goto('/privacy/')
    await expect(page.locator('main')).toContainText('hosted on GitHub Pages')
    await expect(page.locator('main')).toContainText(
      'Cloudflare carries traffic between your browser and the site.',
    )
  })

  test('the privacy page links to the booking privacy notice', async ({ page }) => {
    await page.goto('/privacy/')
    await expect(
      page.getByRole('link', { name: "Read the booking site's privacy notice" }),
    ).toHaveAttribute('href', 'https://book.q3interiors.ie/#/privacy')
  })
})

test.describe('campaign tags', () => {
  test("a visitor's utm tags replace the website's own on booking links and carry onto internal links", async ({
    page,
  }) => {
    await page.goto(
      '/our-work/fairview/?utm_source=instagram&utm_medium=paid&utm_campaign=kitchens&fbclid=abc&email=x%40y.ie',
    )
    const tags = 'utm_source=instagram&utm_medium=paid&utm_campaign=kitchens'
    const hrefs = [...new Set(await bookingHrefs(page))].toSorted()
    expect(hrefs).toEqual([
      `${BOOKING}?appointment=call&inspiration=fairview&project_type=Kitchen&${tags}`,
      `${BOOKING}?appointment=visit&inspiration=fairview&project_type=Kitchen&${tags}`,
    ])
    await expect(page.getByRole('link', { name: 'Our work' }).first()).toHaveAttribute(
      'href',
      `/our-work/?${tags}`,
    )
    await expect(page.locator('a[rel="next"]')).toHaveAttribute(
      'href',
      `/our-work/fitzwilliam-office/?${tags}`,
    )
    const all = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href') ?? ''))
    for (const href of all) expect(href).not.toMatch(/fbclid|email=|q3website/)
    // Mail and phone links are untouched.
    for (const href of all.filter((h) => /^(mailto|tel):/.test(h)))
      expect(href).not.toContain('utm_')

    // Following an internal link keeps the visitor's tags for the next page's booking links.
    await page.locator('a[rel="next"]').click()
    await expect(page).toHaveURL(/fitzwilliam-office\/\?utm_source=instagram/)
    expect([...new Set(await bookingHrefs(page))].toSorted()).toEqual([
      `${BOOKING}?appointment=call&inspiration=fitzwilliam-office&project_type=Workplace%20fit-out&${tags}`,
      `${BOOKING}?appointment=visit&inspiration=fitzwilliam-office&project_type=Workplace%20fit-out&${tags}`,
    ])
  })

  test('a single visitor tag is carried alone, unchanged', async ({ page }) => {
    await page.goto('/?utm_content=reel%202')
    expect([...new Set(await bookingHrefs(page))].toSorted()).toEqual([
      `${BOOKING}?appointment=call&utm_content=reel%202`,
      `${BOOKING}?appointment=visit&utm_content=reel%202`,
    ])
  })

  test("without utm tags the links keep the website's own tags", async ({ page }) => {
    await page.goto('/?gclid=zzz')
    const hrefs = [...new Set(await bookingHrefs(page))].toSorted()
    expect(hrefs).toEqual([
      `${BOOKING}?appointment=call&${site('home')}`,
      `${BOOKING}?appointment=visit&${site('home')}`,
    ])
    const internal = await page.$$eval('a[href^="/"]', (as) =>
      as.map((a) => a.getAttribute('href') ?? ''),
    )
    for (const href of internal) expect(href).not.toContain('utm_')
  })
})

test.describe('layout and access', () => {
  for (const width of [320, 390, 1280]) {
    test(`no horizontal scroll at ${width}px on any page`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 })
      for (const path of [...PAGES, '/no-such-page/']) {
        await page.goto(path)
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        )
        expect(overflow, path).toBeLessThanOrEqual(0)
      }
    })
  }

  test('on a phone both booking choices come before the first photograph', async ({ page }) => {
    await page.goto('/')
    const choices = await page.locator('#book').boundingBox()
    const photo = await page.locator('[data-slide] img').first().boundingBox()
    expect(choices && photo && choices.y + choices.height <= photo.y).toBe(true)
    await expect(page.locator('#book').getByRole('link')).toHaveCount(2)
    await expect(page.locator('#book')).toContainText('Phone call · 20 minutes')
    await expect(page.locator('#book')).toContainText('Site visit · 60 minutes')
    await expect(page.locator('#book')).toContainText(
      'Both are free. You can change or cancel the time online.',
    )
    await expect(page.locator('#book')).toContainText(
      'We ring you at a time you pick and talk through your plans.',
    )
    await expect(page.locator('#book')).toContainText(
      'We come out, look at the space and measure up for an estimate.',
    )
  })

  test('interactive targets are at least 48px high in the main column', async ({ page }) => {
    for (const path of ['/', '/our-work/', '/our-work/fairview/']) {
      await page.goto(path)
      const small = await page.$$eval(
        'header a, #book a, [data-chip], [data-thumb], a.btn, nav[aria-label="More projects"] a',
        (els) =>
          els
            .filter((e) => (e as HTMLElement).offsetParent)
            .map((e) => [e.textContent?.trim(), e.getBoundingClientRect().height] as const)
            .filter(([, h]) => h < 47.5),
      )
      expect(small, path).toEqual([])
    }
  })

  for (const path of [...PAGES, '/no-such-page/']) {
    test(`${path} has no serious accessibility violations`, async ({ page }) => {
      await page.goto(path)
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag22aa'])
        .analyze()
      const serious = results.violations.filter(
        (v) => v.impact === 'serious' || v.impact === 'critical',
      )
      expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(' ')}`)).toEqual([])
    })
  }
})

test.describe('privacy', () => {
  test('no request leaves this site and no cookie is set, at phone and desktop widths', async ({
    page,
    context,
  }) => {
    test.setTimeout(120_000)
    // One exception: the price calculator page may call the booking backend's calculator
    // function, and only that page, only that host and path.
    const offsite: string[] = []
    page.on('request', (r) => {
      const u = new URL(r.url())
      if (u.protocol === 'data:' || u.hostname === '127.0.0.1') return
      const from = new URL(page.url()).pathname
      const allowed =
        (from === '/price-calculator/' &&
          u.hostname === CALCULATOR_HOST &&
          u.pathname === CALCULATOR_PATH) ||
        // "Call now" asks whether calls are being taken (faked here as closed).
        (u.hostname === CALCULATOR_HOST && u.pathname === CALL_NOW_PATH && r.method() === 'GET')
      if (!allowed) offsite.push(`${from} -> ${r.url()}`)
    })
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 900 })
      for (const path of [...PAGES, '/no-such-page/']) {
        await page.goto(path, { waitUntil: 'networkidle' })
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
        await page.waitForLoadState('networkidle')
      }
    }
    expect(offsite).toEqual([])
    expect(await context.cookies()).toEqual([])
  })
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the gallery shows all six and the chips still filter', async ({ page }) => {
    await page.goto('/our-work/')
    const cards = page.locator('li[data-audience]')
    await expect(cards).toHaveCount(6)
    for (const card of await cards.all()) await expect(card).toBeVisible()
    await page.locator('[data-chip]', { hasText: 'Workplaces' }).click()
    await expect(page.locator('li[data-audience]:visible')).toHaveCount(2)
    await page.locator('[data-chip]', { hasText: 'Homes' }).click()
    await expect(page.locator('li[data-audience]:visible')).toHaveCount(4)
    await page.locator('[data-chip]', { hasText: 'All projects' }).click()
    await expect(page.locator('li[data-audience]:visible')).toHaveCount(6)
  })

  test('the hero thumbnails switch the photo', async ({ page }) => {
    await page.goto('/')
    const slides = page.locator('[data-slide]')
    await expect(slides.nth(0)).toBeVisible()
    await expect(slides.nth(1)).toBeHidden()
    await page.locator('[data-thumb]').nth(1).click()
    await expect(slides.nth(1)).toBeVisible()
    await expect(slides.nth(0)).toBeHidden()
    await expect(slides.nth(1)).toContainText('Kitchen fit-out')
  })

  test('booking links work as plain links', async ({ page }) => {
    await page.goto('/our-work/castleknock/')
    expect(await bookingHrefs(page)).toContain(
      `${BOOKING}?appointment=visit&inspiration=castleknock&project_type=Bathroom&${site('castleknock')}`,
    )
  })
})
