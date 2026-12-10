import { describe, expect, it, vi } from 'vitest'
import { CalculatorError, createClient } from './api'
import { fixtureCalculation, fixtureConfig } from './fixture'

const respond = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch

const client = (f: typeof fetch) =>
  createClient({ baseUrl: 'https://api.example.test/q3/', anonKey: 'anon', fetchImpl: f })

const request = {
  version: 1,
  from: 'calculator',
  utm: { source: null, medium: null, campaign: null, content: null, term: null },
  job: 'one_room' as const,
  rooms: [],
}

describe('calculator client', () => {
  it('posts to the one function with the anon key as apikey and bearer', async () => {
    const f = respond(200, fixtureConfig)
    const config = await client(f).config()
    expect(config.version).toBe(2)
    expect(f).toHaveBeenCalledWith(
      'https://api.example.test/q3/functions/v1/calculator',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ action: 'config' }),
        headers: expect.objectContaining({ apikey: 'anon', Authorization: 'Bearer anon' }),
      }),
    )
  })

  it('reads the response into the page’s shape', async () => {
    const r = await client(respond(200, fixtureCalculation)).calculate(request)
    expect(r.id).toBe('6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b')
    expect(r.range).toEqual({ low: 9000, high: 13000 })
    expect(r.rooms[0]?.parts[0]).toEqual({ label: 'Strip out the old room', low: 650, high: 850 })
    expect(r.rooms[0]?.leftOut).toEqual(['Electrics and lighting'])
    expect(r.checkedLabel).toBe('December 2026')
  })

  it('shows the industry range only when the response carries a usable one', async () => {
    expect((await client(respond(200, fixtureCalculation)).calculate(request)).industry).toBeNull()
    const withIt = await client(
      respond(200, { ...fixtureCalculation, industry: { low_eur: 9500, high_eur: 14000 } }),
    ).calculate(request)
    expect(withIt.industry).toEqual({ low: 9500, high: 14000 })
    const broken = await client(
      respond(200, { ...fixtureCalculation, industry: 'lots' }),
    ).calculate(request)
    expect(broken.industry).toBeNull()
  })

  it('maps the contract’s errors to the page’s kinds', async () => {
    await expect(client(respond(500, { error: 'server_error' })).config()).rejects.toMatchObject({
      kind: 'server',
    })
    await expect(client(respond(429, { error: 'rate_limited' })).config()).rejects.toMatchObject({
      kind: 'limited',
    })
    await expect(
      client(respond(422, { error: 'unknown_option', field: 'rooms.0.parts.2' })).calculate(
        request,
      ),
    ).rejects.toMatchObject({ kind: 'unknown_option', field: 'rooms.0.parts.2' })
    await expect(
      client(respond(422, { error: 'invalid', field: 'rooms.0.size' })).calculate(request),
    ).rejects.toMatchObject({ kind: 'invalid' })
    await expect(
      client(respond(413, { error: 'too_large' })).calculate(request),
    ).rejects.toMatchObject({
      kind: 'server',
    })
    await expect(client(respond(200, { nope: true })).config()).rejects.toMatchObject({
      kind: 'shape',
    })
    const offline = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    }) as unknown as typeof fetch
    await expect(client(offline).config()).rejects.toBeInstanceOf(CalculatorError)
    await expect(client(offline).config()).rejects.toMatchObject({ kind: 'offline' })
  })
})

describe('the qualifying questions', () => {
  it('reads questions from config by the contract’s ids', async () => {
    const { fixtureQuestions } = await import('./fixture')
    const config = await client(
      respond(200, { ...fixtureConfig, questions: fixtureQuestions }),
    ).config()
    expect(config.questions.map((q) => q.key)).toEqual(['where', 'home', 'start', 'budget'])
    expect(config.questions[0]?.answers[4]).toEqual({ key: 'elsewhere', label: 'Somewhere else' })
  })

  it('leaves the questions out when the backend sends none', async () => {
    const config = await client(respond(200, fixtureConfig)).config()
    expect(config.questions).toEqual([])
  })

  it('sends qualify and reads its outcome', async () => {
    const f = respond(200, { outcome: 'no', reason: 'area' })
    const out = await client(f).qualify({ id: 'x', answers: { where: 'elsewhere' } })
    expect(out).toEqual({ outcome: 'no', reason: 'area' })
    expect(f).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        body: JSON.stringify({ action: 'qualify', id: 'x', answers: { where: 'elsewhere' } }),
      }),
    )
  })
})
