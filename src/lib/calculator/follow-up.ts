import type { FollowUpRequest } from './contract'
import type { NoReason } from './funnel'

/**
 * "Leave your number" on the no page (funnel brief, "Added 2026-12-11"; `docs/calculator.md`,
 * "follow_up"). The checks match the backend's, so the visitor hears about a problem before sending;
 * the backend still decides, and its 422 `field` lands on the same field here.
 */

/** Only for these reasons: outside the area and renting get no form. */
export const FOLLOW_UP_REASONS: readonly NoReason[] = ['timing', 'budget']

export const WHEN_CHOICES = [
  ['3m', 'In about 3 months'],
  ['6m', 'In about 6 months'],
  ['12m', 'In about a year'],
] as const

export type When = (typeof WHEN_CHOICES)[number][0]

/** Where an error is shown: one per input, `contact` on the phone and email pair. */
export type FollowUpField = 'name' | 'phone' | 'email' | 'contact' | 'when' | 'note'

export const FIELD_ERRORS: Record<FollowUpField, string> = {
  name: 'Please add your name.',
  phone: 'Please check the phone number.',
  email: 'Please check the email address.',
  contact: 'Please add a phone number or an email address.',
  when: 'Please choose when to get in touch.',
  note: 'Please keep the note to 500 characters.',
}

export const NOT_SENT = 'That didn’t send. Please try again, or ring us.'

export const NAME_MAX = 80
export const NOTE_MAX = 500

export interface FollowUpValues {
  name: string
  phone: string
  email: string
  when: string
  note: string
}

const PHONE = /^[0-9 +().-]{5,30}$/
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function showsFollowUp(reason: NoReason, calc: string | null): boolean {
  return calc !== null && FOLLOW_UP_REASONS.includes(reason)
}

/** The request to send, or the fields to fix (in the form's order). */
export function checkFollowUp(
  id: string,
  v: FollowUpValues,
): { request: FollowUpRequest } | { errors: FollowUpField[] } {
  const name = v.name.trim()
  const phone = v.phone.trim()
  const email = v.email.trim()
  const note = v.note.trim()
  const errors: FollowUpField[] = []
  if (!name || name.length > NAME_MAX || /[\r\n]/.test(name)) errors.push('name')
  if (!phone && !email) errors.push('contact')
  if (phone && (!PHONE.test(phone) || (phone.match(/\d/g)?.length ?? 0) < 5)) errors.push('phone')
  if (email && (email.length > 254 || !EMAIL.test(email))) errors.push('email')
  const when = WHEN_CHOICES.find(([k]) => k === v.when)?.[0]
  if (!when) errors.push('when')
  if (note.length > NOTE_MAX) errors.push('note')
  if (errors.length > 0 || !when) return { errors }
  return {
    request: {
      id,
      name,
      when,
      ...(phone ? { phone } : {}),
      ...(email ? { email } : {}),
      ...(note ? { note } : {}),
    },
  }
}

/** The backend's 422 `field`, as a field on this form; `id` and anything unknown are not. */
export function fieldFromServer(field: string | null): FollowUpField | null {
  const known: readonly string[] = ['name', 'phone', 'email', 'contact', 'when', 'note']
  return field && known.includes(field) ? (field as FollowUpField) : null
}
