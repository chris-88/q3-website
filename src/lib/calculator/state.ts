import { CAMPAIGN_KEYS } from '../campaign'
import type {
  CalculateRequest,
  CalculatorConfig,
  RoomRequest,
  RoomType,
  SizeAnswer,
  UtmRequest,
} from './contract'

/**
 * The calculator's answers and step, held in memory only (never stored on the device). Pure
 * functions: the page renders from a State and replaces it on every change.
 */
export type Step = 1 | 2 | 3 | 'result'

/** The contract's job keys (docs/calculator.md): the protocol, not a list of room types. */
export const HOME = 'whole_home'
export const SEVERAL = 'several_rooms'

/** Step 1: a room type's key (one room), SEVERAL or HOME. */
export type Choice = string

export interface RoomsEntry {
  count: number
  size: SizeAnswer | null
}

export interface State {
  step: Step
  choice: Choice | null
  size: SizeAnswer | null
  rooms: Record<string, RoomsEntry>
  /** Parts switched on, per room type. */
  parts: Record<string, string[]>
  level: string | null
}

export type Kind = 'one_room' | 'several_rooms' | 'whole_home'

export const emptyState = (): State => ({
  step: 1,
  choice: null,
  size: null,
  rooms: {},
  parts: {},
  level: null,
})

export const typeByKey = (config: CalculatorConfig, key: string | null): RoomType | undefined =>
  key === null ? undefined : config.roomTypes.find((t) => t.key === key)

/** The cards on step 1: whole home, each room type in the config's order, then several rooms. */
export function firstStepCards(config: CalculatorConfig): Choice[] {
  const cards: Choice[] = []
  if (config.home) cards.push(HOME)
  if (config.oneRoom) for (const t of config.roomTypes) cards.push(t.key)
  if (config.severalMax !== null && config.roomTypes.length > 0) cards.push(SEVERAL)
  return cards
}

export function kindOf(state: State): Kind {
  if (state.choice === HOME) return 'whole_home'
  if (state.choice === SEVERAL) return 'several_rooms'
  return 'one_room'
}

const defaultParts = (t: RoomType) => t.parts.filter((p) => p.defaultOn).map((p) => p.key)

/** The middle preset ("typical") as the default size for a room in the several-rooms list. */
export function defaultPreset(t: RoomType): SizeAnswer | null {
  const typical =
    t.sizes.find((s) => s.key === 'typical') ?? t.sizes[Math.floor(t.sizes.length / 2)]
  return typical ? { preset: typical.key } : null
}

/** Step 1: a new choice starts the later steps afresh. */
export function choose(state: State, config: CalculatorConfig, choice: Choice): State {
  if (choice === state.choice) return state
  const next: State = { ...emptyState(), step: state.step, choice }
  if (choice === SEVERAL) {
    for (const t of config.roomTypes) {
      next.rooms[t.key] = { count: 0, size: defaultPreset(t) }
      next.parts[t.key] = defaultParts(t)
    }
  } else if (choice !== HOME) {
    const t = typeByKey(config, choice)
    if (!t) return state
    next.parts[t.key] = defaultParts(t)
  }
  return next
}

/** `?job=<key>`: a job the page can price opens at step 2 with it chosen; anything else: step 1. */
export function fromQuery(config: CalculatorConfig, job: string | null): State {
  const state = emptyState()
  if (!job || !firstStepCards(config).includes(job)) return state
  return { ...choose(state, config, job), step: 2 }
}

export const setSize = (state: State, size: SizeAnswer | null): State => ({ ...state, size })

export const totalRooms = (state: State) =>
  Object.values(state.rooms).reduce((n, r) => n + r.count, 0)

export function setRoomCount(
  state: State,
  config: CalculatorConfig,
  key: string,
  count: number,
): State {
  const entry = state.rooms[key]
  if (!entry) return state
  const others = totalRooms(state) - entry.count
  const max = Math.max(0, (config.severalMax ?? 8) - others)
  const c = Math.max(0, Math.min(max, Math.round(count)))
  return { ...state, rooms: { ...state.rooms, [key]: { ...entry, count: c } } }
}

export function setRoomSize(state: State, key: string, size: SizeAnswer): State {
  const entry = state.rooms[key]
  if (!entry) return state
  return { ...state, rooms: { ...state.rooms, [key]: { ...entry, size } } }
}

export function togglePart(state: State, typeKey: string, part: string, on: boolean): State {
  const current = state.parts[typeKey] ?? []
  const parts = on ? [...new Set([...current, part])] : current.filter((p) => p !== part)
  return { ...state, parts: { ...state.parts, [typeKey]: parts } }
}

export const setLevel = (state: State, level: string): State => ({ ...state, level })

/** Length × width in metres, or a floor area, to square metres (one decimal); null if not usable. */
export function toM2(...values: (string | number)[]): number | null {
  const nums = values.map((v) => (typeof v === 'number' ? v : Number(v.trim().replace(',', '.'))))
  if (nums.length === 0 || nums.some((n) => !Number.isFinite(n) || n <= 0)) return null
  const m2 = Math.round(nums.reduce((a, b) => a * b, 1) * 10) / 10
  return m2 > 0 ? m2 : null
}

/** The size limits for the current job, from config. */
export function sizeLimits(state: State, config: CalculatorConfig): { min: number; max: number } {
  if (kindOf(state) === 'whole_home' && config.home)
    return { min: config.home.minM2, max: config.home.maxM2 }
  const t = typeByKey(config, state.choice)
  return t ? { min: t.minM2, max: t.maxM2 } : { min: 1, max: 1000 }
}

/** The rooms of a several-rooms job that are counted in. */
export const countedRooms = (state: State, config: CalculatorConfig) =>
  config.roomTypes.filter((t) => (state.rooms[t.key]?.count ?? 0) > 0)

/** What stops the visitor moving on from a step, in plain words; null when they can. */
export function stepProblem(state: State, config: CalculatorConfig, step: Step): string | null {
  const kind = kindOf(state)
  if (step === 1) return state.choice ? null : 'Choose the job you are pricing.'
  if (step === 2) {
    if (kind === 'several_rooms')
      return countedRooms(state, config).length > 0 ? null : 'Add at least one room.'
    const { min, max } = sizeLimits(state, config)
    if (!state.size) {
      return kind === 'whole_home'
        ? `Enter the floor area, between ${min} and ${max} m².`
        : 'Choose a size, or enter yours.'
    }
    if ('m2' in state.size && (state.size.m2 < min || state.size.m2 > max))
      return `Enter a size between ${min} and ${max} m².`
    return null
  }
  if (step === 3) {
    if (kind === 'whole_home') return state.level ? null : 'Choose how much work the home needs.'
    const keys =
      kind === 'several_rooms'
        ? countedRooms(state, config).map((t) => t.key)
        : [state.choice ?? '']
    const empty = keys.some((k) => (state.parts[k] ?? []).length === 0)
    return empty ? 'Leave at least one part switched on for each room.' : null
  }
  return null
}

/** The contract's `from`: "calculator", or "blog:<slug>" for a clean slug of at most 60. */
export function fromValue(slug: string | null | undefined): string {
  const s = slug?.trim() ?? ''
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s) && s.length <= 60 ? `blog:${s}` : 'calculator'
}

/**
 * The contract's `utm`: the page URL's campaign tags; with none, the website's own tags, the same
 * the booking link carries by default.
 */
export function utmValue(campaign: [string, string][]): UtmRequest {
  const tags = Object.fromEntries(campaign.map(([k, v]) => [k, v.slice(0, 200)]))
  const has = CAMPAIGN_KEYS.some((k) => tags[k])
  const pick = (k: string) => tags[k] ?? null
  return has
    ? {
        source: pick('utm_source'),
        medium: pick('utm_medium'),
        campaign: pick('utm_campaign'),
        content: pick('utm_content'),
        term: pick('utm_term'),
      }
    : { source: 'q3website', medium: 'referral', campaign: null, content: 'calculator', term: null }
}

export function toRequest(
  state: State,
  config: CalculatorConfig,
  extras: { from?: string | null; campaign?: [string, string][] } = {},
): CalculateRequest | null {
  if ([1, 2, 3].some((s) => stepProblem(state, config, s as Step))) return null
  const base = {
    version: config.version,
    from: fromValue(extras.from),
    utm: utmValue(extras.campaign ?? []),
  }
  const kind = kindOf(state)
  if (kind === 'whole_home') {
    if (!state.size || !('m2' in state.size) || !state.level) return null
    return { ...base, job: 'whole_home', home: { level: state.level, m2: state.size.m2 } }
  }
  let rooms: RoomRequest[] = []
  if (kind === 'several_rooms') {
    rooms = countedRooms(state, config).flatMap((t) => {
      const entry = state.rooms[t.key]
      if (!entry?.size) return []
      const room: RoomRequest = { type: t.key, size: entry.size, parts: state.parts[t.key] ?? [] }
      return Array.from({ length: entry.count }, () => ({ ...room }))
    })
  } else if (state.choice && state.size) {
    rooms = [{ type: state.choice, size: state.size, parts: state.parts[state.choice] ?? [] }]
  }
  if (rooms.length === 0) return null
  return { ...base, job: kind, rooms }
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** The room as a noun in a sentence: "bathroom"; "Another room" reads "room". */
export const noun = (t: RoomType) => t.label.toLowerCase().replace(/^another\s+/, '')

/** "Typical bathroom, about 5 m²" or "Bathroom, about 4.2 m²". */
const sizedName = (t: RoomType, size: SizeAnswer | null): string => {
  if (!size) return t.label
  if ('m2' in size) return `${t.label}, about ${size.m2} m²`
  const p = t.sizes.find((s) => s.key === size.preset)
  return p ? `${capitalise(p.label)} ${noun(t)}, about ${p.m2} m²` : t.label
}

/** One line under the range: "Typical bathroom, about 5 m², 6 of 7 usual parts". */
export function summary(state: State, config: CalculatorConfig): string {
  const kind = kindOf(state)
  if (kind === 'several_rooms') {
    return countedRooms(state, config)
      .map((t) => `${state.rooms[t.key]?.count ?? 0} × ${noun(t)}`)
      .join(', ')
  }
  if (kind === 'whole_home') {
    const level = config.home?.levels.find((l) => l.key === state.level)
    const area = state.size && 'm2' in state.size ? `about ${state.size.m2} m²` : null
    return [config.home?.label, area, level?.label.toLowerCase()].filter(Boolean).join(', ')
  }
  const t = typeByKey(config, state.choice)
  if (!t) return ''
  const on = (state.parts[t.key] ?? []).filter((k) => t.parts.some((p) => p.key === k)).length
  const usual = t.parts.filter((p) => p.defaultOn).length
  // A job with one part (an extension, a conversion) has nothing to count.
  if (t.parts.length <= 1) return sizedName(t, state.size)
  return `${sizedName(t, state.size)}, ${on} of ${usual} usual parts`
}

/** English plural of the last word: "bathroom" to "bathrooms", "attic conversion" to "attic conversions". */
const plural = (s: string) => (/(s|sh|ch|x)$/i.test(s) ? `${s}es` : `${s}s`)

/**
 * "Bathrooms like this typically cost", "Attic conversions like this typically cost". The config
 * has no plural, so the room's noun is made plural plainly ("Another room" reads "Rooms"); several
 * rooms read "Rooms like these typically cost".
 */
export function resultHeading(state: State, config: CalculatorConfig): string {
  const kind = kindOf(state)
  if (kind === 'several_rooms') return 'Rooms like these typically cost'
  if (kind === 'whole_home') return 'Homes like this typically cost'
  const t = typeByKey(config, state.choice)
  if (!t) return 'Rooms like this typically cost'
  return `${capitalise(plural(noun(t)))} like this typically cost`
}

/** Room types the visitor can choose parts for: more than one part. */
export const hasPartChoice = (t: RoomType) => t.parts.length > 1

/**
 * Whether the job has a step 3. Whole home always (the level). One room or several rooms only when
 * some room has parts to choose; an extension or a conversion has one part, so it goes straight
 * from size to the price, sending that one part.
 */
export function hasStep3(state: State, config: CalculatorConfig): boolean {
  const kind = kindOf(state)
  if (kind === 'whole_home') return true
  if (kind === 'several_rooms') {
    // Until a room is counted, keep Continue, so "Add at least one room." can be said.
    const counted = countedRooms(state, config)
    return counted.length === 0 || counted.some(hasPartChoice)
  }
  const t = typeByKey(config, state.choice)
  return t ? hasPartChoice(t) : true
}

/** The booking form's project type for this job: the label config gives for it. */
export function projectTypeFor(state: State, config: CalculatorConfig): string | null {
  const kind = kindOf(state)
  if (kind === 'several_rooms') return config.severalProjectType
  if (kind === 'whole_home') return config.home?.projectType ?? null
  return typeByKey(config, state.choice)?.projectType ?? null
}

const euro = (n: number) => `€${Math.round(n).toLocaleString('en-IE')}`

/** "€9,000 – €14,000". Whole euro, Irish grouping. */
export function formatRange(low: number, high: number): string {
  return `${euro(low)} – ${euro(high)}`
}
