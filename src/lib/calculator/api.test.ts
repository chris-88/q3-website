import { describe, expect, it, vi } from 'vitest'
import { CalculatorError, createClient } from './api'
import { fixtureCalculation, fixtureConfig } from './fixture'

const respond = (status: number, body: unknown) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch

const client = (f: typeof fetch) =>
  createClient({ baseUrl: 'https://api.example.test/q3/', anonKey: 'anon', fetchImpl: f })

describe('calculator client', () => {
  it('posts to the one function with the anon key', async () => {
    const f = respond(200, fixtureConfig)
    const config = await client(f).config()
    expect(config.version).toBe('test-1')
    expect(f).toHaveBeenCalledWith(
      'https://api.example.test/q3/functions/v1/calculator',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ action: 'config' }) }),
    )
  })

  it('shows the industry range only when the response carries a usable one', async () => {
    const without = await client(respond(200, fixtureCalculation)).calculate({
      job: 'room',
      rooms: [],
    })
    expect(without.industry).toBeNull()
    const withIt = await client(
      respond(200, { ...fixtureCalculation, industry: { low: 9500, high: 14000 } }),
    ).calculate({ job: 'room', rooms: [] })
    expect(withIt.industry).toEqual({ low: 9500, high: 14000 })
    const broken = await client(
      respond(200, { ...fixtureCalculation, industry: 'lots' }),
    ).calculate({ job: 'room', rooms: [] })
    expect(broken.industry).toBeNull()
  })

  it("turns failures into the page's error kinds", async () => {
    await expect(client(respond(503, {})).config()).rejects.toMatchObject({ kind: 'server' })
    await expect(client(respond(429, {})).config()).rejects.toMatchObject({ kind: 'limited' })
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
