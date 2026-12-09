import { bookingLink } from '../booking'
import { campaignFrom, withCampaign } from '../campaign'
import { CalculatorError, type CalculatorClient, type CalculatorErrorKind } from './api'
import type { Calculation, CalculatorConfig, RoomType } from './contract'
import {
  ANOTHER,
  MAX_ROOMS_PER_TYPE,
  SEVERAL,
  choose,
  chooseRoomType,
  firstStepCards,
  formatRange,
  fromQuery,
  kindOf,
  otherTypes,
  projectTypeFor,
  resultHeading,
  setLevel,
  setRoomCount,
  setRoomSize,
  setSize,
  severalTypes,
  stepProblem,
  summary,
  toM2,
  toRequest,
  togglePart,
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
  limited: 'Too many tries in a short time. Wait a minute and try again.',
  server: 'Something went wrong on our side. Your answers are kept: try again.',
  shape: 'Something went wrong on our side. Your answers are kept: try again.',
}

const WHAT_MOVES_IT = [
  'The fittings and tiles you choose',
  'What we find behind walls and under floors',
  'Moving the toilet, shower or walls',
  'Access, parking and how many floors up',
]

const card =
  'flex min-h-16 cursor-pointer flex-col justify-center rounded-control border border-edge px-5 py-3 hover:border-ink has-[input:checked]:border-2 has-[input:checked]:border-ink has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-3 has-[input:focus-visible]:outline-action'
const chip =
  'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-edge px-4 text-ink has-[input:checked]:border-ink has-[input:checked]:bg-ink has-[input:checked]:text-white has-[input:focus-visible]:outline-3 has-[input:focus-visible]:outline-offset-3 has-[input:focus-visible]:outline-action'
const secondaryBtn =
  'inline-flex min-h-12 items-center justify-center rounded-control border border-action bg-white px-6 font-medium text-action hover:underline'
const quietLink = 'inline-flex min-h-12 items-center font-medium text-ink underline'

function loadingView() {
  return h('p', {
    class: 'text-muted',
    attrs: { role: 'status' },
    text: 'Loading the price calculator…',
  })
}

function stepHeader(step: 1 | 2 | 3, title: string) {
  return h(
    'div',
    { class: 'flex flex-col gap-1' },
    h('p', { class: 'text-sm text-muted', text: `Step ${step} of 3` }),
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

export interface RunOptions {
  root: HTMLElement
  client: CalculatorClient
  location: Location
}

export function runCalculator({ root, client, location }: RunOptions): void {
  const params = new URLSearchParams(location.search)
  const campaign = campaignFrom(location.search)
  let config: CalculatorConfig | null = null
  let state: State
  let result: Calculation | null = null
  let busy = false
  let problem: string | null = null
  let callError: CalculatorErrorKind | null = null
  let customOpen = false
  let focusNext: 'heading' | 'error' | null = null

  /** A booking link, with the visitor's campaign tags carried as on every other page. */
  const book = (appointment: 'call' | 'visit', calc: string | null) => {
    const href = bookingLink(appointment, PAGE, undefined, {
      projectType: config ? projectTypeFor(state, config) : null,
      calc,
    })
    return withCampaign(href, campaign, location.href) ?? href
  }

  function render() {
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
    if (step !== 'result' && typeof step === 'number' && step > (state.step as number)) {
      const issue = stepProblem(state, config!, state.step)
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

  async function calculate() {
    if (!config || busy) return
    const issue = stepProblem(state, config, 3)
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
    } catch (error) {
      busy = false
      callError = error instanceof CalculatorError ? error.kind : 'server'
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
      h(
        'div',
        {
          class: 'rounded-control border-2 border-ink p-4',
          attrs: { role: 'alert', tabindex: '-1' },
        },
        h('p', { class: 'font-medium', text: 'The price calculator did not load.' }),
        h('p', { text: ERROR_TEXT[kind] }),
      ),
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

  function view(cfg: CalculatorConfig): HTMLElement {
    if (state.step === 'result' && result) return resultView(cfg, result)
    if (state.step === 2) return step2(cfg)
    if (state.step === 3) return step3(cfg)
    return step1(cfg)
  }

  function step1(cfg: CalculatorConfig) {
    const cards = firstStepCards(cfg).map(({ choice, type }) => {
      const title =
        choice === SEVERAL ? 'Several rooms' : choice === ANOTHER ? 'Another room' : type!.label
      const hint =
        choice === SEVERAL
          ? 'Pick the rooms next'
          : choice === ANOTHER
            ? otherTypes(cfg)
                .map((t) => t.label)
                .join(', ')
            : type?.hint
      return h(
        'label',
        { class: card },
        radio('calc-job', choice, state.choice === choice, () =>
          update(choose(state, cfg, choice)),
        ),
        h('span', { class: 'text-lg font-medium', text: title }),
        hint && h('span', { class: 'text-muted', text: hint }),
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
          class: 'm-0 flex flex-col gap-3 border-0 p-0',
          attrs: { 'aria-labelledby': 'calc-step-heading' },
        },
        ...cards,
      ),
      nav(null, continueBtn(2)),
    )
  }

  function sizeCards(t: RoomType, name: string) {
    const current = state.size
    return t.sizes.map((s) =>
      h(
        'label',
        { class: card },
        radio(name, s.key, !!current && 'preset' in current && current.preset === s.key, () => {
          customOpen = false
          update(setSize(state, { preset: s.key }))
        }),
        h('span', { class: 'text-lg font-medium', text: s.label }),
        h('span', {
          class: 'text-muted',
          text: [s.hint, `about ${s.m2} m²`].filter(Boolean).join(' · '),
        }),
      ),
    )
  }

  function customSize(home: boolean) {
    const current = state.size && 'm2' in state.size ? state.size.m2 : null
    const open = customOpen || current !== null
    const toggle = h('button', {
      class: `${quietLink} self-start`,
      attrs: { type: 'button', 'aria-expanded': String(open), 'aria-controls': 'calc-own-size' },
      text: home ? 'I know the floor area' : 'I know the size',
      on: {
        click: () => {
          customOpen = !open
          render()
          if (customOpen) root.querySelector<HTMLInputElement>('#calc-own-size input')?.focus()
        },
      },
    })
    if (!open) return toggle
    const field = (id: string, label: string, value: string) =>
      h(
        'div',
        { class: 'flex min-w-0 flex-1 flex-col gap-2' },
        h('label', { class: 'font-medium', attrs: { for: id }, text: label }),
        h('input', {
          class: 'min-h-12 w-full rounded-control border border-edge px-3 text-base',
          attrs: { id, inputmode: 'decimal', autocomplete: 'off', value },
          on: { input: onCustom },
        }),
      )
    function onCustom() {
      const vals = [...root.querySelectorAll<HTMLInputElement>('#calc-own-size input')].map(
        (i) => i.value,
      )
      const m2 = toM2(...vals)
      state = setSize(state, m2 === null ? null : { m2 })
      // Keep typing smooth: update the preset radios without redrawing the inputs.
      for (const r of root.querySelectorAll<HTMLInputElement>('input[name="calc-size"]'))
        r.checked = false
      const out = root.querySelector('#calc-own-size output')
      if (out) out.textContent = m2 === null ? '' : `About ${m2} m²`
    }
    return h(
      'div',
      { class: 'flex flex-col gap-3' },
      toggle,
      h(
        'div',
        { class: 'flex flex-col gap-3', attrs: { id: 'calc-own-size' } },
        home
          ? field('calc-area', 'Floor area (m²)', current !== null ? String(current) : '')
          : h(
              'div',
              { class: 'flex items-end gap-3' },
              field('calc-length', 'Length (m)', ''),
              h('span', { class: 'pb-3', attrs: { 'aria-hidden': 'true' }, text: '×' }),
              field('calc-width', 'Width (m)', ''),
            ),
        h('output', {
          class: 'text-muted',
          attrs: { 'aria-live': 'polite' },
          text: current !== null ? `About ${current} m²` : '',
        }),
        !home &&
          h('p', {
            class: 'text-sm text-muted',
            text: 'No tape? One long stride is about a metre.',
          }),
      ),
    )
  }

  function step2(cfg: CalculatorConfig) {
    const kind = kindOf(state, cfg)
    if (kind === 'rooms') return step2Rooms(cfg)
    const t = typeByKey(cfg, state.roomType)
    const others = state.choice === ANOTHER ? otherTypes(cfg) : []
    const title = !t
      ? 'Which room?'
      : kind === 'home'
        ? 'How big is the home?'
        : `How big is the ${t.label.toLowerCase()}?`
    return h(
      'div',
      { class: 'flex flex-col gap-6' },
      stepHeader(2, title),
      problemBox(),
      others.length > 0 &&
        h(
          'fieldset',
          { class: 'm-0 flex flex-col gap-3 border-0 p-0' },
          h('legend', { class: 'mb-3 font-medium', text: 'Which room?' }),
          ...others.map((o) =>
            h(
              'label',
              { class: card },
              radio('calc-room', o.key, state.roomType === o.key, () =>
                update(chooseRoomType(state, cfg, o.key)),
              ),
              h('span', { class: 'text-lg font-medium', text: o.label }),
            ),
          ),
        ),
      t &&
        h(
          'fieldset',
          { class: 'm-0 flex flex-col gap-3 border-0 p-0' },
          h('legend', { class: others.length ? 'mb-3 font-medium' : 'sr-only', text: 'Size' }),
          ...sizeCards(t, 'calc-size'),
        ),
      t && customSize(kind === 'home'),
      nav(1, continueBtn(3)),
    )
  }

  function step2Rooms(cfg: CalculatorConfig) {
    const rows = severalTypes(cfg).map((t) => {
      const entry = state.rooms[t.key] ?? { count: 0, size: null }
      const label = t.label.toLowerCase()
      const counter = h(
        'div',
        { class: 'flex items-center gap-2' },
        h('button', {
          class: `${secondaryBtn} w-12 px-0`,
          attrs: {
            type: 'button',
            'aria-label': `One less ${label}`,
            ...(entry.count === 0 ? { disabled: '' } : {}),
          },
          text: '−',
          on: { click: () => update(setRoomCount(state, t.key, entry.count - 1)) },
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
            'aria-label': `One more ${label}`,
            ...(entry.count >= MAX_ROOMS_PER_TYPE ? { disabled: '' } : {}),
          },
          text: '+',
          on: { click: () => update(setRoomCount(state, t.key, entry.count + 1)) },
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
            text: `Size of each ${label}`,
          }),
          h(
            'select',
            {
              class: 'min-h-12 rounded-control border border-edge bg-white px-3 text-base',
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
      stepHeader(2, 'Which rooms?'),
      problemBox(),
      h('ul', { class: 'flex flex-col' }, ...rows),
      nav(1, continueBtn(3)),
    )
  }

  function partChips(t: RoomType) {
    const on = new Set(state.parts[t.key] ?? [])
    return h(
      'fieldset',
      { class: 'm-0 flex flex-col gap-3 border-0 p-0' },
      h('legend', { class: 'mb-3 font-medium', text: t.label }),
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
    const kind = kindOf(state, cfg)
    const t = typeByKey(cfg, state.roomType)
    let body: Child[]
    let title = 'What does the job include?'
    if (kind === 'home' && t) {
      title = 'How much work does the home need?'
      body = [
        h(
          'fieldset',
          {
            class: 'm-0 flex flex-col gap-3 border-0 p-0',
            attrs: { 'aria-labelledby': 'calc-step-heading' },
          },
          ...t.levels.map((l) =>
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
      const types =
        kind === 'rooms'
          ? severalTypes(cfg).filter((r) => (state.rooms[r.key]?.count ?? 0) > 0)
          : t
            ? [t]
            : []
      const intro =
        kind === 'rooms'
          ? 'A typical job includes all of these. Tap any you don’t need.'
          : `A typical ${t?.label.toLowerCase() ?? ''} job includes all of these. Tap any you don’t need.`
      body = [h('p', { text: intro }), ...types.map(partChips)]
    }
    const submit = h('button', {
      class: 'btn w-full sm:w-auto',
      attrs: { type: 'button', ...(busy ? { 'aria-disabled': 'true' } : {}) },
      text: busy ? 'Working it out…' : 'See the typical price',
      on: { click: () => void calculate() },
    })
    return h(
      'div',
      { class: 'flex flex-col gap-6' },
      stepHeader(3, title),
      problemBox(),
      ...body,
      callError &&
        h(
          'div',
          {
            class: 'rounded-control border-2 border-ink p-4',
            attrs: { role: 'alert', tabindex: '-1' },
          },
          h('p', { class: 'font-medium', text: 'We could not work out the price.' }),
          h('p', { text: ERROR_TEXT[callError] }),
        ),
      h(
        'div',
        { class: 'flex flex-col gap-3' },
        nav(2, submit),
        h('p', { class: 'sr-only', attrs: { role: 'status' }, text: busy ? 'Working it out' : '' }),
        h(
          'p',
          { class: 'text-sm text-muted' },
          'We save your answers and the range we show, without your name. If you book a call, we’ll see them. ',
          h('a', { class: 'underline', attrs: { href: PRIVACY_HREF }, text: 'How we use them' }),
        ),
      ),
    )
  }

  function resultView(cfg: CalculatorConfig, r: Calculation) {
    const leftOut = r.leftOut
    return h(
      'div',
      { class: 'flex flex-col gap-8' },
      h(
        'div',
        { class: 'flex flex-col gap-4' },
        h('h2', {
          class: 'text-section font-medium',
          text: resultHeading(state, cfg),
          attrs: { 'data-step-heading': '', tabindex: '-1' },
        }),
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
        r.industry &&
          h('p', {
            class: 'text-sm text-muted',
            attrs: { 'data-industry': '' },
            text: `Industry average for the same job: ${formatRange(r.industry.low, r.industry.high)}.`,
          }),
        h('p', {
          attrs: { 'data-guide': '' },
          text: `A guide price, checked ${r.checkedMonth}. It is not our price for your job: most jobs need a site visit before we can price them.`,
        }),
        h('button', {
          class: `${quietLink} self-start`,
          attrs: { type: 'button' },
          text: 'Change my answers',
          on: { click: () => go(3) },
        }),
      ),
      h(
        'div',
        { class: 'flex flex-col gap-3' },
        h('a', {
          class: 'btn w-full sm:w-auto sm:self-start',
          attrs: { href: book('call', r.id ?? null), 'data-book': 'call' },
          text: 'Talk it through: book a free call',
        }),
        r.id &&
          h('p', {
            class: 'text-sm text-muted',
            text: 'We’ll see the range you saw here, so you won’t need to explain it again.',
          }),
        h('a', {
          class: `${quietLink} self-start`,
          attrs: { href: book('visit', r.id ?? null), 'data-book': 'visit' },
          text: 'Or book a site visit',
        }),
      ),
      r.lines.length > 0 &&
        h(
          'section',
          { class: 'flex flex-col gap-3', attrs: { 'aria-labelledby': 'calc-lines' } },
          h('h3', {
            class: 'text-title font-medium',
            attrs: { id: 'calc-lines' },
            text: 'What makes up the range',
          }),
          h(
            'dl',
            { class: 'flex flex-col' },
            ...r.lines.map((l) =>
              h(
                'div',
                { class: 'flex justify-between gap-4 border-t border-rule py-3' },
                h('dt', { text: l.label }),
                h('dd', { class: 'shrink-0 text-right', text: formatRange(l.low, l.high) }),
              ),
            ),
          ),
        ),
      h(
        'section',
        { class: 'flex flex-col gap-3', attrs: { 'aria-labelledby': 'calc-moves' } },
        h('h3', {
          class: 'text-title font-medium',
          attrs: { id: 'calc-moves' },
          text: 'What moves it',
        }),
        h('ul', { class: 'list-disc pl-5' }, ...WHAT_MOVES_IT.map((t) => h('li', { text: t }))),
      ),
      leftOut.length > 0 &&
        h(
          'section',
          { class: 'flex flex-col gap-3', attrs: { 'aria-labelledby': 'calc-left-out' } },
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
            update({ ...fromQuery(cfg, null) }, { focus: true })
          },
        },
      }),
    )
  }

  state = { step: 1, choice: null, roomType: null, size: null, rooms: {}, parts: {}, level: null }
  void load()
}
