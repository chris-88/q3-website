import { describe, expect, it } from 'vitest'
import { configSchema } from './contract'
import { fixtureConfig } from './fixture'
import {
  HOME,
  SEVERAL,
  choose,
  emptyState,
  firstStepCards,
  formatRange,
  fromQuery,
  fromValue,
  hasStep3,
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
  utmValue,
} from './state'

const config = configSchema.parse(fixtureConfig)
const siteUtm = {
  source: 'q3website',
  medium: 'referral',
  campaign: null,
  content: 'calculator',
  term: null,
}

describe('reading config (contract v1)', () => {
  it('keeps what it can use and leaves the rest out, one item at a time', () => {
    expect(config.roomTypes.map((t) => t.key)).toEqual([
      'bathroom',
      'kitchen',
      'other_room',
      'extension',
      'attic',
      'garage',
    ])
    expect(config.roomTypes[0]?.parts.map((p) => p.key)).not.toContain(undefined)
    expect(config.roomTypes[0]?.parts).toHaveLength(7)
    expect(config.severalMax).toBe(8)
    expect(config.home?.levels.map((l) => l.key)).toEqual(['light', 'mid', 'full'])
    expect(config.checkedLabel).toBe('December 2026')
  })

  it('draws step 1 from config: whole home, the room types in order, several rooms', () => {
    expect(firstStepCards(config)).toEqual([
      HOME,
      'bathroom',
      'kitchen',
      'other_room',
      'extension',
      'attic',
      'garage',
      SEVERAL,
    ])
  })

  it('leaves out a job the config does not offer', () => {
    const noHome = configSchema.parse({
      ...fixtureConfig,
      jobs: fixtureConfig.jobs.filter((j) => j.key !== 'whole_home'),
    })
    expect(firstStepCards(noHome)).not.toContain(HOME)
  })

  it('refuses a config with nothing it can price', () => {
    expect(
      configSchema.safeParse({ version: 2, checked_label: 'x', jobs: [], room_types: [] }).success,
    ).toBe(false)
  })
})

describe('the steps and the request', () => {
  it('one room: size, parts, and a request with only the parts left on', () => {
    let s = choose(emptyState(), config, 'bathroom')
    expect(stepProblem(s, config, 2)).toBe('Choose a size, or enter yours.')
    s = setSize(s, { preset: 'typical' })
    s = togglePart(s, 'bathroom', 'electrics', false)
    expect(toRequest(s, config)).toEqual({
      version: 2,
      from: 'calculator',
      utm: siteUtm,
      job: 'one_room',
      rooms: [
        {
          type: 'bathroom',
          size: { preset: 'typical' },
          parts: ['strip_out', 'plumbing', 'suite', 'wall_tiles', 'floor', 'plaster_paint'],
        },
      ],
    })
    expect(summary(s, config)).toBe('Typical bathroom, about 5 m², 6 of 7 usual parts')
    expect(resultHeading(s, config)).toBe('Bathrooms like this typically cost')
    expect(projectTypeFor(s, config)).toBe('Bathroom')
  })

  it('a size of your own must sit within the room type’s limits', () => {
    const s = choose(emptyState(), config, 'kitchen')
    expect(stepProblem(setSize(s, { m2: 2 }), config, 2)).toBe('Enter a size between 3 and 60 m².')
    expect(stepProblem(setSize(s, { m2: 9.5 }), config, 2)).toBeNull()
  })

  it('needs at least one part on', () => {
    let s = setSize(choose(emptyState(), config, 'other_room'), { preset: 'small' })
    for (const p of ['plaster', 'paint', 'floor']) s = togglePart(s, 'other_room', p, false)
    expect(stepProblem(s, config, 3)).toBe('Leave at least one part switched on for each room.')
    expect(toRequest(s, config)).toBeNull()
  })

  it('another room reads as "room" in sentences', () => {
    const s = setSize(choose(emptyState(), config, 'other_room'), { preset: 'typical' })
    expect(summary(s, config)).toBe('Typical room, about 14 m², 3 of 3 usual parts')
    expect(resultHeading(s, config)).toBe('Rooms like this typically cost')
    expect(projectTypeFor(s, config)).toBe('Something else')
  })

  it('whole home: a floor area within limits and a level, sent as `home`', () => {
    let s = choose(emptyState(), config, HOME)
    expect(stepProblem(s, config, 2)).toBe('Enter the floor area, between 20 and 600 m².')
    s = setSize(s, { m2: 900 })
    expect(stepProblem(s, config, 2)).toBe('Enter a size between 20 and 600 m².')
    s = setSize(s, { m2: 110 })
    expect(stepProblem(s, config, 3)).toBe('Choose how much work the home needs.')
    s = setLevel(s, 'mid')
    expect(toRequest(s, config)).toEqual({
      version: 2,
      from: 'calculator',
      utm: siteUtm,
      job: 'whole_home',
      home: { level: 'mid', m2: 110 },
    })
    expect(summary(s, config)).toBe('Whole home renovation, about 110 m², mid')
    expect(resultHeading(s, config)).toBe('Homes like this typically cost')
    expect(projectTypeFor(s, config)).toBe('Whole home renovation')
  })

  it('several rooms: counts capped at the config’s maximum, one request room per room', () => {
    let s = choose(emptyState(), config, SEVERAL)
    expect(stepProblem(s, config, 2)).toBe('Add at least one room.')
    s = setRoomCount(s, config, 'bathroom', 2)
    s = setRoomCount(s, config, 'kitchen', 99)
    expect(s.rooms.kitchen?.count).toBe(6)
    s = setRoomCount(s, config, 'other_room', 1)
    expect(s.rooms.other_room?.count).toBe(0)
    const request = toRequest(s, config)
    expect(request?.job).toBe('several_rooms')
    expect(request && 'rooms' in request ? request.rooms.length : 0).toBe(8)
    expect(resultHeading(s, config)).toBe('Rooms like these typically cost')
    expect(projectTypeFor(s, config)).toBe('Several rooms')
  })

  it('changing the job starts the later answers afresh', () => {
    const s = setSize(choose(emptyState(), config, 'bathroom'), { preset: 'large' })
    const t = choose(s, config, 'kitchen')
    expect(t.size).toBeNull()
    expect(Object.keys(t.parts)).toEqual(['kitchen'])
  })
})

describe('the query, from and utm', () => {
  it('?job= opens step 2 for a job it offers; anything else starts at step 1', () => {
    expect(fromQuery(config, 'bathroom')).toMatchObject({ step: 2, choice: 'bathroom' })
    expect(fromQuery(config, HOME)).toMatchObject({ step: 2, choice: HOME })
    expect(fromQuery(config, 'loft_pod')).toMatchObject({ step: 1, choice: null })
    expect(fromQuery(config, null)).toMatchObject({ step: 1 })
  })

  it('from is "calculator" or "blog:<slug>" for a clean slug', () => {
    expect(fromValue(null)).toBe('calculator')
    expect(fromValue('bathroom-costs-2027')).toBe('blog:bathroom-costs-2027')
    expect(fromValue('../../etc')).toBe('calculator')
    expect(fromValue('double--hyphen')).toBe('calculator')
    expect(fromValue('a'.repeat(61))).toBe('calculator')
  })

  it('utm is the page’s own tags, or the website’s when there are none', () => {
    expect(utmValue([])).toEqual(siteUtm)
    expect(
      utmValue([
        ['utm_source', 'instagram'],
        ['utm_campaign', 'bathrooms'],
      ]),
    ).toEqual({
      source: 'instagram',
      medium: null,
      campaign: 'bathrooms',
      content: null,
      term: null,
    })
  })
})

describe('sizes and money', () => {
  it('turns length and width, or a floor area, into square metres to one decimal', () => {
    expect(toM2('2.5', '2')).toBe(5)
    expect(toM2('3,2', '2.15')).toBe(6.9)
    expect(toM2('110')).toBe(110)
    expect(toM2('', '2')).toBeNull()
    expect(toM2('-1', '2')).toBeNull()
  })

  it('formats a range in whole euro', () => {
    expect(formatRange(9000, 14000)).toBe('€9,000 – €14,000')
  })
})

describe('jobs with one part: extension, attic and garage conversion', () => {
  it('has no parts step, sends its one part, and reads well', () => {
    const s = setSize(choose(emptyState(), config, 'extension'), { preset: 'typical' })
    expect(hasStep3(s, config)).toBe(false)
    expect(toRequest(s, config)).toMatchObject({
      job: 'one_room',
      rooms: [{ type: 'extension', size: { preset: 'typical' }, parts: ['build'] }],
    })
    expect(summary(s, config)).toBe('Typical extension, about 25 m²')
    expect(resultHeading(s, config)).toBe('Extensions like this typically cost')
    expect(projectTypeFor(s, config)).toBe('Extension')
  })

  it('names conversions plainly and books a garage as something else', () => {
    const attic = setSize(choose(emptyState(), config, 'attic'), { m2: 30 })
    expect(resultHeading(attic, config)).toBe('Attic conversions like this typically cost')
    expect(summary(attic, config)).toBe('Attic conversion, about 30 m²')
    expect(projectTypeFor(attic, config)).toBe('Attic conversion')
    const garage = setSize(choose(emptyState(), config, 'garage'), { preset: 'typical' })
    expect(projectTypeFor(garage, config)).toBe('Something else')
    expect(stepProblem(setSize(garage, { m2: 60 }), config, 2)).toBe(
      'Enter a size between 8 and 50 m².',
    )
  })

  it('in several rooms, step 3 appears only when some room has parts to choose', () => {
    let s = choose(emptyState(), config, SEVERAL)
    s = setRoomCount(s, config, 'extension', 1)
    s = setRoomCount(s, config, 'garage', 1)
    expect(hasStep3(s, config)).toBe(false)
    expect(toRequest(s, config)).toMatchObject({
      rooms: [
        { type: 'extension', parts: ['build'] },
        { type: 'garage', parts: ['convert'] },
      ],
    })
    s = setRoomCount(s, config, 'kitchen', 1)
    expect(hasStep3(s, config)).toBe(true)
  })

  it('whole home still has its level step', () => {
    expect(hasStep3(choose(emptyState(), config, HOME), config)).toBe(true)
  })
})
