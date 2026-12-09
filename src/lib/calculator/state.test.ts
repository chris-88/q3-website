import { describe, expect, it } from 'vitest'
import { configSchema } from './contract'
import { fixtureConfig } from './fixture'
import {
  ANOTHER,
  SEVERAL,
  choose,
  chooseRoomType,
  firstStepCards,
  formatRange,
  fromQuery,
  projectTypeFor,
  resultHeading,
  setLevel,
  setRoomCount,
  setSize,
  stepProblem,
  summary,
  toM2,
  toRequest,
  togglePart,
  emptyState,
} from './state'

const config = configSchema.parse(fixtureConfig)

describe('reading config', () => {
  it('keeps what it can use and drops the rest one item at a time', () => {
    expect(config.roomTypes.map((t) => t.key)).toEqual([
      'whole_home',
      'bathroom',
      'kitchen',
      'bedroom',
      'living_room',
      'garage',
    ])
  })

  it('draws step 1 from config: unknown or empty types are left out, other rooms grouped', () => {
    expect(firstStepCards(config).map((c) => c.choice)).toEqual([
      'whole_home',
      'bathroom',
      'kitchen',
      SEVERAL,
      ANOTHER,
    ])
  })
})

describe('the steps', () => {
  it('a single room: size, parts, then a request with only the parts left on', () => {
    let s = choose(emptyState(), config, 'bathroom')
    expect(stepProblem(s, config, 1)).toBeNull()
    expect(stepProblem(s, config, 2)).toBe('Choose a size, or enter yours.')
    s = setSize(s, { preset: 'typical' })
    s = togglePart(s, 'bathroom', 'electrics', false)
    expect(stepProblem(s, config, 3)).toBeNull()
    expect(toRequest(s, config)).toEqual({
      job: 'room',
      rooms: [
        {
          type: 'bathroom',
          size: { preset: 'typical' },
          parts: ['strip_out', 'plumbing', 'suite', 'wall_tiles', 'floor', 'plaster'],
        },
      ],
    })
    expect(summary(s, config)).toBe('Typical bathroom, about 5 m², 6 of 7 usual parts')
    expect(resultHeading(s, config)).toBe('Bathrooms like this typically cost')
    expect(projectTypeFor(s, config)).toBe('Bathroom')
  })

  it('needs at least one part on', () => {
    let s = setSize(choose(emptyState(), config, 'kitchen'), { m2: 9.5 })
    for (const p of ['strip_out', 'units', 'services', 'floor'])
      s = togglePart(s, 'kitchen', p, false)
    expect(stepProblem(s, config, 3)).toBe('Leave at least one part switched on for each room.')
    expect(toRequest(s, config)).toBeNull()
  })

  it('whole home asks for a level and a floor area, not parts', () => {
    let s = setSize(choose(emptyState(), config, 'whole_home'), { m2: 110 })
    expect(stepProblem(s, config, 3)).toBe('Choose how much work the home needs.')
    s = setLevel(s, 'mid')
    expect(toRequest(s, config)).toEqual({
      job: 'home',
      rooms: [{ type: 'whole_home', size: { m2: 110 }, level: 'mid' }],
    })
    expect(summary(s, config)).toBe('Whole home, about 110 m², mid')
    expect(resultHeading(s, config)).toBe('Homes like this typically cost')
    expect(projectTypeFor(s, config)).toBe('Whole home renovation')
  })

  it('several rooms: counts, sizes and parts per type, one request room per room', () => {
    let s = choose(emptyState(), config, SEVERAL)
    expect(stepProblem(s, config, 2)).toBe('Add at least one room.')
    s = setRoomCount(s, 'bathroom', 2)
    s = setRoomCount(s, 'kitchen', 1)
    s = setRoomCount(s, 'kitchen', 99)
    const request = toRequest(s, config)
    expect(request?.job).toBe('rooms')
    expect(request?.rooms.map((r) => r.type)).toEqual([
      'bathroom',
      'bathroom',
      'kitchen',
      'kitchen',
      'kitchen',
      'kitchen',
      'kitchen',
      'kitchen',
    ])
    expect(request?.rooms[0]?.size).toEqual({ preset: 'typical' })
    expect(resultHeading(s, config)).toBe('Rooms like these typically cost')
    expect(projectTypeFor(s, config)).toBe('Several rooms')
  })

  it('another room: pick which room, then the same as one room', () => {
    let s = choose(emptyState(), config, ANOTHER)
    expect(stepProblem(s, config, 2)).toBe('Choose the room.')
    s = setSize(chooseRoomType(s, config, 'bedroom'), { preset: 'small' })
    expect(toRequest(s, config)?.rooms[0]?.type).toBe('bedroom')
    expect(projectTypeFor(s, config)).toBe('Something else')
  })

  it('changing the job starts the later answers afresh', () => {
    const s = setSize(choose(emptyState(), config, 'bathroom'), { preset: 'large' })
    const t = choose(s, config, 'kitchen')
    expect(t.size).toBeNull()
    expect(t.parts).toEqual({ kitchen: ['strip_out', 'units', 'services', 'floor'] })
  })
})

describe('the query and the request extras', () => {
  it('?job= opens step 2 with a known job; an unknown one starts at step 1', () => {
    expect(fromQuery(config, 'bathroom')).toMatchObject({ step: 2, roomType: 'bathroom' })
    expect(fromQuery(config, 'bedroom')).toMatchObject({
      step: 2,
      choice: ANOTHER,
      roomType: 'bedroom',
    })
    expect(fromQuery(config, 'garage')).toMatchObject({ step: 1, choice: null })
    expect(fromQuery(config, 'nonsense')).toMatchObject({ step: 1 })
    expect(fromQuery(config, null)).toMatchObject({ step: 1 })
  })

  it('passes a clean from slug and the campaign tags through; drops a messy slug', () => {
    const s = setSize(choose(emptyState(), config, 'bathroom'), { preset: 'small' })
    expect(
      toRequest(s, config, { from: 'bathroom-costs-2027', campaign: [['utm_source', 'ig']] }),
    ).toMatchObject({ from: 'bathroom-costs-2027', campaign: { utm_source: 'ig' } })
    expect(toRequest(s, config, { from: '<script>' })).not.toHaveProperty('from')
  })
})

describe('sizes and money', () => {
  it('turns length and width, or a floor area, into square metres', () => {
    expect(toM2('2.5', '2')).toBe(5)
    expect(toM2('3,2', '2')).toBe(6.4)
    expect(toM2('110')).toBe(110)
    expect(toM2('', '2')).toBeNull()
    expect(toM2('-1', '2')).toBeNull()
    expect(toM2('99999')).toBeNull()
  })

  it('formats a range in whole euro', () => {
    expect(formatRange(9000, 14000)).toBe('€9,000 – €14,000')
  })
})
