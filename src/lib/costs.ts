import { z } from 'zod'
import raw from '../data/costs.json'
import { formatRange } from './calculator/state'

const jobFigure = z.object({
  plural: z.string().min(1),
  typicalCase: z.string().min(1),
  low: z.number().int().positive(),
  high: z.number().int().positive(),
  cta: z.string().min(1),
})

/** The one place the Costs posts' figures live: parsed at build, bad data fails the build. */
export const costFigures = z
  .object({ checkedLabel: z.string().min(1), jobs: z.record(z.string(), jobFigure) })
  .refine((d) => Object.values(d.jobs).every((j) => j.low < j.high))
  .parse(raw)

export type CostJob = 'bathroom' | 'kitchen' | 'whole_home'

export function figureFor(key: CostJob) {
  const j = costFigures.jobs[key]
  if (!j) throw new Error(`No figure for ${key} in src/data/costs.json`)
  return { ...j, range: formatRange(j.low, j.high), checkedLabel: costFigures.checkedLabel }
}

/** The calculator link a post ends with: the job, and the post as `from`. */
export const calculatorHref = (job: CostJob, slug: string) =>
  `/price-calculator/?job=${encodeURIComponent(job)}&from=${encodeURIComponent(slug)}`

export const costsPath = (slug: string) => `/costs/${slug}/`

/** The order posts are listed in (index and sitemap): by job, then by date. */
const JOB_ORDER: CostJob[] = ['bathroom', 'kitchen', 'whole_home']
export const byJob = <T extends { data: { job: CostJob; published: Date } }>(a: T, b: T) =>
  JOB_ORDER.indexOf(a.data.job) - JOB_ORDER.indexOf(b.data.job) ||
  a.data.published.getTime() - b.data.published.getTime()
