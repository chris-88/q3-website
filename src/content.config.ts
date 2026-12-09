import { defineCollection } from 'astro:content'
import { glob } from 'astro/loaders'
import { z } from 'astro/zod'

/**
 * Costs: plain answers to the price questions homeowners search for, each ending at the price
 * calculator. Markdown in src/content/costs/; the figures are never in the Markdown, they come
 * from src/data/costs.json (see CLAUDE.md "Costs").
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
    /** The calculator job this post hands over to: a key in src/data/costs.json. */
    job: z.enum(['bathroom', 'kitchen', 'whole_home']),
  }),
})

export const collections = { costs }
