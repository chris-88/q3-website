import { CONSENT_KEY, type Consent } from './funnel'

/**
 * The Meta pixel, behind the visitor's choice (funnel brief, 2026-12-10). Nothing from Meta is
 * requested before "Yes, that's fine". The choice is kept in this browser's storage so it is asked
 * once; storage can be blocked, so every read and write is guarded.
 */
export function readConsent(): Consent | null {
  try {
    const v = window.localStorage.getItem(CONSENT_KEY)
    return v === 'yes' || v === 'no' ? v : null
  } catch {
    return null
  }
}

export function writeConsent(value: Consent): void {
  try {
    window.localStorage.setItem(CONSENT_KEY, value)
  } catch {
    // Storage blocked: the choice holds for this page only.
  }
}

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void
  queue: unknown[][]
  push: Fbq
  loaded: boolean
  version: string
}

let loaded = false

/** Meta's standard pixel: loads its script, then PageView and Lead, once per page load. */
export function loadPixel(pixelId: string): void {
  if (loaded) return
  loaded = true
  const w = window as unknown as { fbq?: Fbq; _fbq?: Fbq }
  if (!w.fbq) {
    const n = function (...args: unknown[]) {
      if (n.callMethod) n.callMethod(...args)
      else n.queue.push(args)
    } as Fbq
    n.queue = []
    n.push = n
    n.loaded = true
    n.version = '2.0'
    w.fbq = n
    // Meta's own snippet sets both globals; `_fbq` is its name, not ours.
    // oxlint-disable-next-line no-underscore-dangle
    w._fbq = n
    const t = document.createElement('script')
    t.async = true
    t.src = 'https://connect.facebook.net/en_US/fbevents.js'
    document.head.append(t)
  }
  w.fbq!('init', pixelId)
  w.fbq!('track', 'PageView')
  w.fbq!('track', 'Lead')
}
