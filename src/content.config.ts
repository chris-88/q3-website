import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'

/**
 * Costs: plain answers to the price, planning and grant questions homeowners search for, each
 * ending at the price calculator. Markdown in src/content/costs/; prices are never in the
 * Markdown, they come from src/data/costs.json (see CLAUDE.md "Costs").
 */
const costs = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/costs' }),
  schema: z.object({
    /** The question a homeowner types, as the title. */
    title: z.string().min(10).max(90),
    description: z.string().min(50).max(170),
    slug: z
      .string()
      .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
      .max(60),
    published: z.coerce.date(),
    /** When the post was last checked against the live calculator and the site. */
    checked: z.coerce.date(),
    /** Which list on the index: what things cost, or planning, building rules and grants. */
    group: z.enum(['costs', 'rules']),
    /** Position within its group. */
    order: z.number().int(),
    /**
     * Keys in src/data/costs.json: the calculator figures in the answer box, each its own guide
     * range (never added together). None for rules posts.
     */
    figure: z.union([z.string(), z.array(z.string()).min(1).max(3)]).optional(),
    /** The calculator job the post hands over to; none opens the calculator at step 1. */
    job: z
      .enum(['bathroom', 'kitchen', 'whole_home', 'extension', 'attic', 'garage', 'several_rooms'])
      .optional(),
    /** For posts that state rules or grants: the date they were checked against the official text. */
    rulesChecked: z.coerce.date().optional(),
  }),
})

export const collections = { costs }
