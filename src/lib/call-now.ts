import { campaignFrom } from './campaign'

/**
 * "Call now" (brief `q3-call-now-and-phone-enquiries-brief`, slice 1; contract q3-interiors
 * `docs/call-now.md`). The button shows only while the backend says calls are being taken, goes
 * at `closes_at`, and is absent on any doubt. A tap is counted without ever holding up the call.
 */

export interface CallNowStatus {
  open: boolean
  /** Epoch ms of the end of the open period, when given. */
  closesAt: number | null
}

/** The status answer, or null for anything without a boolean `open`. */
export function parseCallNowStatus(json: unknown): CallNowStatus | null {
  if (!json || typeof json !== 'object') return null
  const o = json as Record<string, unknown>
  if (typeof o.open !== 'boolean') return null
  const t = typeof o.closes_at === 'string' ? Date.parse(o.closes_at) : Number.NaN
  return { open: o.open, closesAt: Number.isFinite(t) ? t : null }
}

/** How long to show the button from now, in ms: null for "not at all", Infinity for no end. */
export function showFor(status: CallNowStatus | null, now: number): number | null {
  if (!status?.open) return null
  if (status.closesAt === null) return Number.POSITIVE_INFINITY
  const left = status.closesAt - now
  return left > 0 ? left : null
}

export interface TapBody {
  action: 'tap'
  path: string
  utm: Record<'source' | 'medium' | 'campaign' | 'content' | 'term', string | null>
}

/** The tap's body: the page's path and its campaign tags, nothing else. */
export function tapBody(pathname: string, search: string): TapBody {
  const tags = new Map(campaignFrom(search))
  const tag = (k: string) => tags.get(`utm_${k}`) ?? null
  return {
    action: 'tap',
    path: pathname,
    utm: {
      source: tag('source'),
      medium: tag('medium'),
      campaign: tag('campaign'),
      content: tag('content'),
      term: tag('term'),
    },
  }
}

export interface CallNowOptions {
  fetchImpl?: typeof fetch
  now?: () => number
}

/** Shows every `[data-call-now]` on the page when open, hides them at closing time, counts taps. */
export async function runCallNow(doc: Document, options: CallNowOptions = {}): Promise<void> {
  const boxes = [...doc.querySelectorAll<HTMLElement>('[data-call-now]')]
  const first = boxes[0]
  if (!first) return
  const base = (first.dataset.api ?? '').replace(/\/+$/, '')
  const key = first.dataset.key ?? ''
  if (!base || !key) return
  const url = `${base}/functions/v1/call-now`
  const headers = { apikey: key, Authorization: `Bearer ${key}` }
  const fetchImpl = options.fetchImpl ?? fetch.bind(globalThis)
  const now = options.now ?? Date.now

  let status: CallNowStatus | null = null
  try {
    const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(8000) })
    if (res.ok) status = parseCallNowStatus(await res.json())
  } catch {
    status = null
  }
  const ms = showFor(status, now())
  if (ms === null) return

  for (const box of boxes) {
    box.hidden = false
    box.querySelector('a')?.addEventListener('click', () => {
      // Fire and forget: the tel: link carries on whatever happens here.
      try {
        void fetchImpl(url, {
          method: 'POST',
          keepalive: true,
          headers: { ...headers, 'Content-Type': 'application/json' },
          body: JSON.stringify(tapBody(doc.location.pathname, doc.location.search)),
        }).catch(() => {})
      } catch {
        // Never let counting get in the way of the call.
      }
    })
  }
  if (Number.isFinite(ms))
    setTimeout(() => {
      for (const box of boxes) box.hidden = true
    }, ms)
}
