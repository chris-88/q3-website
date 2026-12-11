import { z } from 'zod'
import raw from '../data/your-estimate.json'

/** Video 2, for /your-estimate/: shown only when ready and every file is a path on this site. */
const schema = z.object({
  ready: z.boolean(),
  title: z.string().min(1),
  src: z.string(),
  poster: z.string(),
  captions: z.string(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
})

export type EstimateVideo = z.infer<typeof schema>

const local = (p: string) => p.startsWith('/') && !p.startsWith('//')

export function readEstimateVideo(input: unknown): EstimateVideo | null {
  const v = schema.parse(input)
  return v.ready && local(v.src) && local(v.poster) && local(v.captions) ? v : null
}

export const estimateVideo = readEstimateVideo(raw)
