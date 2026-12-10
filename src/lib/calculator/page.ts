import { bookingLink } from '../booking'
import { cleanCalc, funnelUrl } from './funnel'
import { campaignFrom, withCampaign } from '../campaign'
import { CalculatorError, type CalculatorClient, type CalculatorErrorKind } from './api'
import {
  HOW_WE_KEEP_IT_DOWN,
  LABEL_INDUSTRY,
  LABEL_Q3,
  SAME_JOB,
  sharedScale,
  whyHeading,
} from '../comparison'
import type { Calculation, CalculatorConfig, RoomType } from './contract'
import {
  HOME,
  SEVERAL,
  choose,
  emptyState,
  firstStepCards,
  formatRange,
  fromQuery,
  hasPartChoice,
  hasStep3,
  kindOf,
  noun,
  projectTypeFor,
  resultHeading,
  setLevel,
  setRoomCount,
  setRoomSize,
  setSize,
  sizeLimits,
  stepProblem,
  summary,
  toM2,
  toRequest,
  togglePart,
  totalRooms,
  typeByKey,
  type State,
  type Step,
} from './state'

/**
 * Draws the price calculator into `root` and runs it. Everything lives in this closure: nothing
 * is written to cookies, localStorage or sessionStorage.
 */

type Child = Node | string | null | undefined | false
interface Props {
  class?: string
  text?: string
  attrs?: Record<string, string | undefined>
  on?: Partial<Record<keyof HTMLElementEventMap, (e: Event) => void>>
}

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  if (props.class) el.className = props.class
  if (props.text !== undefined) el.textContent = props.text
  for (const [k, v] of Object.entries(props.attrs ?? {})) if (v !== undefined) el.setAttribute(k, v)
  for (const [k, fn] of Object.entries(props.on ?? {})) if (fn) el.addEventListener(k, fn)
  for (const c of children) if (c) el.append(c)
  return el
}

const PAGE = 'calculator'
const PRIVACY_HREF = '/privacy/#calculator'

const ERROR_TEXT: Record<CalculatorErrorKind, string> = {
  offline: 'We could not reach our system. Check your connection and try again.',
  timeout: 'That took too long. Your answers are kept: try again.',
  limited: 'Please try again in a while.',
  invalid: 'Something in your answers did not work for us. Check the sizes and try again.',
  unknown_option: 'Our price list has just been updated. Check your answers and try again.',
  server: 'Something went wrong on our side. Your answers are kept: try again.',
  shape: 'Something went wrong on our side. Your answers are kept: try again.',
}

const WHAT_MOVES_IT = [
  'The fittings and tiles you choose',
  'What we find behind walls and under floors',
  'Moving the toilet, shower or walls',
  'Access, parking and how many floors up',
]
/** Jobs that are not a room refit get their own lines; anything else uses the list above. */
const WHAT_MOVES_IT_BY_TYPE: Record<string, string[]> = {
  extension: [
    'The ground and the foundations',
    'Opening up the back of the house, and any steel to hold it',
    'Drains, water and power brought to the new room',
    'The finish you choose inside',
    'Access, parking and how materials get to the back',
  ],
  attic: [
    'Where the stairs can go',
    'Head height under the roof',
    'Fire safety for a new floor in the house',
    'Roof windows or a dormer',
    'The finish you choose inside',
  ],
  garage: [
    'Raising and insulating the floor',
    'Filling in the garage door opening',
    'Heat, light and power brought in from the house',
    'The finish you choose inside',
    'Access, parking and how far materials have to travel',
  ],
}
/** Never covered by the calculator: no part of any room type is structural or design work. */
const NEVER_COVERED = 'Structural work, planning and design fees'

const card =
  'flex min-h-16 cursor-pointer flex-col justify-center rounded-control border border-edge px-5 py-3 hover:border-ink has-[input:checked]:border-2 has-[input:checked]:border-ink has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-3 has-[input:focus-visible]:outline-action'
/** Step 1 with many choices: the same cards, tighter, so eight fit a phone screen. */
const compactCard =
  'flex min-h-12 cursor-pointer flex-col justify-center rounded-control border border-edge px-4 py-2 hover:border-ink has-[input:checked]:border-2 has-[input:checked]:border-ink has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-3 has-[input:focus-visible]:outline-action'
const chip =
  'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-edge px-4 text-ink has-[input:checked]:border-ink has-[input:checked]:bg-ink has-[input:checked]:text-white has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-3 has-[input:focus-visible]:outline-action'
const secondaryBtn =
  'inline-flex min-h-12 items-center justify-center rounded-control border border-action bg-white px-6 font-medium text-action hover:underline disabled:cursor-not-allowed disabled:border-edge disabled:text-muted disabled:no-underline'
const quietLink = 'inline-flex min-h-12 items-center font-medium text-ink underline'
const field = 'min-h-12 w-full rounded-control border border-edge bg-white px-3 text-base'

function loadingView() {
  return h('p', {
    class: 'text-muted',
    attrs: { role: 'status' },
    text: 'Loading the price calculator…',
  })
}

function stepHeader(step: 1 | 2 | 3, title: string, total: 2 | 3 = 3) {
  return h(
    'div',
    { class: 'flex flex-col gap-1' },
    h('p', { class: 'text-sm text-muted', text: `Step ${step} of ${total}` }),
    h('h2', {
      class: 'text-section font-medium',
      text: title,
      attrs: { 'data-step-heading': '', tabindex: '-1', id: 'calc-step-heading' },
    }),
  )
}

function radio(name: string, value: string, checked: boolean, onPick: () => void) {
  return h('input', {
    class: 'sr-only',
    attrs: { type: 'radio', name, value, ...(checked ? { checked: '' } : {}) },
    on: { change: onPick },
  })
}

function alertBox(title: string, body: string) {
  return h(
    'div',
    { class: 'rounded-control border-2 border-ink p-4', attrs: { role: 'alert', tabindex: '-1' } },
    h('p', { class: 'font-medium', text: title }),
    h('p', { text: body }),
  )
}

function sizeField(id: string, label: string, value: string, onInput: () => void) {
  return h(
    'div',
    { class: 'flex min-w-0 flex-1 flex-col gap-2' },
    h('label', { class: 'font-medium', attrs: { for: id }, text: label }),
    h('input', {
      class: field,
      attrs: { id, inputmode: 'decimal', autocomplete: 'off', value },
      on: { input: onInput },
    }),
  )
}

function partsList(parts: Calculation['rooms'][number]['parts']) {
  return h(
    'dl',
    { class: 'flex flex-col' },
    ...parts.map((p) =>
      h(
        'div',
        { class: 'flex justify-between gap-4 border-t border-rule py-3' },
        h('dt', { text: p.label }),
        h('dd', { class: 'shrink-0 text-right', text: formatRange(p.low, p.high) }),
      ),
    ),
  )
}

/** The two ranges on one shared scale (UX review 12). The bars are decorative; the text carries it. */
function comparisonBlock(
  industry: { low: number; high: number },
  q3: { low: number; high: number },
) {
  const scale = sharedScale(industry, q3)
  const row = (
    key: 'industry' | 'q3',
    label: string,
    range: { low: number; high: number },
    bar: { left: number; width: number },
  ) =>
    h(
      'div',
      { class: 'flex flex-col gap-2', attrs: { 'data-row': key } },
      h(
        'div',
        { class: 'flex flex-wrap items-baseline justify-between gap-x-4' },
        h('p', {
          class: key === 'q3' ? 'text-ink' : 'text-muted',
          attrs: { 'data-label': '' },
          text: label,
        }),
        h('p', {
          class: key === 'q3' ? 'text-section font-medium text-ink' : 'text-title text-muted',
          attrs: { 'data-value': '' },
          text: formatRange(range.low, range.high),
        }),
      ),
      h(
        'div',
        {
          class: 'relative h-2.5 border-t border-dotted border-rule',
          attrs: { 'aria-hidden': 'true' },
        },
        h('span', {
          class: `absolute top-0 h-2.5 rounded-sm ${key === 'q3' ? 'bg-ink' : 'bg-[#BDBDBD]'}`,
          attrs: { 'data-bar': key, style: `left:${bar.left}%;width:${bar.width}%` },
        }),
      ),
    )
  return h(
    'div',
    {
      class: 'flex flex-col gap-5 border-t-2 border-b border-ink border-b-rule pt-4 pb-5',
      attrs: { 'data-compare': '' },
    },
    row('industry', LABEL_INDUSTRY, industry, scale.industry),
    row('q3', LABEL_Q3, q3, scale.q3),
  )
}

/** "How we keep the price down" (or "How we run your job"): the four items, wording from review 12. */
function whySection(heading: string, extra: string) {
  return h(
    'section',
    { class: `flex flex-col ${extra}`, attrs: { 'aria-labelledby': 'calc-why', 'data-why': '' } },
    h('h3', { class: 'text-title font-medium pb-3', attrs: { id: 'calc-why' }, text: heading }),
    h(
      'ul',
      { class: 'flex flex-col' },
      ...HOW_WE_KEEP_IT_DOWN.map((item) =>
        h(
          'li',
          { class: 'flex flex-col gap-1 border-t border-rule py-3' },
          h('span', { class: 'font-medium', text: item.title }),
          h('span', { text: item.text }),
        ),
      ),
    ),
  )
}

/** Keeps what still fits a refreshed config: the job if it is still offered, parts it still has. */
function reconcile(state: State, config: CalculatorConfig): State {
  if (!state.choice || !firstStepCards(config).includes(state.choice)) return emptyState()
  const parts: Record<string, string[]> = {}
  for (const [k, on] of Object.entries(state.parts)) {
    const t = typeByKey(config, k)
    if (t) parts[k] = on.filter((p) => t.parts.some((q) => q.key === p))
  }
  const rooms = Object.fromEntries(
    Object.entries(state.rooms).filter(([k]) => typeByKey(config, k)),
  )
  const level =
    state.level && config.home?.levels.some((l) => l.key === state.level) ? state.level : null
  return { ...state, parts, rooms, level }
}

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']
/** "four quick questions": small counts as words. */
const countWord = (n: number) => WORDS[n] ?? String(n)

export interface RunOptions {
  root: HTMLElement
  client: CalculatorClient
  location: Location
}

export function runCalculator({ root, client, location }: RunOptions): void {
  const params = new URLSearchParams(location.search)
  const campaign = campaignFrom(location.search)
  let config: CalculatorConfig | null = null
  let state: State = emptyState()
  let result: Calculation | null = null
  let busy = false
  let problem: string | null = null
  let callError: CalculatorErrorKind | null = null
  let customOpen = false
  let focusNext: 'heading' | 'error' | null = null
  // The qualifying questions after the result (funnel brief, 2026-12-10).
  let qIndex: number | null = null
  let qAnswers: Record<string, string> = {}
  let qualifying = false

  /** A booking link, with the visitor's campaign tags carried as on every other page. */
  const book = (appointment: 'call' | 'visit', calc: string | null) => {
    const href = bookingLink(appointment, PAGE, undefined, {
      projectType: config ? projectTypeFor(state, config) : null,
      calc,
    })
    return withCampaign(href, campaign, location.href) ?? href
  }

  /** The page's opening: the calculator's own, or the questions' once the price has been seen. */
  const doc = root.ownerDocument
  const introTitle = doc.querySelector<HTMLElement>('[data-intro-title]')
  const introLine = doc.querySelector<HTMLElement>('[data-intro-line]')
  const calcTitle = introTitle?.textContent?.trim() ?? ''
  const calcLine = introLine?.textContent?.replace(/\s+/g, ' ').trim() ?? ''
  function setIntro() {
    const asking = state.step === 'result' && result !== null && qIndex !== null && !!config
    if (introTitle) {
      const n = countWord(config?.questions.length ?? 4)
      introTitle.textContent = asking
        ? `${n.charAt(0).toUpperCase()}${n.slice(1)} quick questions`
        : calcTitle
    }
    if (introLine)
      introLine.textContent = asking
        ? 'So we know whether a call is the right next step.'
        : calcLine
  }

  function render() {
    setIntro()
    root.replaceChildren(config ? view(config) : loadingView())
    if (focusNext === 'heading') root.querySelector<HTMLElement>('[data-step-heading]')?.focus()
    if (focusNext === 'error') root.querySelector<HTMLElement>('[role="alert"]')?.focus()
    focusNext = null
  }

  function update(next: State, opts: { focus?: boolean } = {}) {
    state = next
    problem = null
    if (opts.focus) focusNext = 'heading'
    render()
  }

  function go(step: Step) {
    if (config && typeof step === 'number' && typeof state.step === 'number' && step > state.step) {
      const issue = stepProblem(state, config, state.step)
      if (issue) {
        problem = issue
        focusNext = 'error'
        render()
        return
      }
    }
    callError = null
    update({ ...state, step }, { focus: true })
  }

  async function load() {
    root.replaceChildren(loadingView())
    try {
      config = await client.config()
      state = fromQuery(config, params.get('job'))
      render()
    } catch (error) {
      const kind = error instanceof CalculatorError ? error.kind : 'server'
      root.replaceChildren(loadFailedView(kind))
      root.querySelector<HTMLElement>('[role="alert"]')?.focus()
    }
  }

  /** The price list moved on: fetch it again and keep what still fits. */
  async function refreshConfig() {
    try {
      config = await client.config()
      state = reconcile(state, config)
    } catch {
      // Keep the old config; the next calculate says if it no longer fits.
    }
  }

  async function calculate() {
    if (!config || busy) return
    const issue =
      stepProblem(state, config, 2) ??
      (hasStep3(state, config) ? stepProblem(state, config, 3) : null)
    const request = toRequest(state, config, { from: params.get('from'), campaign })
    if (issue || !request) {
      problem = issue ?? 'Check your answers and try again.'
      focusNext = 'error'
      render()
      return
    }
    busy = true
    callError = null
    render()
    try {
      result = await client.calculate(request)
      busy = false
      update({ ...state, step: 'result' }, { focus: true })
      if (result.version !== config.version) void refreshConfig()
    } catch (error) {
      busy = false
      callError = error instanceof CalculatorError ? error.kind : 'server'
      if (callError === 'unknown_option') {
        await refreshConfig()
        if (state.step !== 2 && state.step !== 3) state = { ...state, step: 1 }
      }
      focusNext = 'error'
      render()
    }
  }

  // ---------------------------------------------------------------------------------------------
  // Views
  // ---------------------------------------------------------------------------------------------

  function loadFailedView(kind: CalculatorErrorKind) {
    return h(
      'div',
      { class: 'flex flex-col gap-4' },
      alertBox('The price calculator did not load.', ERROR_TEXT[kind]),
      h('button', {
        class: `${secondaryBtn} self-start`,
        attrs: { type: 'button' },
        text: 'Try again',
        on: { click: () => void load() },
      }),
      h(
        'p',
        {},
        'You can still talk it through with us: ',
        h('a', {
          class: 'underline',
          attrs: { href: book('call', null) },
          text: 'book a free call',
        }),
        '.',
      ),
    )
  }

  function problemBox() {
    if (!problem) return null
    return h('p', {
      class: 'rounded-control border-2 border-ink px-4 py-3 font-medium',
      attrs: { role: 'alert', tabindex: '-1' },
      text: problem,
    })
  }

  function nav(back: Step | null, forward: HTMLElement) {
    return h(
      'div',
      { class: 'flex flex-col gap-3 sm:flex-row-reverse sm:justify-end' },
      forward,
      back !== null &&
        h('button', {
          class: secondaryBtn,
          attrs: { type: 'button' },
          text: 'Back',
          on: { click: () => go(back) },
        }),
    )
  }

  const continueBtn = (to: Step) =>
    h('button', {
      class: 'btn',
      attrs: { type: 'button' },
      text: 'Continue',
      on: { click: () => go(to) },
    })

  /** "What moves it" for the job: its own lines for an extension or a conversion. */
  const movesIt = () =>
    (kindOf(state) === 'one_room' && state.choice && WHAT_MOVES_IT_BY_TYPE[state.choice]) ||
    WHAT_MOVES_IT

  /** Two steps when there is nothing to choose on step 3 (an extension, a conversion). */
  const steps = (): 2 | 3 => (config && !hasStep3(state, config) ? 2 : 3)

  /** The price button, its status, any error and the line about what we save. */
  function submitBlock(back: Step): Child[] {
    const submit = h('button', {
      class: 'btn w-full sm:w-auto',
      attrs: { type: 'button', ...(busy ? { 'aria-disabled': 'true' } : {}) },
      text: busy ? 'Working it out…' : 'See the typical price',
      on: { click: () => void calculate() },
    })
    return [
      callError && alertBox('We could not work out the price.', ERROR_TEXT[callError]),
      h(
        'div',
        { class: 'flex flex-col gap-3' },
        nav(back, submit),
        h('p', {
          class: 'sr-only',
          attrs: { role: 'status' },
          text: busy ? 'Working it out' : '',
        }),
        h(
          'p',
          { class: 'text-sm text-muted' },
          'We save your answers and the range we show, without your name. If you book a call, we’ll see them. ',
          h('a', { class: 'underline', attrs: { href: PRIVACY_HREF }, text: 'How we use them' }),
        ),
      ),
    ]
  }

  /** Step 2's way forward: Continue to step 3, or straight to the price when there is no step 3. */
  function forward2(): Child[] {
    if (steps() === 3) return [nav(1, continueBtn(3))]
    return submitBlock(1)
  }

  function view(cfg: CalculatorConfig): HTMLElement {
    if (state.step === 'result' && result && qIndex !== null) return questionView(cfg, result)
    if (state.step === 'result' && result) return resultView(cfg, result)
    // The steps keep a reading column; the result may use the page's width.
    const step = state.step === 2 ? step2(cfg) : state.step === 3 ? step3(cfg) : step1(cfg)
    return h('div', { class: 'max-w-[40rem]' }, step)
  }

  function step1(cfg: CalculatorConfig) {
    const choices = firstStepCards(cfg)
    const compact = choices.length > 5
    const cards = choices.map((choice) => {
      const t = typeByKey(cfg, choice)
      const title =
        choice === HOME ? (cfg.home?.label ?? '') : choice === SEVERAL ? 'Several rooms' : t!.label
      const hint =
        choice === HOME
          ? 'Most or all of the house'
          : choice === SEVERAL
            ? 'Pick the rooms next'
            : t?.hint
      return h(
        'label',
        { class: compact ? compactCard : card },
        radio('calc-job', choice, state.choice === choice, () =>
          update(choose(state, cfg, choice)),
        ),
        h('span', { class: compact ? 'font-medium' : 'text-lg font-medium', text: title }),
        hint && h('span', { class: compact ? 'text-sm text-muted' : 'text-muted', text: hint }),
      )
    })
    return h(
      'div',
      { class: 'flex flex-col gap-6' },
      stepHeader(1, 'What are you doing?'),
      problemBox(),
      h(
        'fieldset',
        {
          class: `m-0 flex flex-col border-0 p-0 ${compact ? 'gap-2' : 'gap-3'}`,
          attrs: { 'aria-labelledby': 'calc-step-heading' },
        },
        ...cards,
      ),
      nav(null, continueBtn(2)),
    )
  }

  function sizeCards(t: RoomType) {
    const current = state.size
    return t.sizes.map((s) =>
      h(
        'label',
        { class: card },
        radio(
          'calc-size',
          s.key,
          !!current && 'preset' in current && current.preset === s.key,
          () => {
            customOpen = false
            update(setSize(state, { preset: s.key }))
          },
        ),
        h('span', { class: 'text-lg font-medium', text: s.label }),
        h('span', { class: 'text-muted', text: `About ${s.m2} m²` }),
      ),
    )
  }

  /** Typing updates the answer without redrawing the inputs, so the cursor stays put. */
  function onOwnSize() {
    const vals = [...root.querySelectorAll<HTMLInputElement>('#calc-own-size input')].map(
      (i) => i.value,
    )
    const m2 = toM2(...vals)
    state = setSize(state, m2 === null ? null : { m2 })
    for (const r of root.querySelectorAll<HTMLInputElement>('input[name="calc-size"]'))
      r.checked = false
    const out = root.querySelector('#calc-own-size output')
    if (out) out.textContent = m2 === null ? '' : `About ${m2} m²`
  }

  function ownRoomSize() {
    const current = state.size && 'm2' in state.size ? state.size.m2 : null
    const open = customOpen || current !== null
    const toggle = h('button', {
      class: `${quietLink} self-start`,
      attrs: { type: 'button', 'aria-expanded': String(open), 'aria-controls': 'calc-own-size' },
      text: 'I know the size',
      on: {
        click: () => {
          customOpen = !open
          render()
          if (customOpen) root.querySelector<HTMLInputElement>('#calc-own-size input')?.focus()
        },
      },
    })
    if (!open) return toggle
    return h(
      'div',
      { class: 'flex flex-col gap-3' },
      toggle,
      h(
        'div',
        { class: 'flex flex-col gap-3', attrs: { id: 'calc-own-size' } },
        h(
          'div',
          { class: 'flex items-end gap-3' },
          sizeField('calc-length', 'Length (m)', '', onOwnSize),
          h('span', { class: 'pb-3', attrs: { 'aria-hidden': 'true' }, text: '×' }),
          sizeField('calc-width', 'Width (m)', '', onOwnSize),
        ),
        h('output', {
          class: 'text-muted',
          attrs: { 'aria-live': 'polite' },
          text: current !== null ? `About ${current} m²` : '',
        }),
        h('p', { class: 'text-sm text-muted', text: 'No tape? One long stride is about a metre.' }),
      ),
    )
  }

  function step2(cfg: CalculatorConfig) {
    const kind = kindOf(state)
    if (kind === 'several_rooms') return step2Rooms(cfg)
    if (kind === 'whole_home') {
      const { min, max } = sizeLimits(state, cfg)
      const current = state.size && 'm2' in state.size ? String(state.size.m2) : ''
      return h(
        'div',
        { class: 'flex flex-col gap-6' },
        stepHeader(2, 'How big is the home?', steps()),
        problemBox(),
        h(
          'div',
          { class: 'flex max-w-xs flex-col gap-2', attrs: { id: 'calc-own-size' } },
          sizeField('calc-area', 'Floor area (m²)', current, onOwnSize),
          h('output', {
            class: 'text-muted',
            attrs: { 'aria-live': 'polite' },
            text: current ? `About ${current} m²` : '',
          }),
          h('p', {
            class: 'text-sm text-muted',
            text: `Between ${min} and ${max} m². It is on your BER certificate.`,
          }),
        ),
        ...forward2(),
      )
    }
    const t = typeByKey(cfg, state.choice)
    if (!t) return step1(cfg)
    return h(
      'div',
      { class: 'flex flex-col gap-6' },
      stepHeader(2, `How big is the ${noun(t)}?`, steps()),
      problemBox(),
      h(
        'fieldset',
        {
          class: 'm-0 flex flex-col gap-3 border-0 p-0',
          attrs: { 'aria-labelledby': 'calc-step-heading' },
        },
        ...sizeCards(t),
      ),
      ownRoomSize(),
      ...forward2(),
    )
  }

  function step2Rooms(cfg: CalculatorConfig) {
    const max = cfg.severalMax ?? 8
    const full = totalRooms(state) >= max
    const rows = cfg.roomTypes.map((t) => {
      const entry = state.rooms[t.key] ?? { count: 0, size: null }
      const name = noun(t)
      const counter = h(
        'div',
        { class: 'flex items-center gap-2' },
        h('button', {
          class: `${secondaryBtn} w-12 px-0`,
          attrs: {
            type: 'button',
            'aria-label': `One less: ${name}`,
            ...(entry.count === 0 ? { disabled: '' } : {}),
          },
          text: '−',
          on: { click: () => update(setRoomCount(state, cfg, t.key, entry.count - 1)) },
        }),
        h('output', {
          class: 'w-8 text-center text-lg font-medium',
          attrs: { 'aria-live': 'polite', 'aria-label': `${t.label}: ${entry.count}` },
          text: String(entry.count),
        }),
        h('button', {
          class: `${secondaryBtn} w-12 px-0`,
          attrs: {
            type: 'button',
            'aria-label': `One more: ${name}`,
            ...(full ? { disabled: '' } : {}),
          },
          text: '+',
          on: { click: () => update(setRoomCount(state, cfg, t.key, entry.count + 1)) },
        }),
      )
      const id = `calc-size-${t.key}`
      const sizeSelect =
        entry.count > 0 &&
        h(
          'div',
          { class: 'flex flex-col gap-2' },
          h('label', {
            class: 'text-sm text-muted',
            attrs: { for: id },
            text: `Size of each: ${name}`,
          }),
          h(
            'select',
            {
              class: field,
              attrs: { id },
              on: {
                change: (e) =>
                  update(
                    setRoomSize(state, t.key, { preset: (e.target as HTMLSelectElement).value }),
                  ),
              },
            },
            ...t.sizes.map((s) =>
              h('option', {
                attrs: {
                  value: s.key,
                  ...(entry.size && 'preset' in entry.size && entry.size.preset === s.key
                    ? { selected: '' }
                    : {}),
                },
                text: `${s.label}, about ${s.m2} m²`,
              }),
            ),
          ),
        )
      return h(
        'li',
        { class: 'flex flex-col gap-3 border-t border-rule py-4' },
        h(
          'div',
          { class: 'flex items-center justify-between gap-4' },
          h('span', { class: 'text-lg font-medium', text: t.label }),
          counter,
        ),
        sizeSelect,
      )
    })
    return h(
      'div',
      { class: 'flex flex-col gap-6' },
      stepHeader(2, 'Which rooms?', steps()),
      problemBox(),
      h('p', { class: 'text-muted', text: `Up to ${max} rooms.` }),
      h('ul', { class: 'flex flex-col' }, ...rows),
      ...forward2(),
    )
  }

  function partChips(t: RoomType, showLegend: boolean) {
    const on = new Set(state.parts[t.key] ?? [])
    return h(
      'fieldset',
      { class: 'm-0 flex flex-col gap-3 border-0 p-0' },
      h('legend', { class: showLegend ? 'mb-3 font-medium' : 'sr-only', text: t.label }),
      h(
        'div',
        { class: 'flex flex-wrap gap-2' },
        ...t.parts.map((p) =>
          h(
            'label',
            { class: chip },
            h('input', {
              class: 'sr-only',
              attrs: { type: 'checkbox', value: p.key, ...(on.has(p.key) ? { checked: '' } : {}) },
              on: {
                change: (e) =>
                  update(togglePart(state, t.key, p.key, (e.target as HTMLInputElement).checked)),
              },
            }),
            h('span', { attrs: { 'aria-hidden': 'true' }, text: on.has(p.key) ? '✓' : '+' }),
            h('span', { text: p.label }),
          ),
        ),
      ),
    )
  }

  function step3(cfg: CalculatorConfig) {
    const kind = kindOf(state)
    let body: Child[]
    let title = 'What does the job include?'
    if (kind === 'whole_home') {
      title = 'How much work does the home need?'
      body = [
        h(
          'fieldset',
          {
            class: 'm-0 flex flex-col gap-3 border-0 p-0',
            attrs: { 'aria-labelledby': 'calc-step-heading' },
          },
          ...(cfg.home?.levels ?? []).map((l) =>
            h(
              'label',
              { class: card },
              radio('calc-level', l.key, state.level === l.key, () =>
                update(setLevel(state, l.key)),
              ),
              h('span', { class: 'text-lg font-medium', text: l.label }),
              l.hint && h('span', { class: 'text-muted', text: l.hint }),
            ),
          ),
        ),
      ]
    } else {
      const t = typeByKey(cfg, state.choice)
      const types =
        kind === 'several_rooms'
          ? cfg.roomTypes.filter((r) => (state.rooms[r.key]?.count ?? 0) > 0 && hasPartChoice(r))
          : t
            ? [t]
            : []
      const intro =
        kind === 'several_rooms' || !t
          ? 'A typical job includes all of these. Tap any you don’t need.'
          : `A typical ${noun(t)} job includes all of these. Tap any you don’t need.`
      body = [h('p', { text: intro }), ...types.map((r) => partChips(r, kind === 'several_rooms'))]
    }
    return h(
      'div',
      { class: 'flex flex-col gap-6' },
      stepHeader(3, title, steps()),
      problemBox(),
      ...body,
      ...submitBlock(2),
    )
  }

  /** One qualifying question: tap an answer to move on; the last one asks the backend. */
  function questionView(cfg: CalculatorConfig, r: Calculation) {
    const total = cfg.questions.length
    const i = Math.min(qIndex ?? 0, total - 1)
    const q = cfg.questions[i]!
    return h(
      'div',
      { class: 'flex max-w-[40rem] flex-col gap-6' },
      h(
        'div',
        { class: 'flex flex-col gap-1' },
        h('p', {
          class: 'text-sm text-muted',
          attrs: { 'data-progress': '' },
          text: `${i + 1} of ${total}`,
        }),
        h('h2', {
          class: 'text-section font-medium',
          text: q.label,
          attrs: { 'data-step-heading': '', tabindex: '-1', id: 'calc-question' },
        }),
      ),
      h(
        'ul',
        { class: 'flex flex-col gap-3', attrs: { 'aria-labelledby': 'calc-question' } },
        ...q.answers.map((a) =>
          h(
            'li',
            {},
            h('button', {
              class: `${card} w-full text-left text-lg font-medium`,
              attrs: {
                type: 'button',
                'aria-pressed': String(qAnswers[q.key] === a.key),
                'data-answer': a.key,
                ...(qualifying ? { disabled: '' } : {}),
              },
              text: a.label,
              on: { click: () => void answer(cfg, r, q.key, a.key) },
            }),
          ),
        ),
      ),
      qualifying && h('p', { class: 'text-muted', attrs: { role: 'status' }, text: 'One moment…' }),
      h('button', {
        class: `${quietLink} self-start`,
        attrs: { type: 'button', 'data-question-back': '' },
        text: 'Back',
        on: {
          click: () => {
            if (qualifying) return
            qIndex = i === 0 ? null : i - 1
            focusNext = 'heading'
            render()
          },
        },
      }),
    )
  }

  async function answer(cfg: CalculatorConfig, r: Calculation, key: string, value: string) {
    if (qualifying) return
    qAnswers = { ...qAnswers, [key]: value }
    const i = qIndex ?? 0
    if (i < cfg.questions.length - 1) {
      qIndex = i + 1
      focusNext = 'heading'
      render()
      return
    }
    // The last answer: the backend decides. If it cannot, the visitor goes to the yes page:
    // never strand someone who has answered everything.
    const ctx = { calc: cleanCalc(r.id), projectType: projectTypeFor(state, cfg) }
    let url = funnelUrl('yes', ctx)
    if (ctx.calc) {
      qualifying = true
      render()
      try {
        const out = await client.qualify({ id: ctx.calc, answers: qAnswers })
        url = funnelUrl(out.outcome, ctx, out.reason)
      } catch {
        url = funnelUrl('yes', ctx)
      }
    }
    location.assign(withCampaign(url, campaign, location.href) ?? url)
  }

  function resultView(cfg: CalculatorConfig, r: Calculation) {
    const several = kindOf(state) === 'several_rooms'
    // Parts are worth listing only where a room has more than one; several rooms list each room.
    const withParts = r.rooms.filter((room) => room.parts.length > 1)
    const showBreakdown = several ? r.rooms.length > 1 : withParts.length > 0
    const fromRooms = r.rooms.flatMap((room) => room.leftOut)
    // The general line, unless the backend already says planning and design are left out.
    const leftOut = [
      ...new Set([
        ...fromRooms,
        ...(fromRooms.some((l) => /planning/i.test(l)) ? [] : [NEVER_COVERED]),
      ]),
    ]
    const heading = h('h2', {
      class: 'text-section font-medium',
      text: resultHeading(state, cfg),
      attrs: { 'data-step-heading': '', tabindex: '-1' },
    })
    /**
     * "Change my answers": on its own line (`own`), or joined to the summary line (`joined`, an
     * inline link with no display utility of its own, so `hidden lg:inline` decides alone).
     */
    const changeAnswers = (form: 'own' | 'joined', extra = '') =>
      h('button', {
        class:
          form === 'own'
            ? `${quietLink} self-start ${extra}`
            : `font-medium text-ink underline ${extra}`,
        attrs: { type: 'button', 'data-change-answers': '' },
        text: 'Change my answers',
        on: { click: () => go(config && !hasStep3(state, config) ? 2 : 3) },
      })
    const actions = (both: boolean, extra = '') =>
      h(
        'div',
        { class: `flex flex-col gap-3 ${extra}` },
        h('p', {
          attrs: { 'data-guide': '' },
          text: both
            ? `Guide prices, checked ${r.checkedLabel}. Neither is our price for your job: most jobs need a site visit before we can price them.`
            : `A guide price, checked ${r.checkedLabel}. It is not our price for your job: most jobs need a site visit before we can price them.`,
        }),
        ...(cfg.questions.length > 0
          ? [
              h('button', {
                class: 'btn w-full sm:w-auto sm:self-start',
                attrs: { type: 'button', 'data-next-questions': '' },
                text: `Next: ${countWord(cfg.questions.length)} quick questions`,
                on: {
                  click: () => {
                    qIndex = 0
                    qAnswers = {}
                    focusNext = 'heading'
                    render()
                  },
                },
              }),
            ]
          : bookingActions(both)),
      )

    /** Before the questions existed, and whenever the backend sends none: book from the result. */
    function bookingActions(both: boolean): Child[] {
      return [
        h('a', {
          class: 'btn w-full sm:w-auto sm:self-start',
          attrs: { href: book('call', r.id), 'data-book': 'call' },
          text: 'Talk it through: book a free call',
        }),
        r.id &&
          h('p', {
            class: 'text-sm text-muted',
            text: both
              ? 'We’ll see the ranges you saw here, so you won’t need to explain them again.'
              : 'We’ll see the range you saw here, so you won’t need to explain it again.',
          }),
        h('a', {
          class: `${quietLink} self-start`,
          attrs: { href: book('visit', r.id), 'data-book': 'visit' },
          text: 'Or book a site visit',
        }),
      ]
    }

    // UX review 12: with the industry figure, two ranges on one shared scale, the four ways we
    // keep the price down beside them on desktop and between them and the button on a phone.
    const top = r.industry
      ? h(
          'div',
          { class: 'grid gap-8 lg:grid-cols-[3fr_2fr] lg:gap-16' },
          h(
            'div',
            { class: 'flex flex-col gap-3 lg:col-start-1' },
            comparisonBlock(r.industry, r.range),
            h('p', { attrs: { 'data-same-job': '' }, text: SAME_JOB }),
            h(
              'p',
              { class: 'text-muted', attrs: { 'data-summary': '' } },
              summary(state, cfg),
              h('span', {
                class: 'hidden lg:inline',
                attrs: { 'aria-hidden': 'true' },
                text: ' · ',
              }),
              changeAnswers('joined', 'hidden lg:inline'),
            ),
            changeAnswers('own', 'lg:hidden'),
          ),
          whySection(
            whyHeading([{ industry: r.industry, q3: r.range }]),
            'lg:col-start-2 lg:row-span-2 lg:row-start-1',
          ),
          actions(true, 'lg:col-start-1 lg:row-start-2'),
        )
      : h(
          'div',
          { class: 'flex flex-col gap-4' },
          h(
            'div',
            {
              class: 'flex flex-col gap-1 rounded-control border-2 border-ink p-5',
              attrs: { 'data-range': '' },
            },
            h('p', {
              class: 'text-section font-medium',
              text: formatRange(r.range.low, r.range.high),
            }),
            h('p', { class: 'font-medium', text: 'VAT included' }),
            h('p', { class: 'text-muted', text: summary(state, cfg) }),
          ),
          changeAnswers('own'),
          actions(false),
        )

    return h(
      'div',
      { class: 'flex flex-col gap-8' },
      heading,
      top,
      showBreakdown &&
        h(
          'section',
          {
            class: 'flex max-w-[40rem] flex-col gap-3',
            attrs: { 'aria-labelledby': 'calc-parts' },
          },
          h('h3', {
            class: 'text-title font-medium',
            attrs: { id: 'calc-parts' },
            text: r.industry
              ? several
                ? 'With Q3, room by room'
                : 'With Q3, part by part'
              : several
                ? 'What each room typically costs'
                : 'What each part typically costs',
          }),
          h('p', {
            class: 'text-sm text-muted',
            text: several
              ? 'Each room and part is rounded on its own, so they will not add up exactly to the range.'
              : 'Each part is rounded on its own, so the parts will not add up exactly to the range.',
          }),
          ...(several
            ? r.rooms.map((room) =>
                h(
                  'div',
                  { class: 'flex flex-col gap-1 pt-2' },
                  h(
                    'p',
                    { class: 'flex justify-between gap-4 font-medium' },
                    h('span', { text: room.label }),
                    h('span', {
                      class: 'shrink-0',
                      text: formatRange(room.shown.low, room.shown.high),
                    }),
                  ),
                  room.parts.length > 1 && partsList(room.parts),
                ),
              )
            : withParts.map((room) => partsList(room.parts))),
        ),
      h(
        'section',
        { class: 'flex max-w-[40rem] flex-col gap-3', attrs: { 'aria-labelledby': 'calc-moves' } },
        h('h3', {
          class: 'text-title font-medium',
          attrs: { id: 'calc-moves' },
          text: 'What moves it',
        }),
        h('ul', { class: 'list-disc pl-5' }, ...movesIt().map((t) => h('li', { text: t }))),
      ),
      h(
        'section',
        {
          class: 'flex max-w-[40rem] flex-col gap-3',
          attrs: { 'aria-labelledby': 'calc-left-out' },
        },
        h('h3', {
          class: 'text-title font-medium',
          attrs: { id: 'calc-left-out' },
          text: 'What it leaves out',
        }),
        h('ul', { class: 'list-disc pl-5' }, ...leftOut.map((t) => h('li', { text: t }))),
      ),
      h('button', {
        class: `${quietLink} self-start`,
        attrs: { type: 'button' },
        text: 'Price another job',
        on: {
          click: () => {
            result = null
            update(emptyState(), { focus: true })
          },
        },
      }),
    )
  }

  void load()
}
