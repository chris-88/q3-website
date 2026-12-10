import { z } from 'zod'
import raw from '../data/vsl.json'

/** The yes page's sales video: shown only once approved, and only with a file to show. */
const vslSchema = z.object({
  approved: z.boolean(),
  title: z.string().min(1),
  src: z.string(),
  poster: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
})

const parsed = vslSchema.parse(raw)
export const vsl =
  parsed.approved && parsed.src.startsWith('/') && parsed.poster.startsWith('/') ? parsed : null
