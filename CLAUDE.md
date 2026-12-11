# CLAUDE.md

Guidance for the agent working on this repo. Read it fully before changing anything.

## What this is

The public website of Q3 Interiors at `https://q3interiors.ie`: a Dublin renovation and fit-out business: the person who visits runs the job and brings in the trades it needs. It shows the work and sends homeowners to the booking site, `https://book.q3interiors.ie` (repo `chris-88/q3-interiors`), for a free 20-minute phone call or a free 60-minute site visit. It replaces the old site at the same domain.

Phase 1 (2026-11-28): home, "Our work" gallery, six project pages, privacy, 404, sitemap, robots, favicons, Open Graph. Added 2026-11-30: `/for-trades/`, offering the estimating tool (`https://est.q3interiors.ie`, repo `chris-88/q3-estimates`). Added 2026-12-09: `/price-calculator/`, the site's one interactive page (see "Price calculator"), and `/costs/` ("Guides"), plain answers to the price, planning and grant questions homeowners search for (see "Guides"). Every other page is static pre-rendered HTML whose only JavaScript is the small campaign-tag script below.

| Concern     | Choice                                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Build       | Astro 7 (`output: 'static'`, `trailingSlash: 'always'`, `build.format: 'directory'`), TypeScript strictest                             |
| Styling     | Tailwind CSS v4 via `@tailwindcss/vite`; tokens in `src/styles/global.css`                                                             |
| Fonts       | Roboto 400/500/700 self-hosted with `@fontsource/roboto` (latin, `font-display: swap`)                                                 |
| Tests       | Vitest (`src/**/*.test.ts`); Playwright + axe against `astro preview` of the production build                                          |
| Lint/format | `astro check` (types), oxlint, Prettier with the Astro and Tailwind plugins                                                            |
| Hosting     | GitHub Pages via Actions on push to `main`; `public/CNAME` = `q3interiors.ie`; the apex is a proxied Cloudflare record to GitHub Pages |
| Node        | `.nvmrc` = 24, npm                                                                                                                     |

Why Astro: real HTML files at real URLs (search engines must find each project), zero JavaScript by default, components and TypeScript at build time. No client router, no hydration.

## Definition of done

- `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test` pass; after `npm run build`, `npm run test:e2e` passes.
- Every word follows the tone of voice (below). No new claim the business has not made.
- Mobile first: 24px side gutters, 48px targets, visible focus, reduced motion respected, no horizontal scroll at 320px.
- No request to any other host at runtime, with these exceptions: `/price-calculator/` (and the no page's follow-up form) may call the booking backend's `calculator` function (`api.chrisquinn.ie`, that path only); any page may ask the backend's `call-now` function whether calls are being taken and count a tap (see "Call now"); and the yes page `/price-calculator/next-step/` may load Meta's pixel, only after the visitor says yes (see "The qualifying funnel"). The e2e tests fail on any other. No cookies, no analytics and no device storage, except the Meta choice and Meta's own cookie after a yes.
- Conventional commits, one concern each. Push to `main` deploys (rolling deploy is authorised).

## Booking link contract

Every link into booking is built by `bookingLink()` in `src/lib/booking.ts`; the base URL is the one constant `BOOKING_BASE_URL`. The booking side documents the same contract in `chris-88/q3-interiors` `docs/website-links.md`.

```text
https://book.q3interiors.ie/?appointment=<call|visit>[&inspiration=<slug>][&project_type=<label>][&calc=<id>]&utm_source=q3website&utm_medium=referral&utm_content=<page>
```

- Parameters in the real query string, never after a `#`. Same tab.
- Home and gallery: `appointment` only (plus the tags). Project pages: `inspiration=<slug>` always, and `project_type` when the project's `suggestedProjectType` is set (Kitchen for fairview, Bathroom for castleknock and fitzwilliam-bathroom, `Workplace fit-out` for fitzwilliam-office). Spaces are encoded `%20`.
- Campaign tags: every booking link carries the website's own tags by default, `utm_source=q3website&utm_medium=referral&utm_content=<page>` where page is `home`, `our-work` or the project slug, so website visits can be told apart in the booking report. If the visitor arrived with any of `utm_source, utm_medium, utm_campaign, utm_content, utm_term` on the page URL, the inline script (`src/lib/campaign.ts`, loaded from `Base.astro`) removes the defaults from booking links and puts the visitor's tags there unchanged, and adds them to internal links so they survive page to page (a tag already on an internal link wins). Without JavaScript the links still work with the defaults.
- From the price calculator (`utm_content=calculator`): `project_type` from the job (the exact `project_type_label` the backend's config gives for the room type, whole home or several rooms) and `calc=<id>`, the UUID `calculate` returned (left out when none came back; the booking side ignores an unknown id, per its `docs/website-links.md`). The call is the filled button, "Or book a site visit" the quieter link; both carry the same parameters. These links are built in the browser, so the calculator applies the campaign rule itself (`withCampaign`).
- Never put anything else in a link: no click ids, names, contact details or free text, never the answers or the figure.

## Adding or changing a project

1. Put the photos in `public/assets/projects/` as `<slug>-small.webp` (about 480px wide) and `<slug>-wide.webp` (the larger file; never upscaled).
2. Add a record to `src/data/projects.json` (slug, title, location, audience `Homes` or `Workplaces`, `suggestedProjectType` or null, alt, description, both image paths with their true width and height). The order there is the gallery order and the previous/next order.
3. `npm run test` checks the JSON against the files' real dimensions; the page, sitemap entry and gallery card are generated.
4. Tell the booking side: its `src/lib/website.ts` lists the known slugs; an unknown `inspiration` is ignored there until added.

Replacing a photo with a better original: overwrite the file, update its `width`/`height` in the JSON, run the tests. Layouts never stretch an image past its own width.

## What the site leaves out, and why

Not built and not mentioned anywhere on the site: the bathroom planner, Q3's own prices for a job (the price calculator shows a guide range from the backend, never Q3's price), example progress updates, and anything about working with or through Q3 as a trade (no work offers, no rates, no calculator, no interest form). Each needs Q3's approval of the prices, capacity and process behind it first (decision 2026-11-26-q3-website-phase-1). The design screens' "Homeowners" / "Contractors" items were left out for the same reason. The e2e "phase 1 scope" test checks every homeowner page.

## Price calculator (decision 2026-12-09)

`/price-calculator/` (menu name "Price calculator"; first in the header's links on every page (decision 2026-12-11, for visitors from search), in the footer, a quiet prompt under the home page's booking choices ("See what jobs like yours typically cost" / "Three questions. No name or number needed."), the home page's block, and "See what a <job> typically costs" links (`jobLink()` in `src/lib/calculator-links.ts`, `?job=`) under the home page's priced services and on the kitchen and bathroom project pages) asks three short questions (the job, its size, what it includes or, for a whole home, how much work) and shows the range jobs like it typically cost. Brief: vault `q3-price-calculator-brief` (the "Approved by Chris" section and contract v1 govern); design: `q3-ux-review-11-price-calculator`.

- **No rates on the website.** The page draws itself from the backend's `config` and gets every figure from `calculate`, both through the one function `https://api.chrisquinn.ie/q3-interiors/functions/v1/calculator` (`src/lib/calculator/api.ts`, with the public anon key baked in at build from `Q3_API_ANON_KEY`). The backend owns the contract: `chris-88/q3-interiors` `docs/calculator.md`. `src/lib/calculator/contract.ts` is the page's tolerant reading of it.
- **Contract v1** (`docs/calculator.md`): one POST with `{"action":"config"|"calculate"}`, the anon key as `apikey` and `Authorization: Bearer`; allowed origins are `https://q3interiors.ie` and `127.0.0.1`/`localhost` on any port. Jobs `one_room`, `several_rooms` (up to `max_rooms`, 8) and `whole_home` (a level and a floor area, sent as `home`). `calculate` carries the config `version`, `from` (`calculator` or `blog:<slug>`) and `utm` (the page's tags, or the website's own `q3website`/`referral`/`calculator` when there are none). Errors: 422 `invalid` or `unknown_option` (the page reloads config and keeps what still fits), 429 ("Please try again in a while."), 413 and 500.
- **Tolerant by design.** Room types, sizes, parts and levels come from config, in its order; anything without what the page needs is left out one item at a time, a newer field is ignored. When the response carries `industry` (the backend's comparison switch is on), the result follows UX review 12 (vault `q3-ux-review-12-price-comparison`): see "The price comparison" below. Without `industry` the result is the single range and the single guide line. A failed or slow call shows a plain message, keeps the answers and offers Try again; a config that cannot load still offers a call.
- **The price comparison** (UX review 12, accepted 2026-12-10). With `industry`, the result shows two rows on one shared scale (`src/lib/comparison.ts`, shared with the guide posts): a muted "Typical in Ireland" with a grey bar, then a larger ink "Typical with Q3" with a black bar. The scale covers both ranges with a margin of a quarter of their combined spread on each side, no axis numbers; the bars are `aria-hidden`, the labels and figures carry the meaning. Then "Both are for the same job, to the same standard. VAT included.", the summary line, "How we keep the price down" with the four items (beside the comparison on desktop, before the guide line on a phone), the guide line "Guide prices, checked <month>. Neither is our price for your job: …", the button, and "We'll see the ranges you saw here, so you won't need to explain them again." The breakdown reads "With Q3, part by part" ("room by room" for several rooms). When Q3's range equals the industry range the heading is "How we run your job". Without `industry` the result is the single box and the single guide line, with none of these words. Still banned: percentages, a euro difference, "cheapest", "save", "guarantee", competitor names, "estimate" or "quote" for these figures, and anything about how Q3 engages its trades beyond the Labour line.
- **The four items are facts confirmed by Chris on 2026-12-10** (wording from review 12, held in `HOW_WE_KEEP_IT_DOWN`): Labour, "We plan the work so each trade comes in when the job is ready for them, and nobody is paid to wait."; Materials, "We order what your job needs, when it needs it, so less is wasted or sent back."; Running the job, "One person runs your job from the first visit to the finish, to one plan."; Right first time, "We check each stage before the next one starts, so nothing has to be done twice." Change them only with Chris.
- **Jobs with one part** (rate table version 2, 2026-12-11: `extension`, `attic`, `garage`, priced per m² of new or converted floor area): step 1 shows every choice in one column, in config order (whole home, the room types, several rooms last), with compact 48px cards once there are more than five. A job whose rooms have nothing to choose skips the parts step: step 2 says "Step 2 of 2" and carries "See the typical price", and the one part is sent (`hasStep3` in `state.ts`). Several rooms shows parts only for rooms with more than one. The heading makes the room's noun plural ("Extensions like this typically cost", "Attic conversions like this typically cost"); the summary line drops "N of M usual parts" for a one-part job; a one-part room is not broken down; the general "Structural work, planning and design fees" line under "What it leaves out" is added only when the backend's own lines do not already mention planning. A garage conversion books as "Something else" (the config's label). "What moves it" is the website's own list (`WHAT_MOVES_IT` in `page.ts`); extension, attic and garage have their own lines (`WHAT_MOVES_IT_BY_TYPE`), every other job the general list.
- **The parts are not a sum.** Each part's figure is rounded to €50 on its own, so the result shows them under "What each part typically costs" with "Each part is rounded on its own, so the parts will not add up exactly to the range." Never present them as adding up.
- **State** is pure (`src/lib/calculator/state.ts`, unit-tested); the DOM is drawn by `src/lib/calculator/page.ts` from native radios, checkboxes, buttons and a select, with focus moved to each step's heading and to the result. Nothing is stored on the device: no cookie, no localStorage, no sessionStorage (e2e checks).
- `?job=<key>` (a room type key, `several_rooms` or `whole_home`) opens at the size step with that job chosen (unknown: step 1); `&from=<slug>` goes into `calculate` as `blog:<slug>` (a clean slug of at most 60, else `calculator`), and the page's campaign tags as `utm`.
- **Wording fixed by the brief.** Under "See the typical price": "We save your answers and the range we show, without your name. If you book a call, we'll see them." with a link to `/privacy/#calculator`. Result heading "<Plural> like this typically cost" ("Rooms like these typically cost" for several rooms). Under the range: "A guide price, checked <month>. It is not our price for your job: most jobs need a site visit before we can price them." The calculator's figure is never called an estimate or a quote (e2e checks every state). "We'll see the range you saw here, so you won't need to explain it again." shows only when the calculation was recorded (an id came back).
- **e2e** stubs the function (`e2e/calculator-mock.ts`, fixture `src/lib/calculator/fixture.ts`, test values only) for every test, so tests never write to the real database.

## The qualifying funnel (decision 2026-12-10)

Brief: vault `q3-qualifying-funnel-brief` (its wording ships as written). Backend contract: `chris-88/q3-interiors` `docs/calculator.md`, "qualify" and "The questions in config".

- **After the result**, the main button is "Next: four quick questions" (the count follows config). The booking buttons and "We'll see the ranges you saw here…" moved to the yes page. When `config` has no `questions`, the result keeps the booking buttons as before.
- **The questions** come from `config.questions` (the contract's `id`, the page's `key`), one per screen: "1 of 4", the question as the focused heading, each answer a real button (44px+, `aria-pressed` when chosen), and a Back link (to the previous question with its answer kept, or to the result). The last answer sends `qualify` with the calculation id; the backend decides. If `qualify` fails or times out (8s), or there is no calculation id, the visitor goes to the yes page: never stranded.
- **Yes page** `/price-calculator/next-step/` and **no page** `/price-calculator/not-yet/` (`reason=` area, rent, timing or budget; unknown or missing reads as timing). Both carry `calc` and `project_type` (`src/lib/calculator/funnel.ts`), are `noindex` and not in the sitemap, and their booking links (and "Think we've got this wrong? Book a call anyway.") are built in the page's script exactly as the result's were, with the visitor's campaign tags.
- **The sales video** is driven by `src/data/vsl.json`: it shows (4:5, controls, poster, `playsinline`, `preload="metadata"`, no autoplay) only when `approved` is true and `src` and `poster` are set. Ships with `approved: false`: no video, no empty box.
- **The Meta pixel**, on the yes page only, from the build variable `META_PIXEL_ID` (a repo variable; the deploy workflow passes it). Empty: no panel, nothing from Meta. Set: a small panel in the page (not over the booking button) asks "Can we tell Meta you got this far? …" with "Yes, that's fine" and "No thanks" of equal weight. Nothing from Meta is requested before yes; on yes the standard pixel loads and sends `PageView` and `Lead` once per page load (`src/lib/calculator/pixel.ts`). The choice is kept in `localStorage` (`q3.metaConsent`, guarded) so it is asked once; the privacy page's "Meta" section shows the choice on this device and lets it be changed. No `<noscript>` pixel image (it would fire without consent). The site has no Content-Security-Policy.
- **Privacy page**: "The four questions" (answers saved with the calculation, no name) and "Meta" (what the pixel does, the cookie only after yes, the control).
- **e2e** (`e2e/funnel.spec.ts`) fakes the backend's `qualify`, and serves the yes and privacy pages as if built with a test pixel id to prove the consent path; Meta's script is stubbed.
- **Leave your number** (brief, "Added 2026-12-11"; contract `follow_up` in `docs/calculator.md`): on the no page for `timing` and `budget` only, and only with `calc` in the address. Name, phone or email (one required), when (3m, 6m, 12m), an optional note. The checks (`src/lib/calculator/follow-up.ts`) mirror the backend's, and a 422 `field` lands on that field. Any other failure (404, 409 `not_eligible`, 500, timeout) shows "That didn't send. Please try again, or ring us." and keeps what was typed. The form script is `follow-up-form.ts`. Nothing is stored on the device. Privacy page section `#follow-up`.
- **The video page** `/your-estimate/` (video 2, for the site visit): the `bare` layout (logo, no menus, no links, the business name in the footer), `noindex`, not in the sitemap, linked from nowhere (e2e checks every built page). Driven by `src/data/your-estimate.json`: until `ready` is true it says "The video will be here shortly."; the files live in `public/video/`. Captions are offered but off by default (their timings are estimated).

## Call now (decision 2026-12-11)

Brief: vault `q3-call-now-and-phone-enquiries-brief`, slice 1. Contract: `chris-88/q3-interiors` `docs/call-now.md`.

- `src/components/CallNow.astro` is a real `tel:` link to the business details' phone (the footer's one source; no phone, no button), rendered `hidden`. `src/lib/call-now.ts` (run from `Base.astro`) asks `GET …/functions/v1/call-now` with the anon key headers and shows it only when `open` is `true`, hides it at `closes_at` with a timer, and leaves it hidden on any error, non-200 or answer without a boolean `open`. Nothing shows before the answer is in.
- A tap fires `POST {action: 'tap', path, utm}` (`fetch`, `keepalive`, key headers, not awaited, errors swallowed); the `tel:` link is never held up. `utm` comes from the page address (`campaignFrom`).
- "Call now" on a touch screen (`pointer: coarse`); "Call 087 239 2436" (the number as the business details give it) where a tap cannot dial, still counted.
- Where: after the home page's booking tiles and their "Both are free" line (both the hero and the black panel, so its arrival never moves the main button), under "Book a 20-minute call" on the yes page, and beside Book in the header from 1280px only (no room beside Book on a phone).
- Privacy page section `#call-now`: one line. e2e (`e2e/call-now.spec.ts`) fakes the function; every other spec gets it closed from `e2e/fixtures.ts`, so tests never ask the real one.

## Guides (decisions 2026-12-09)

The section is named "Guides" (Chris, 2026-12-09 evening) in the footer, the index title and eyebrow, the post breadcrumb and the structured data (`articleSection`, `BreadcrumbList`); its addresses stay under `/costs/` and must not change. The code keeps the `costs` names. `/costs/` is the site's blog: answers to the price, planning and grant questions homeowners search for, each handing over to the price calculator. Linked from the footer (the header has no room at 320px). The index (`src/pages/costs/index.astro`) has two groups, "What things cost" and "Planning, building rules and grants", each a plain list of titles with 48px rows and jump links at the top, so it stays scannable at 320px. The three first URLs (`bathroom-renovation-cost`, `new-kitchen-cost`, `house-renovation-cost`) must not change.

- **Posts** are Markdown in `src/content/costs/`, an Astro content collection (`src/content.config.ts`): `title` (the question a homeowner types), `description`, `slug`, `published`, `checked`, `group` (`costs` or `rules`), `order` (within its group), and optionally `figure` (a key in `src/data/costs.json`, or a list of keys for separate jobs, each shown as its own pair and never added together), `job` (`bathroom`, `kitchen`, `whole_home`, `extension`, `attic`, `garage`, `several_rooms`: the calculator hand-over) and `rulesChecked` (the date the rules or grants were checked: shows the note "We checked these rules on …. They change, so check them again before you start. This page is general information, not planning or legal advice."). Pages are static: Article structured data, `og:type` article, in the sitemap. No script beyond the site's campaign-tag script.
- **Shape of a post:** the title; under it the rules note (if any) and the answer box (if any); a direct answer in the first lines; the body; then the calculator block, linking to `/price-calculator/?job=<job>&from=<slug>`, or `/price-calculator/?from=<slug>` with "Open the price calculator" when no calculator job fits (garden buildings, windows). About 600 to 900 words.
- **Prices live in one file, `src/data/costs.json`, never in the Markdown.** Each figure is a pair from one live `calculate` for that case: `industry` and `q3`, exactly as the calculator shows them. A post shows each figure as the calculator does (UX review 12): its description, then the shared-scale block from `src/components/PriceComparison.astro`, then "Both are for the same job, to the same standard. VAT included." (or, for two jobs, "Two separate jobs, each priced on its own; they are not added together. …", each job on its own scale), then the plural guide line, and "How we keep the price down" once (`HowWeKeepThePriceDown.astro`: after the block for one job, after the body for two jobs). If a figure ever has no `industry`, the post shows Q3's range alone with the single guide line. A change to the rates in Settings means running each case on live again and refreshing both ranges and `checkedLabel` (give every calculation id to be removed). Never call a figure an estimate or a quote, never state a grant as reducing it, and state no other price.
- **Rules and grants:** state a planning, building, grant or tax fact only if the research (vault `q3-search-terms-top-20`, section 2) marks it verified, in words faithful to the official text, with the document linked by name and "checked <date>" beside it. Anything unverified (building control thresholds, protected structures and Article 9, internal walls, grant opening dates, Dublin City Council's grant amounts, what an attic room may be called in a sale) is not stated: the post says to check with the council, the building control authority or a professional. Posts may link out only to official documents (gov.ie, SEAI, Revenue, council pages). Grant amounts quoted from those documents are the only € allowed outside the answer box; `e2e/costs.spec.ts` lists them per post.
- **Claims about Q3:** only what the live site already says, plus Chris's ruling of 2026-12-09 ("we do everything"): Q3 builds extensions, dormers, attic conversions, garden dwellings (granny flats), wet rooms and grant-funded adaptations, and fits windows. Posts say so plainly and invite the call; no counts, years, guarantees or "specialists". No competitor or source names or links, no testimonials, guarantees, years in business, counts of jobs or "cheaper than" wording, nothing about trades working through Q3 or the estimating tool. `e2e/costs.spec.ts` bans these.
- **Adding a post:** a new Markdown file with the front matter above, its slug in `COST_POSTS` in `e2e/pages.ts` (index order), and its entry in `POSTS` in `e2e/costs.spec.ts` (title, group, figure, job, rules, grant amounts).

## For trades (decision 2026-11-30)

`/for-trades/` offers the estimating tool to self-employed tradespeople and is about the tool only. It is linked from the footer everywhere and from the header at every width as a muted text link after "Price calculator" and "Our work" (never a button), so the homeowner paths stay first. The header's text links are `headerLinks` in `Base.astro`. The wordmark (144px minimum) and Book fill the first row below 1024px, so there "Price calculator", "Our work" and "For trades" sit in a quiet second header row (48px targets; a 16px gutter and 16px gaps below 360px so they fit at 320px); from 1024px all four sit on one row. The e2e tests pin this at 320, 360, 390, 480, 768 and 1280px. One filled button, "Try the estimating tool", to `ESTIMATES_URL` in `src/lib/estimates.ts` (no tags). The three steps follow what the tool does today (talk or type, check, send). The cost is stated only as (owner's price, 2026-11-30): "Your first 3 estimates are free. After that, €1 per estimate, charged only when your customer opens it. Put €10 in and we add €10: that is 20 estimates. No subscription." plus "Top-ups are in testing." Under the button: "Your first 3 estimates are free."; the page description and Open Graph text end with the same sentence. Change "Top-ups are in testing." only when the owner says top-ups are open. The approved number of estimates per €10 is 20 (the founding offer); no other figures, no comparison with any other product (by name or otherwise), no savings, user numbers or time per estimate (the "two minutes" figure is untested). Its own e2e test pins these strings and bans the rest. No screenshots of the tool are used.

## Copy and tone of voice

The tone-of-voice card (kept outside the repo) is binding. In short: "we" throughout, "you" for the homeowner; plain, direct, specific; Irish English, sentence case, no exclamation marks; headlines eight words or fewer; no adjectives any builder could claim (quality, professional, premium, bespoke, stunning, dream, transform, hassle-free, trusted...). An **estimate** is a price range; a **quote** is one price for an agreed scope (see Words we fix); the two appointments are a **call** and a **site visit**. No guarantees, no "fixed price", no "on time". Claims allowed: only the "Facts from Dad" section of the tone-of-voice card (one contact from first visit to finish, the trades brought in as the job needs, public liability insurance, the free call and site visit, estimate then quote then a 10% deposit to book the date, changes agreed before they are done, the six projects and how long each took). Do not invent other years, team size, reviews, awards or addresses; the service area comes from the business details.

## Words we fix

Use these terms exactly, in every page, test and note:

- **Estimate**: a price range (VAT included). It usually follows a site visit; it can follow a call when the job is simple enough to price without seeing it. Approved line: "Most jobs need a site visit before we can price them." Never say a price always needs a visit, and never suggest every call ends in one.
- **Quote**: one price for an agreed scope, with what is included and what is not. It is the only thing a customer accepts. The step is "Get a quote"; "written" is a describing word ("we send a written quote"), not part of the name.
- Never "full quote", "formal quote", "quotation" or "estimated range". Customers are not taught "indicative" or "refined".
- "Rough guide" is withdrawn and must not appear.
- **One person**: the person who visits runs the job and is the one contact. Never promise "one team"; never say "subcontractors" in customer copy ("we bring in the trades your job needs").
- "We carry public liability insurance", never "fully insured".
- The one contact is named: Chris Quinn (home page, "Who you deal with"). Q3 has traded since 2015 (Chris, 2026-11-27); it is stated once, in that block.

The e2e "phase 1 scope" test fails if a banned term appears.

## Contact details

Read at build time from the booking backend's public function `public_business_details()` (`src/lib/business.ts`, one call per build) with `Q3_API_URL` and `Q3_API_ANON_KEY` (repo variables in CI; `.env.example`). Only non-null fields show: phone and email in the footer, the service area line, the legal name, the privacy contact on `/privacy/`. The postal address is not shown. If the call fails the site builds without a contact line. Nothing personal is hard-coded. A change in the business details shows after the next deploy (push, or re-run the workflow).

## Brand

Same tokens and look as the booking site (`chris-88/q3-interiors` `src/index.css`) so there is no seam: white page, ink `#171717`, muted `#555555`, black actions (hover `#2B2B2B`), soft `#F5F5F5`, rule `#D4D4D4`, black footer panel with the white wordmark; 4px radius; 3px black focus ring (white on black). The wordmark SVGs and favicons in `public/` are copied unchanged from the booking site. `npm run brand:images` regenerates `public/og/q3-og.png`. The full wordmark is the home link (144px on phones, 160px from 768px). "Q3 Interiors" in text; "Q THREE" only in the artwork.

No-JavaScript patterns: the hero photo switcher and the gallery filter are visually hidden radios inside labels, driven by `:has()` rules in `global.css`.

## Commands

```bash
npm run dev           # local dev server
npm run build         # static site into dist/
npm run preview       # serve dist/ on :4321
npm run typecheck     # astro check
npm run lint          # oxlint
npm run format        # prettier --write
npm run test          # vitest
npm run test:e2e      # playwright against the preview (build first)
npm run brand:images  # regenerate the Open Graph card
node scripts/screenshots.mjs <dir>  # every page at 390 and 1280 from a running preview
```

The site is built for the domain root, so the github.io project URL shows it unstyled; check the local preview or the live domain.

## Hosting and Cloudflare

`q3interiors.ie` (apex) is a proxied Cloudflare record to GitHub Pages, the same as `book.` and `staff.`; the Pages custom domain is set. HTTPS is Cloudflare's, so GitHub's enforce-HTTPS is not used. The privacy page names both GitHub Pages and Cloudflare; keep it true if the hosting changes. Cloudflare's zone-wide Email Obfuscation would rewrite `mailto:` links and inject a script, so `Base.astro` wraps the body in `<!--email_off-->` markers; the e2e test fails if the built HTML loses them. A change in Cloudflare can change what visitors receive: after one, check the live HTML (`curl -s https://q3interiors.ie/ | grep cdn-cgi` should print nothing).
