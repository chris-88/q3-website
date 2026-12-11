import { CalculatorError, type CalculatorClient } from './api'
import {
  checkFollowUp,
  FIELD_ERRORS,
  fieldFromServer,
  NOT_SENT,
  showsFollowUp,
  type FollowUpField,
} from './follow-up'
import { contextFrom } from './funnel'

const FIELDS: FollowUpField[] = ['name', 'contact', 'phone', 'email', 'when', 'note']

/**
 * The no page's "leave your number" form: shown only for timing and budget with a calculation in
 * the address. Errors sit under their own field and are tied to it; a failed send keeps what was
 * typed. Nothing is stored on the device.
 */
export function runFollowUp(doc: Document, client: CalculatorClient): void {
  const box = doc.querySelector<HTMLElement>('[data-follow-up]')
  const form = box?.querySelector<HTMLFormElement>('form')
  const { calc, reason } = contextFrom(doc.location.search)
  if (!box || !form || !calc || !showsFollowUp(reason, calc)) return
  box.hidden = false

  const button = form.querySelector<HTMLButtonElement>('button[type="submit"]')
  const formError = form.querySelector<HTMLElement>('[data-form-error]')
  const done = box.querySelector<HTMLElement>('[data-follow-up-done]')

  /** The control that takes focus for a field, and what is marked invalid. */
  const targets = (f: FollowUpField): HTMLElement[] =>
    f === 'contact' || f === 'when'
      ? [...form.querySelectorAll<HTMLElement>(`[data-group="${f}"]`)]
      : [...form.querySelectorAll<HTMLElement>(`[name="${f}"]`)]

  function showErrors(fields: FollowUpField[]) {
    for (const f of FIELDS) {
      const on = fields.includes(f)
      const msg = form!.querySelector<HTMLElement>(`[data-error-for="${f}"]`)
      if (msg) {
        msg.textContent = on ? FIELD_ERRORS[f] : ''
        msg.hidden = !on
      }
      for (const el of targets(f)) {
        if (on) el.setAttribute('aria-invalid', 'true')
        else el.removeAttribute('aria-invalid')
      }
    }
    // A missing contact marks both inputs too.
    for (const n of ['phone', 'email'] as const)
      if (fields.includes('contact'))
        form!.querySelector(`[name="${n}"]`)?.setAttribute('aria-invalid', 'true')
    const first = FIELDS.find((f) => fields.includes(f))
    if (first) {
      const focus =
        first === 'contact'
          ? form!.querySelector<HTMLElement>('[name="phone"]')
          : first === 'when'
            ? form!.querySelector<HTMLElement>('[name="when"]')
            : form!.querySelector<HTMLElement>(`[name="${first}"]`)
      focus?.focus()
    }
  }

  function showFailed(on: boolean) {
    if (!formError) return
    formError.hidden = !on
    formError.textContent = on ? NOT_SENT : ''
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const data = new FormData(form)
    const value = (k: string) => {
      const v = data.get(k)
      return typeof v === 'string' ? v : ''
    }
    showFailed(false)
    const checked = checkFollowUp(calc, {
      name: value('name'),
      phone: value('phone'),
      email: value('email'),
      when: value('when'),
      note: value('note'),
    })
    if ('errors' in checked) {
      showErrors(checked.errors)
      return
    }
    showErrors([])
    if (button) {
      button.disabled = true
      button.textContent = 'Sending…'
    }
    try {
      await client.followUp(checked.request)
      form.hidden = true
      if (done) {
        done.hidden = false
        // The form above it has gone, so bring the thanks into view as well as focusing it.
        done.focus({ preventScroll: true })
        done.scrollIntoView({ block: 'center' })
      }
    } catch (error) {
      const field =
        error instanceof CalculatorError && error.kind === 'invalid'
          ? fieldFromServer(error.field)
          : null
      if (field) showErrors([field])
      else {
        showFailed(true)
        formError?.focus()
      }
    } finally {
      if (button) {
        button.disabled = false
        button.textContent = 'Ask us to get in touch'
      }
    }
  })
}
