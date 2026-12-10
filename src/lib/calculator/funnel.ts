import { bookingLink, type Appointment } from '../booking'

/**
 * The qualifying funnel after the result (funnel brief, 2026-12-10): four questions, then the yes
 * page or the no page. The backend decides; these are the website's own pieces.
 */
export const YES_PATH = '/price-calculator/next-step/'
export const NO_PATH = '/price-calculator/not-yet/'

export const NO_REASONS = ['area', 'rent', 'timing', 'budget'] as const
export type NoReason = (typeof NO_REASONS)[number]

/** An unknown or missing reason reads as timing, the gentlest. */
export const reasonOf = (value: string | null | undefined): NoReason =>
  (NO_REASONS as readonly string[]).includes(value ?? '') ? (value as NoReason) : 'timing'

/** A calculation id as the backend issues it (a UUID); anything else is dropped. */
export const cleanCalc = (value: string | null | undefined): string | null =>
  value && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    ? value.toLowerCase()
    : null

/** A booking project type label as config gives it: words, spaces and hyphens only. */
export const cleanProjectType = (value: string | null | undefined): string | null => {
  const v = value?.trim() ?? ''
  return /^[A-Za-z][A-Za-z -]{0,39}$/.test(v) ? v : null
}

export interface FunnelContext {
  calc: string | null
  projectType: string | null
}

/** The yes or no page, carrying the calculation, the project type and (for no) the reason. */
export function funnelUrl(
  outcome: 'yes' | 'no',
  ctx: FunnelContext,
  reason?: string | null,
): string {
  const params = new URLSearchParams()
  if (outcome === 'no') params.set('reason', reasonOf(reason))
  if (ctx.calc) params.set('calc', ctx.calc)
  if (ctx.projectType) params.set('project_type', ctx.projectType)
  const q = params.toString().replace(/\+/g, '%20')
  return `${outcome === 'yes' ? YES_PATH : NO_PATH}${q ? `?${q}` : ''}`
}

/** Reads the yes or no page's own address. */
export function contextFrom(search: string): FunnelContext & { reason: NoReason } {
  const p = new URLSearchParams(search)
  return {
    calc: cleanCalc(p.get('calc')),
    projectType: cleanProjectType(p.get('project_type')),
    reason: reasonOf(p.get('reason')),
  }
}

/** The booking link from the yes or no page: exactly what the result's buttons carried. */
export const funnelBookingLink = (appointment: Appointment, ctx: FunnelContext) =>
  bookingLink(appointment, 'calculator', undefined, {
    projectType: ctx.projectType,
    calc: ctx.calc,
  })

/** The pixel id as a build setting: digits only, else no pixel at all. */
export const cleanPixelId = (value: string | null | undefined): string | null => {
  const v = value?.trim() ?? ''
  return /^\d{6,20}$/.test(v) ? v : null
}

export const CONSENT_KEY = 'q3.metaConsent'
export type Consent = 'yes' | 'no'
