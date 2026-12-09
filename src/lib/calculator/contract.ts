import { z } from 'zod'

/**
 * The price calculator's backend contract, as the page reads it. The backend owns the contract
 * (chris-88/q3-interiors docs/calculator.md); this file is the page's tolerant reading of it.
 *
 * Tolerance rules: the page draws itself from `config`, so it never hard-codes a room type, part
 * or level. Anything it cannot use (no key, no label) is left out one item at a time; a newer
 * field is ignored; a whole response that does not fit fails into the page's error state.
 */

const label = z.string().trim().min(1)
const key = z.string().trim().min(1).max(64)

/** Parses an array item by item, keeping the items that fit. */
const tolerantList = <T extends z.ZodType>(item: T) =>
  z
    .array(z.unknown())
    .catch([])
    .transform((items) =>
      items.flatMap((i) => {
        const r = item.safeParse(i)
        return r.success ? [r.data as z.output<T>] : []
      }),
    )

const sizePreset = z.object({
  key,
  label,
  hint: z.string().nullish().catch(null),
  m2: z.number().positive(),
})

const part = z.object({
  key,
  label,
  defaultOn: z.boolean().catch(true),
})

const level = z.object({
  key,
  label,
  hint: z.string().nullish().catch(null),
})

const roomType = z.object({
  key,
  label,
  /** Shown under the label on the first step, e.g. "Including en-suites". */
  hint: z.string().nullish().catch(null),
  /** For the result heading: "Bathrooms like this typically cost". */
  plural: z.string().trim().min(1).nullish().catch(null),
  /** "other" types sit behind the "Another room" card. */
  group: z.string().nullish().catch(null),
  /** The booking form's project type label for this job. */
  projectType: z.string().trim().min(1).nullish().catch(null),
  sizes: tolerantList(sizePreset),
  parts: tolerantList(part),
  /** Present for whole home: priced by level and floor area, not by parts. */
  levels: tolerantList(level),
})

export const configSchema = z.object({
  version: z.string().min(1),
  /** The month the table was checked, as shown: "December 2026". */
  checkedMonth: z.string().trim().min(1),
  roomTypes: tolerantList(roomType),
})

export type CalculatorConfig = z.output<typeof configSchema>
export type RoomType = CalculatorConfig['roomTypes'][number]
export type SizePreset = RoomType['sizes'][number]

const range = z.object({ low: z.number().nonnegative(), high: z.number().nonnegative() })

export const calculationSchema = z.object({
  id: z.string().trim().min(1).max(100).nullish().catch(null),
  range,
  lines: tolerantList(z.object({ label, low: z.number(), high: z.number() })),
  leftOut: tolerantList(label),
  checkedMonth: z.string().trim().min(1),
  version: z.string().min(1),
  /** Only when the comparison switch is on. Absent, null or malformed: not shown. */
  industry: range
    .nullish()
    .catch(null)
    .transform((v) => v ?? null),
})

export type Calculation = z.output<typeof calculationSchema>

export type SizeAnswer = { preset: string } | { m2: number }

export interface RoomRequest {
  type: string
  size: SizeAnswer
  parts?: string[]
  level?: string
}

export interface CalculateRequest {
  job: 'room' | 'rooms' | 'home'
  rooms: RoomRequest[]
  /** The blog post slug the visitor came from (`?from=`), if any. */
  from?: string
  campaign?: Record<string, string>
}
