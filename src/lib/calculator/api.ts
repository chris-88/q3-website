import type { z } from 'zod'
import {
  calculationSchema,
  configSchema,
  type CalculateRequest,
  type Calculation,
  type CalculatorConfig,
} from './contract'

/** Why a call failed, in the page's terms. The page shows one plain message for each. */
export type CalculatorErrorKind = 'offline' | 'timeout' | 'limited' | 'server' | 'shape'

export class CalculatorError extends Error {
  constructor(public readonly kind: CalculatorErrorKind) {
    super(kind)
  }
}

export interface ClientOptions {
  /** The booking backend, e.g. https://api.chrisquinn.ie/q3-interiors */
  baseUrl: string
  /** The public anon key (the gateway's router checks it); never anything else. */
  anonKey: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export interface CalculatorClient {
  config(): Promise<CalculatorConfig>
  calculate(request: CalculateRequest): Promise<Calculation>
}

export function createClient(options: ClientOptions): CalculatorClient {
  const url = `${options.baseUrl.replace(/\/+$/, '')}/functions/v1/calculator`
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? 15_000

  async function call<S extends z.ZodType>(body: unknown, schema: S): Promise<z.output<S>> {
    let res: Response
    try {
      res = await fetchImpl(url, {
        method: 'POST',
        headers: {
          apikey: options.anonKey,
          Authorization: `Bearer ${options.anonKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      })
    } catch (error) {
      const name = error instanceof Error ? error.name : ''
      throw new CalculatorError(name === 'TimeoutError' ? 'timeout' : 'offline')
    }
    if (res.status === 429) throw new CalculatorError('limited')
    if (!res.ok) throw new CalculatorError('server')
    let json: unknown
    try {
      json = await res.json()
    } catch {
      throw new CalculatorError('shape')
    }
    const parsed = schema.safeParse(json)
    if (!parsed.success) throw new CalculatorError('shape')
    return parsed.data as z.output<S>
  }

  return {
    config: () => call({ action: 'config' }, configSchema),
    calculate: (request) => call({ action: 'calculate', ...request }, calculationSchema),
  }
}
