import type { z } from 'zod'
import {
  calculationSchema,
  configSchema,
  type CalculateRequest,
  type Calculation,
  type CalculatorConfig,
  type FollowUpRequest,
  followUpSchema,
  type QualifyOutcome,
  type QualifyRequest,
  qualifySchema,
} from './contract'

/** Why a call failed, in the page's terms (docs/calculator.md "Errors"). */
export type CalculatorErrorKind =
  'offline' | 'timeout' | 'limited' | 'invalid' | 'unknown_option' | 'server' | 'shape'

export class CalculatorError extends Error {
  constructor(
    public readonly kind: CalculatorErrorKind,
    public readonly field: string | null = null,
  ) {
    super(kind)
  }
}

export interface ClientOptions {
  /** The booking backend, e.g. https://api.chrisquinn.ie/q3-interiors */
  baseUrl: string
  /** The public anon key: the stack's router checks for it. Never anything else. */
  anonKey: string
  fetchImpl?: typeof fetch
  timeoutMs?: number
}

export interface CalculatorClient {
  config(): Promise<CalculatorConfig>
  calculate(request: CalculateRequest): Promise<Calculation>
  qualify(request: QualifyRequest): Promise<QualifyOutcome>
  /** 404 unknown_calculation and 409 not_eligible arrive as `server`: the page says it didn't send. */
  followUp(request: FollowUpRequest): Promise<void>
}

async function errorFor(res: Response): Promise<CalculatorError> {
  if (res.status === 429) return new CalculatorError('limited')
  if (res.status === 422) {
    let body: { error?: unknown; field?: unknown } = {}
    try {
      body = (await res.json()) as typeof body
    } catch {
      // A 422 without a body is still a problem with the answers.
    }
    const field = typeof body.field === 'string' ? body.field : null
    return new CalculatorError(
      body.error === 'unknown_option' ? 'unknown_option' : 'invalid',
      field,
    )
  }
  return new CalculatorError('server')
}

export function createClient(options: ClientOptions): CalculatorClient {
  const url = `${options.baseUrl.replace(/\/+$/, '')}/functions/v1/calculator`
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? 15_000

  async function call<S extends z.ZodType>(
    body: unknown,
    schema: S,
    ms: number = timeoutMs,
  ): Promise<z.output<S>> {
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
        signal: AbortSignal.timeout(ms),
      })
    } catch (error) {
      const name = error instanceof Error ? error.name : ''
      throw new CalculatorError(name === 'TimeoutError' ? 'timeout' : 'offline')
    }
    if (!res.ok) throw await errorFor(res)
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
    qualify: (request) => call({ action: 'qualify', ...request }, qualifySchema, 8_000),
    followUp: async (request) => {
      await call({ action: 'follow_up', ...request }, followUpSchema)
    },
  }
}
