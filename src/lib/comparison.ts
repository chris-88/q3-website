/**
 * The industry-against-Q3 comparison (UX review 12, accepted 2026-12-10): two ranges on one
 * shared scale, the same wording on the calculator result and in the guide posts. The website
 * holds no rates or percentages: everything here is worked out from the two ranges it is given.
 */

export interface Range {
  low: number
  high: number
}

export const LABEL_INDUSTRY = 'Typical in Ireland'
export const LABEL_Q3 = 'Typical with Q3'
export const SAME_JOB = 'Both are for the same job, to the same standard. VAT included.'
export const TWO_JOBS =
  'Two separate jobs, each priced on its own; they are not added together. In each, both figures are for the same job, to the same standard. VAT included.'

/**
 * Review 12's wording for Chris's four headings, confirmed by Chris on 2026-12-10 as true for
 * Q3's jobs (see CLAUDE.md). Change the words here and every page follows.
 */
export const HOW_WE_KEEP_IT_DOWN = [
  {
    title: 'Labour',
    text: 'We plan the work so each trade comes in when the job is ready for them, and nobody is paid to wait.',
  },
  {
    title: 'Materials',
    text: 'We order what your job needs, when it needs it, so less is wasted or sent back.',
  },
  {
    title: 'Running the job',
    text: 'One person runs your job from the first visit to the finish, to one plan.',
  },
  {
    title: 'Right first time',
    text: 'We check each stage before the next one starts, so nothing has to be done twice.',
  },
] as const

export const sameRanges = (a: Range, b: Range) => a.low === b.low && a.high === b.high

/** "How we keep the price down", or "How we run your job" when the two ranges are the same. */
export const whyHeading = (pairs: { industry: Range; q3: Range }[]) =>
  pairs.length > 0 && pairs.every((p) => sameRanges(p.industry, p.q3))
    ? 'How we run your job'
    : 'How we keep the price down'

/**
 * Bar positions, in percent of the track, on one scale for both ranges. The scale covers both
 * with a margin of a quarter of their combined spread on each side, so a small difference looks
 * small and the overlap is drawn as it is.
 */
export function sharedScale(industry: Range, q3: Range) {
  const lo = Math.min(industry.low, q3.low)
  const hi = Math.max(industry.high, q3.high)
  const spread = hi - lo
  const margin = spread > 0 ? spread / 4 : Math.max(hi * 0.05, 1)
  const start = lo - margin
  const span = spread + 2 * margin
  const at = (r: Range) => ({
    left: round(((r.low - start) / span) * 100),
    width: round(((r.high - r.low) / span) * 100),
  })
  return { industry: at(industry), q3: at(q3) }
}

const round = (n: number) => Math.round(n * 10) / 10
