import { campaignFrom, withCampaign } from '../campaign'
import { cleanPixelId, contextFrom, funnelBookingLink } from './funnel'
import { loadPixel, readConsent, writeConsent } from './pixel'

/**
 * The yes and no pages' one script: puts the calculation and project type on the booking links,
 * shows the no page's reason, and on the yes page asks about Meta before anything from Meta loads.
 */
export function runFunnelPage(doc: Document): void {
  const ctx = contextFrom(doc.location.search)
  const campaign = campaignFrom(doc.location.search)

  for (const a of doc.querySelectorAll<HTMLAnchorElement>('a[data-book]')) {
    const appointment = a.dataset.book === 'visit' ? 'visit' : 'call'
    const href = funnelBookingLink(appointment, ctx)
    a.href = withCampaign(href, campaign, doc.location.href) ?? href
  }
  if (ctx.calc)
    for (const el of doc.querySelectorAll<HTMLElement>('[data-needs-calc]')) el.hidden = false

  // The no page: show the section for the reason (timing when unknown or missing).
  const sections = doc.querySelectorAll<HTMLElement>('[data-reason]')
  if (sections.length > 0) for (const s of sections) s.hidden = s.dataset.reason !== ctx.reason

  // The yes page: the Meta question, only when a pixel id was built in.
  const panel = doc.querySelector<HTMLElement>('[data-consent]')
  const pixelId = cleanPixelId(panel?.dataset.pixelId)
  if (!panel || !pixelId) return
  const choice = readConsent()
  if (choice === 'yes') {
    loadPixel(pixelId)
    return
  }
  if (choice === 'no') return
  panel.hidden = false
  const done = (value: 'yes' | 'no') => {
    writeConsent(value)
    panel.hidden = true
    if (value === 'yes') loadPixel(pixelId)
  }
  panel.querySelector('[data-consent-yes]')?.addEventListener('click', () => done('yes'))
  panel.querySelector('[data-consent-no]')?.addEventListener('click', () => done('no'))
}

/** The privacy page's control: shows the choice on this device and lets it be changed. */
export function runConsentControl(doc: Document): void {
  const box = doc.querySelector<HTMLElement>('[data-consent-control]')
  if (!box || !cleanPixelId(box.dataset.pixelId)) return
  box.hidden = false
  const status = box.querySelector<HTMLElement>('[data-consent-status]')
  const show = () => {
    const c = readConsent()
    if (status)
      status.textContent =
        c === 'yes'
          ? 'Your choice on this device: yes, we may tell Meta.'
          : c === 'no'
            ? 'Your choice on this device: no thanks.'
            : 'You have not made a choice on this device.'
  }
  show()
  box.querySelector('[data-consent-yes]')?.addEventListener('click', () => {
    writeConsent('yes')
    show()
  })
  box.querySelector('[data-consent-no]')?.addEventListener('click', () => {
    writeConsent('no')
    show()
  })
}
