import { z } from 'zod'
import raw from '../data/costs.json'
import { formatRange } from './calculator/state'

/** The calculator jobs a post can hand over to (`?job=`). */
export const COST_JOBS = [
  'bathroom',
  'kitchen',
  'whole_home',
  'extension',
  'attic',
  'garage',
  'several_rooms',
] as const
export type CostJob = (typeof COST_JOBS)[number]

const range = z
  .object({ low: z.number().int().positive(), high: z.number().int().positive() })
  .refine((r) => r.low < r.high)

/** One case from the live calculator: both prices it shows, never one without the other. */
const figure = z.object({
  plural: z.string().min(1),
  typicalCase: z.string().min(1),
  /** Absent only if the comparison is ever switched off: then the post shows Q3's range alone. */
  industry: range.optional(),
  q3: range,
})

/** The one place the Costs posts' figures live: parsed at build, bad data fails the build. */
export const costFigures = z
  .object({
    checkedLabel: z.string().min(1),
    figures: z.record(z.string(), figure),
    ctas: z.record(z.enum(COST_JOBS), z.string().min(1)),
  })
  .parse(raw)

export function figureFor(key: string) {
  const f = costFigures.figures[key]
  if (!f) throw new Error(`No figure "${key}" in src/data/costs.json`)
  return {
    ...f,
    industryRange: f.industry ? formatRange(f.industry.low, f.industry.high) : null,
    q3Range: formatRange(f.q3.low, f.q3.high),
    checkedLabel: costFigures.checkedLabel,
  }
}

/** The calculator button's words: the job's, or a plain invitation when no job fits. */
export const ctaFor = (job: CostJob | undefined) =>
  job ? costFigures.ctas[job] : 'Open the price calculator'

/** The calculator link a post ends with: its job when one fits, and the post as `from`. */
export const calculatorHref = (job: CostJob | undefined, slug: string) =>
  job
    ? `/price-calculator/?job=${encodeURIComponent(job)}&from=${encodeURIComponent(slug)}`
    : `/price-calculator/?from=${encodeURIComponent(slug)}`

export const costsPath = (slug: string) => `/costs/${slug}/`

/** The index's two groups, in order. */
export const GROUPS = {
  costs: 'What things cost',
  rules: 'Planning, building rules and grants',
} as const

/** Posts in their set order within each group. */
export const byOrder = <T extends { data: { order: number } }>(a: T, b: T) =>
  a.data.order - b.data.order
