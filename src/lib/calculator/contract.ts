import { z } from 'zod'

/**
 * The price calculator's backend contract, as the page reads it. The backend owns the contract:
 * chris-88/q3-interiors `docs/calculator.md` (v1). This file turns its JSON into the page's own
 * shapes and holds to its forward-compatibility rules:
 *
 * - room types, sizes, parts and levels are drawn from the lists, in their order; no key list here;
 * - any unknown field is ignored, at every level;
 * - an unknown job, room type, part or level (or one the page cannot use) is left out, one item at
 *   a time; only a response with nothing usable fails into the page's error state.
 */

const label = z.string().trim().min(1)
const key = z.string().trim().min(1).max(64)
const text = z.string().trim().min(1).nullish().catch(null)
const posNumber = z.number().positive()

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

const sizePreset = z.object({ key, label, m2: posNumber })
const part = z.object({ key, label, default_on: z.boolean().catch(true) })
const level = z.object({ key, label, hint: text })

const roomType = z
  .object({
    key,
    label,
    hint: text,
    project_type_label: text,
    min_m2: posNumber.catch(1),
    max_m2: posNumber.catch(1000),
    sizes: tolerantList(sizePreset),
    parts: tolerantList(part),
    always_left_out: tolerantList(label),
  })
  // A room type the page cannot price (no sizes or no parts) is left out.
  .refine((t) => t.sizes.length > 0 && t.parts.length > 0)
  .transform((t) => ({
    key: t.key,
    label: t.label,
    hint: t.hint ?? null,
    projectType: t.project_type_label ?? null,
    minM2: t.min_m2,
    maxM2: t.max_m2,
    sizes: t.sizes,
    parts: t.parts.map((p) => ({ key: p.key, label: p.label, defaultOn: p.default_on })),
    alwaysLeftOut: t.always_left_out,
  }))

const wholeHome = z
  .object({
    label,
    project_type_label: text,
    min_m2: posNumber.catch(20),
    max_m2: posNumber.catch(600),
    levels: tolerantList(level),
  })
  .refine((h) => h.levels.length > 0)
  .transform((h) => ({
    label: h.label,
    projectType: h.project_type_label ?? null,
    minM2: h.min_m2,
    maxM2: h.max_m2,
    levels: h.levels.map((l) => ({ key: l.key, label: l.label, hint: l.hint ?? null })),
  }))

const job = z.object({ key, label, max_rooms: z.number().int().positive().nullish().catch(null) })

/**
 * A qualifying question after the result (funnel brief, 2026-12-10; `docs/calculator.md`,
 * "The questions in config"). The contract names them `id`; the page calls them `key`.
 */
const answer = z.object({ id: key, label }).transform((a) => ({ key: a.id, label: a.label }))
const question = z
  .object({ id: key, label, answers: tolerantList(answer) })
  .refine((q) => q.answers.length >= 2)
  .transform((q) => ({ key: q.id, label: q.label, answers: q.answers }))

export const configSchema = z
  .object({
    version: z.number().int(),
    checked_label: z.string().trim().min(1),
    jobs: tolerantList(job),
    room_types: tolerantList(roomType),
    whole_home: wholeHome.nullish().catch(null),
    several_rooms_project_type_label: text,
    questions: tolerantList(question),
  })
  .transform((c) => {
    const jobKeys = new Set(c.jobs.map((j) => j.key))
    const several = c.jobs.find((j) => j.key === 'several_rooms')
    return {
      version: c.version,
      checkedLabel: c.checked_label,
      roomTypes: jobKeys.has('one_room') || several ? c.room_types : [],
      oneRoom: jobKeys.has('one_room'),
      severalMax: several && c.room_types.length > 0 ? (several.max_rooms ?? 8) : null,
      severalProjectType: c.several_rooms_project_type_label ?? null,
      home: jobKeys.has('whole_home') ? (c.whole_home ?? null) : null,
      /** Empty when the backend has none: the result then offers the booking buttons as before. */
      questions: c.questions,
    }
  })
  // Nothing the page can price at all: treat as a failed load.
  .refine((c) => (c.oneRoom && c.roomTypes.length > 0) || c.home !== null || c.severalMax !== null)

export type CalculatorConfig = z.output<typeof configSchema>
export type RoomType = CalculatorConfig['roomTypes'][number]
export type SizePreset = RoomType['sizes'][number]
export type WholeHome = NonNullable<CalculatorConfig['home']>

const eur = z.object({ low_eur: z.number().nonnegative(), high_eur: z.number().nonnegative() })
const toRange = (r: z.output<typeof eur>) => ({ low: r.low_eur, high: r.high_eur })

const resultRoom = z
  .object({
    type: key,
    label,
    m2: z.number().nullish().catch(null),
    shown: eur,
    parts: tolerantList(z.object({ label, low_eur: z.number(), high_eur: z.number() })),
    left_out: tolerantList(label),
  })
  .transform((r) => ({
    type: r.type,
    label: r.label,
    m2: r.m2 ?? null,
    shown: toRange(r.shown),
    parts: r.parts.map((p) => ({ label: p.label, low: p.low_eur, high: p.high_eur })),
    leftOut: r.left_out,
  }))

export const calculationSchema = z
  .object({
    id: z.string().trim().min(1).max(100).nullish().catch(null),
    version: z.number().int(),
    checked_label: z.string().trim().min(1),
    shown: eur,
    rooms: tolerantList(resultRoom),
    /** Only while the comparison switch is on. Missing or malformed: no comparison. */
    industry: eur.nullish().catch(null),
  })
  .transform((c) => ({
    id: c.id ?? null,
    version: c.version,
    checkedLabel: c.checked_label,
    range: toRange(c.shown),
    rooms: c.rooms,
    industry: c.industry ? toRange(c.industry) : null,
  }))

export type Calculation = z.output<typeof calculationSchema>

export type SizeAnswer = { preset: string } | { m2: number }

export interface RoomRequest {
  type: string
  size: SizeAnswer
  parts: string[]
}

export interface UtmRequest {
  source: string | null
  medium: string | null
  campaign: string | null
  content: string | null
  term: string | null
}

export type CalculateRequest = {
  version: number
  from: string
  utm: UtmRequest
} & (
  | { job: 'one_room' | 'several_rooms'; rooms: RoomRequest[] }
  | { job: 'whole_home'; home: { level: string; m2: number } }
)

export type Question = CalculatorConfig['questions'][number]

/** What `qualify` decides from the answers (`docs/calculator.md`, "qualify"). */
export const qualifySchema = z.object({
  outcome: z.enum(['yes', 'no']),
  /** Why not, for the no page: area, rent, timing or budget. Anything else reads as timing. */
  reason: z.string().trim().min(1).max(32).nullish().catch(null),
})

export type QualifyOutcome = z.output<typeof qualifySchema>

export interface QualifyRequest {
  /** The calculation the answers belong to. */
  id: string
  answers: Record<string, string>
}

/** "Leave your number" on the no page (`docs/calculator.md`, "follow_up"). */
export interface FollowUpRequest {
  id: string
  name: string
  phone?: string
  email?: string
  when: '3m' | '6m' | '12m'
  note?: string
}

export const followUpSchema = z.object({ ok: z.literal(true) })
