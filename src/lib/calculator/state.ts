import type {
  CalculateRequest,
  CalculatorConfig,
  RoomRequest,
  RoomType,
  SizeAnswer,
} from './contract'

/**
 * The calculator's answers and step, held in memory only (never stored on the device). Pure
 * functions: the page renders from a State and replaces it on every change.
 */
export type Step = 1 | 2 | 3 | 'result'

/** Step 1: a room type's key, "rooms" (several rooms) or "other" (another room, type next). */
export type Choice = string

export const SEVERAL = 'rooms'
export const ANOTHER = 'other'
export const MAX_ROOMS_PER_TYPE = 6
export const MAX_M2 = 2000

export interface RoomsEntry {
  count: number
  size: SizeAnswer | null
}

export interface State {
  step: Step
  choice: Choice | null
  /** The single room or home type being priced (null for several rooms). */
  roomType: string | null
  size: SizeAnswer | null
  rooms: Record<string, RoomsEntry>
  /** Parts switched on, per room type. */
  parts: Record<string, string[]>
  level: string | null
}

export type Kind = 'room' | 'rooms' | 'home'

export const emptyState = (): State => ({
  step: 1,
  choice: null,
  roomType: null,
  size: null,
  rooms: {},
  parts: {},
  level: null,
})

export const typeByKey = (config: CalculatorConfig, key: string | null): RoomType | undefined =>
  key === null ? undefined : config.roomTypes.find((t) => t.key === key)

/** Whole home is any type priced by level; every other usable type is priced by parts. */
export const isHomeType = (t: RoomType) => t.levels.length > 0
const isRoomType = (t: RoomType) => !isHomeType(t) && t.parts.length > 0 && t.sizes.length > 0

/** Room types the page can price; anything without sizes and parts (or levels) is left out. */
export function usableTypes(config: CalculatorConfig): RoomType[] {
  return config.roomTypes.filter((t) => isRoomType(t) || (isHomeType(t) && t.sizes.length > 0))
}

/** The cards on step 1, in the config's order, with "other" types behind one card. */
export function firstStepCards(config: CalculatorConfig): { choice: Choice; type?: RoomType }[] {
  const usable = usableTypes(config)
  const cards: { choice: Choice; type?: RoomType }[] = []
  for (const t of usable.filter((u) => u.group !== 'other')) cards.push({ choice: t.key, type: t })
  if (usable.filter(isRoomType).length >= 2) cards.push({ choice: SEVERAL })
  if (usable.some((t) => t.group === 'other')) cards.push({ choice: ANOTHER })
  return cards
}

export const otherTypes = (config: CalculatorConfig) =>
  usableTypes(config).filter((t) => t.group === 'other')

export const severalTypes = (config: CalculatorConfig) => usableTypes(config).filter(isRoomType)

export function kindOf(state: State, config: CalculatorConfig): Kind {
  if (state.choice === SEVERAL) return 'rooms'
  const t = typeByKey(config, state.roomType)
  return t && isHomeType(t) ? 'home' : 'room'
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
    for (const t of severalTypes(config)) {
      next.rooms[t.key] = { count: 0, size: defaultPreset(t) }
      next.parts[t.key] = defaultParts(t)
    }
    return next
  }
  if (choice === ANOTHER) return next
  return chooseRoomType(next, config, choice)
}

/** Picks the type to price (from step 1, or "Which room?" under "Another room"). */
export function chooseRoomType(state: State, config: CalculatorConfig, key: string): State {
  const t = typeByKey(config, key)
  if (!t) return state
  if (state.roomType === key) return state
  return {
    ...state,
    roomType: key,
    size: null,
    level: null,
    parts: { [key]: defaultParts(t) },
  }
}

/** `?job=<key>`: a known, usable type opens at step 2 with it chosen; anything else is ignored. */
export function fromQuery(config: CalculatorConfig, job: string | null): State {
  const state = emptyState()
  if (!job) return state
  const usable = usableTypes(config)
  if (job === SEVERAL && severalTypes(config).length >= 2)
    return { ...choose(state, config, SEVERAL), step: 2 }
  const t = usable.find((u) => u.key === job)
  if (!t) return state
  const choice = t.group === 'other' ? ANOTHER : t.key
  const chosen = choose(state, config, choice)
  return { ...chooseRoomType(chosen, config, t.key), step: 2 }
}

export const setSize = (state: State, size: SizeAnswer | null): State => ({ ...state, size })

export function setRoomCount(state: State, key: string, count: number): State {
  const entry = state.rooms[key]
  if (!entry) return state
  const c = Math.max(0, Math.min(MAX_ROOMS_PER_TYPE, Math.round(count)))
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

/** Length × width in metres, or a floor area, to square metres; null when not a usable size. */
export function toM2(...values: (string | number)[]): number | null {
  const nums = values.map((v) => (typeof v === 'number' ? v : Number(v.trim().replace(',', '.'))))
  if (nums.some((n) => !Number.isFinite(n) || n <= 0)) return null
  const m2 = Math.round(nums.reduce((a, b) => a * b, 1) * 10) / 10
  return m2 > 0 && m2 <= MAX_M2 ? m2 : null
}

/** The rooms of a several-rooms job that are counted in. */
export const countedRooms = (state: State, config: CalculatorConfig) =>
  severalTypes(config).filter((t) => (state.rooms[t.key]?.count ?? 0) > 0)

/** What stops the visitor moving on from a step, in plain words; null when they can. */
export function stepProblem(state: State, config: CalculatorConfig, step: Step): string | null {
  const kind = kindOf(state, config)
  if (step === 1) return state.choice ? null : 'Choose the job you are pricing.'
  if (step === 2) {
    if (kind === 'rooms')
      return countedRooms(state, config).length > 0 ? null : 'Add at least one room.'
    if (!state.roomType) return 'Choose the room.'
    return state.size ? null : 'Choose a size, or enter yours.'
  }
  if (step === 3) {
    if (kind === 'home') return state.level ? null : 'Choose how much work the home needs.'
    const keys =
      kind === 'rooms' ? countedRooms(state, config).map((t) => t.key) : [state.roomType ?? '']
    const empty = keys.some((k) => (state.parts[k] ?? []).length === 0)
    return empty ? 'Leave at least one part switched on for each room.' : null
  }
  return null
}

export function toRequest(
  state: State,
  config: CalculatorConfig,
  extras: { from?: string | null; campaign?: [string, string][] } = {},
): CalculateRequest | null {
  if ([1, 2, 3].some((s) => stepProblem(state, config, s as Step))) return null
  const kind = kindOf(state, config)
  let rooms: RoomRequest[] = []
  if (kind === 'rooms') {
    rooms = countedRooms(state, config).flatMap((t) => {
      const entry = state.rooms[t.key]
      if (!entry?.size) return []
      const room: RoomRequest = { type: t.key, size: entry.size, parts: state.parts[t.key] ?? [] }
      return Array.from({ length: entry.count }, () => room)
    })
  } else if (state.roomType && state.size) {
    rooms = [
      kind === 'home'
        ? { type: state.roomType, size: state.size, level: state.level ?? '' }
        : { type: state.roomType, size: state.size, parts: state.parts[state.roomType] ?? [] },
    ]
  }
  if (rooms.length === 0) return null
  const request: CalculateRequest = { job: kind, rooms }
  const from = extras.from?.trim()
  if (from && /^[a-z0-9][a-z0-9-]{0,99}$/.test(from)) request.from = from
  if (extras.campaign && extras.campaign.length > 0)
    request.campaign = Object.fromEntries(extras.campaign)
  return request
}

/** "Typical bathroom, about 5 m²" or "Bathroom, about 4.2 m²". */
const sizedName = (t: RoomType, size: SizeAnswer | null): string => {
  if (!size) return t.label
  if ('m2' in size) return `${t.label}, about ${size.m2} m²`
  const p = t.sizes.find((s) => s.key === size.preset)
  return p ? `${capitalise(p.label)} ${t.label.toLowerCase()}, about ${p.m2} m²` : t.label
}

/** One line under the range: "Typical bathroom, about 5 m², 6 of 7 usual parts". */
export function summary(state: State, config: CalculatorConfig): string {
  const kind = kindOf(state, config)
  if (kind === 'rooms') {
    return countedRooms(state, config)
      .map((t) => `${state.rooms[t.key]?.count ?? 0} × ${t.label.toLowerCase()}`)
      .join(', ')
  }
  const t = typeByKey(config, state.roomType)
  if (!t) return ''
  const name = sizedName(t, state.size)
  if (kind === 'home') {
    const level = t.levels.find((l) => l.key === state.level)
    return level ? `${name}, ${level.label.toLowerCase()}` : name
  }
  const on = (state.parts[t.key] ?? []).filter((k) => t.parts.some((p) => p.key === k)).length
  const usual = t.parts.filter((p) => p.defaultOn).length
  return `${name}, ${on} of ${usual} usual parts`
}

const capitalise = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "Bathrooms like this typically cost"; several rooms: "Rooms like these typically cost". */
export function resultHeading(state: State, config: CalculatorConfig): string {
  if (kindOf(state, config) === 'rooms') return 'Rooms like these typically cost'
  const t = typeByKey(config, state.roomType)
  const plural = t?.plural ?? (t ? `${t.label}s` : 'Jobs')
  return `${capitalise(plural)} like this typically cost`
}

/** The booking form's project type for this job (the booking contract's labels). */
export function projectTypeFor(state: State, config: CalculatorConfig): string | null {
  if (kindOf(state, config) === 'rooms') return 'Several rooms'
  return typeByKey(config, state.roomType)?.projectType ?? null
}

/** "€9,000 – €14,000". Whole euro, Irish grouping. */
const euro = (n: number) => `€${Math.round(n).toLocaleString('en-IE')}`

export function formatRange(low: number, high: number): string {
  return `${euro(low)} – ${euro(high)}`
}
