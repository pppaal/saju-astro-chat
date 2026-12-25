import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TableApi } from '@/lib/tarot/table/api'
import { fakeApi, QUESTION } from '../../../fixtures/tarotTable'

const session = vi.hoisted(() => ({ status: 'authenticated' }))
const inApp = vi.hoisted(() => ({ on: false }))
vi.mock('next-auth/react', () => ({
  useSession: () => ({
    data: session.status === 'authenticated' ? { user: { id: 'user-1' } } : null,
    status: session.status,
  }),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/lib/auth/detectInAppBrowser', () => ({ isInAppBrowser: () => inApp.on }))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({
  default: (props: { callbackUrl: string }) => <p>google panel to {props.callbackUrl}</p>,
}))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))
// 여기서는 첫 카드가 열리기 전까지만 본다.
vi.mock('@/components/tarot/table/AnswerScreen', () => ({ AnswerScreen: () => null }))
vi.mock('@/components/tarot/table/KeepScreen', () => ({ KeepScreen: () => null }))

import { MixScreen } from '@/components/tarot/table/MixScreen'
import { Pile } from '@/components/tarot/table/pile'
import TarotTable from '@/components/tarot/table/TarotTable'
import { initialTable, tableReducer } from '@/lib/tarot/table/machine'

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const tap = (name: string | RegExp) => fireEvent.click(button(name))
const box = () => screen.getByLabelText('Your question') as HTMLTextAreaElement
const type = (text: string) => fireEvent.change(box(), { target: { value: text } })
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const step = () => document.querySelector('[data-step]')?.getAttribute('data-step')
const swapButtons = () => screen.queryAllByRole('button', { name: /face down\. Swap it/ })

/** calm = 움직임을 줄여 달라고 한 기기. */
function motion(calm: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: calm && query.includes('prefers-reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

function toMix(api: TableApi = fakeApi(), question = QUESTION, answer = 'I’d go') {
  const view = render(<TarotTable api={api} />)
  type(question)
  tap('Start my reading')
  tap(answer)
  return view
}

beforeEach(() => {
  // 메뉴는 열릴 때 이름을 물어본다.
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response('{}'))
  )
  session.status = 'authenticated'
  inApp.on = false
  window.sessionStorage.clear()
  motion(false)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('the start screen', () => {
  it('asks first, and shows the price only once there is a question', () => {
    render(<TarotTable api={fakeApi()} />)
    expect(title()).toBe('What’s on your mind?')
    expect(
      within(screen.getByRole('group', { name: 'Examples' })).getAllByRole('button')
    ).toHaveLength(4)
    expect(screen.queryByRole('button', { name: 'Start my reading' })).toBeNull()
    type(QUESTION)
    expect(screen.queryByRole('group', { name: 'Examples' })).toBeNull()
    expect(
      screen.getByText('Three cards, 1 credit. You only use it when you turn the first one.')
    ).toBeTruthy()
  })

  it('keeps the free daily card one tap away, without sign-in', () => {
    session.status = 'unauthenticated'
    render(<TarotTable api={fakeApi()} />)
    const daily = screen.getByRole('link', { name: /Today’s card is free/ })
    expect(daily.getAttribute('href')).toBe('/tarot/daily')
    expect(daily.textContent).toContain('No sign-in.')
  })

  it('writes an example into the box, and starts with all of it even while it is still typing', () => {
    vi.useFakeTimers()
    render(<TarotTable api={fakeApi()} />)
    tap('Stay or look?')
    act(() => void vi.advanceTimersByTime(80))
    expect(box().value.length).toBeGreaterThan(2)
    expect(QUESTION.startsWith(box().value)).toBe(true)
    expect(box().value).not.toBe(QUESTION)
    tap('Start my reading')
    expect(screen.getByText(QUESTION)).toBeTruthy()
  })

  it('writes it at once for someone who asked for less motion', () => {
    motion(true)
    render(<TarotTable api={fakeApi()} />)
    tap('Money’s tight')
    expect(box().value).toBe('Why does money feel so tight lately?')
  })

  it('keeps what was typed before the page had fully loaded', () => {
    const table = <TarotTable api={fakeApi()} />
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = renderToString(table)
    box().value = 'Should I move to Denver?'
    render(table, { container, hydrate: true })
    expect(box().value).toBe('Should I move to Denver?')
    tap('Start my reading')
    expect(screen.getByText('Should I move to Denver?')).toBeTruthy()
  })

  it('starts on Enter, not on Shift+Enter or in the middle of a Hangul syllable', () => {
    render(<TarotTable api={fakeApi()} />)
    type(QUESTION)
    fireEvent.keyDown(box(), { key: 'Enter', shiftKey: true })
    fireEvent.keyDown(box(), { key: 'Enter', isComposing: true })
    expect(step()).toBe('ask')
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(step()).toBe('askBack')
  })
})

describe('the question back', () => {
  it('repeats the question, moves the focus, and goes on with one tap', () => {
    render(<TarotTable api={fakeApi()} />)
    type(QUESTION)
    tap('Start my reading')
    expect(title()).toBe('If nobody else had a say, which way would you lean?')
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }))
    tap('I’d go')
    expect(step()).toBe('mix')
    expect(title()).toMatch(/^You’d go\./)
  })

  it('takes the person’s own words, or no answer at all', () => {
    render(<TarotTable api={fakeApi()} />)
    type(QUESTION)
    tap('Start my reading')
    expect((button('That’s it') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Or say it your way'), {
      target: { value: 'I want both' },
    })
    tap('That’s it')
    expect(step()).toBe('mix')
    tap('Back')
    tap('Skip, let the cards go first')
    expect(step()).toBe('mix')
  })

  it('marks a Korean question as Korean on the English screens, so its words stay whole', () => {
    render(<TarotTable api={fakeApi()} />)
    const question = '회사를 그만둬야 할까요? 5년 다녔는데 요즘 출근하기가 싫어요.'
    type(question)
    tap('Start my reading')
    expect(screen.getByText(question).lang).toBe('ko')
    expect(title()).toMatch(/^[\x20-\x7e’]+$/)

    tap('Back')
    type('그 사람이 연락할까요? 회사를 그만둬야 할까요?')
    tap('Start my reading')
    expect(title()).toBe('There are two questions in there. Which one first?')
    expect(screen.getByText('회사를 그만둬야 할까요?').lang).toBe('ko')
  })

  it('lets the person say which of two questions comes first', () => {
    render(<TarotTable api={fakeApi()} />)
    type('Will he text me? Should I quit my job?')
    tap('Start my reading')
    expect(title()).toBe('There are two questions in there. Which one first?')
    tap('Should I quit my job?')
    expect(step()).toBe('askBack')
    expect(screen.getByText('Should I quit my job?')).toBeTruthy()
  })
})

describe('placing the cards', () => {
  it('asks the server for cards only after "Keep these"', async () => {
    const api = fakeApi()
    const deal = vi.spyOn(api, 'deal')
    toMix(api)
    expect(document.querySelector('[data-next]')?.getAttribute('data-next')).toBe('0')
    tap('Choose for me')
    expect(swapButtons()).toHaveLength(3)
    expect(title()).toBe('They’re all in place.')
    expect(screen.queryByRole('button', { name: '3 cards' })).toBeNull()
    expect(deal).not.toHaveBeenCalled()
    tap('Keep these')
    await screen.findByRole('button', { name: /uses 1 credit/ })
    expect(deal).toHaveBeenCalledTimes(1)
  })

  it('"Choose for me" fills every place even when the phone is too busy to redraw in between', () => {
    vi.useFakeTimers()
    const asked = tableReducer(initialTable, { type: 'ASK', question: QUESTION, uiLang: 'en' })
    const skip = { kind: 'skip', askId: asked.askBack?.id ?? '' } as const
    const mixing = tableReducer(asked, { type: 'TELL', answer: skip })
    const state = tableReducer(mixing, { type: 'COUNT', count: 5 })
    const pile = new Pile()
    pile.alive = true
    const send = vi.fn()
    const nothing = () => {}
    const others = { cameFrom: nothing, pointAt: nothing, showRow: nothing }
    const paid = { opening: null, turnNext: nothing, tryAgain: nothing }
    const screenProps = { state, send, pile, lang: 'en', signedIn: true, size: null } as const
    render(<MixScreen {...screenProps} {...others} {...paid} calm={false} />)
    tap('Choose for me')
    act(() => void vi.advanceTimersByTime(2000))
    const places = send.mock.calls.map(([event]) => event.place)
    expect(places).toHaveLength(5)
    expect(new Set(places).size).toBe(5)
  })

  it('offers to swap or keep only once the last card has landed', () => {
    vi.useFakeTimers()
    const picks = [3, 40, 77]
    const asked = tableReducer(initialTable, { type: 'ASK', question: QUESTION, uiLang: 'en' })
    const skip = { kind: 'skip', askId: asked.askBack?.id ?? '' } as const
    let state = tableReducer(asked, { type: 'TELL', answer: skip })
    const pile = new Pile()
    pile.alive = true
    const nothing = () => {}
    const others = { cameFrom: nothing, pointAt: nothing, showRow: nothing }
    const paid = { opening: null, turnNext: nothing, tryAgain: nothing }
    const send = (event: Parameters<typeof tableReducer>[1]) => {
      state = tableReducer(state, event)
      show()
    }
    const mix = () => (
      <MixScreen
        {...{ state, send, pile, size: null, ...others, ...paid }}
        lang="en"
        signedIn
        calm={false}
      />
    )
    const { rerender } = render(mix())
    const show = () => rerender(mix())
    vi.spyOn(pile, 'some').mockReturnValue(picks)
    tap('Choose for me')
    for (let k = 1; k < picks.length; k++) act(() => void vi.advanceTimersByTime(150))
    expect(state.picks).toEqual(picks)
    expect(title()).toBe('Last one, for what tips it.')
    expect(screen.queryByRole('button', { name: 'Keep these' })).toBeNull()
    act(() => void vi.advanceTimersByTime(500))
    expect(title()).toBe('They’re all in place.')
    expect(button('Keep these')).toBeTruthy()
  })

  it('can be done with the keyboard, one card at a time', () => {
    toMix()
    const slider = () => screen.getByRole('slider', { name: 'Face-down cards' })
    expect(slider().getAttribute('aria-valuetext')).toBe('Card 1 of 78')
    fireEvent.change(slider(), { target: { value: '40' } })
    expect(slider().getAttribute('aria-valuetext')).toBe('Card 41 of 78')
    fireEvent.keyDown(slider(), { key: 'Enter' })
    expect(swapButtons().map((b) => b.getAttribute('aria-label'))).toEqual([
      'If you stay: a card, face down. Swap it.',
    ])
    expect(slider().getAttribute('aria-valuetext')).toBe('Card 41 of 77')
    expect(title()).toBe('Now one for looking around.')
    tap('Take this one')
    tap('Take this one')
    expect(title()).toBe('They’re all in place.')
    expect(screen.queryByRole('slider')).toBeNull()
  })

  it('swaps a placed card for another one, and a second tap changes nothing', () => {
    toMix()
    tap('Choose for me')
    const picks = () => swapButtons().map((b) => b.getAttribute('data-pick'))
    const before = picks()
    fireEvent.click(swapButtons()[1])
    expect(title()).toBe('Which one instead?')
    expect(swapButtons()[1].getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(swapButtons()[1])
    expect(title()).toBe('They’re all in place.')
    expect(picks()).toEqual(before)

    fireEvent.click(swapButtons()[1])
    tap('Take this one')
    const after = picks()
    expect([after[0], after[2]]).toEqual([before[0], before[2]])
    expect(after[1]).not.toBe(before[1])
    expect(title()).toBe('They’re all in place.')
  })

  it('cuts the deck, fans it out, and mixes again', () => {
    toMix()
    tap('Cut the deck')
    expect(title()).toBe('Cut the deck.')
    tap('Cut it about here')
    expect(title()).toBe('First, one for staying.')
    tap('Take this one')
    expect(swapButtons()).toHaveLength(1)
    tap('Mix again')
    expect(button('Cut the deck')).toBeTruthy()
    expect(swapButtons()).toHaveLength(1)
  })

  it('says what more cards add and cost, and starts the places over', () => {
    toMix()
    tap('Take this one')
    tap('3 cards')
    const sheet = screen.getByRole('dialog', { name: 'How many cards?' })
    const rows = within(sheet).getAllByRole('button')
    expect(rows.map((row) => row.querySelector('em')?.textContent)).toEqual([
      '1 credit',
      '1 credit',
      '2 credits',
      '2 credits',
    ])
    expect(rows[1].getAttribute('aria-pressed')).toBe('true')
    expect(rows[2].textContent).toContain('Adds what’s under it and what can help.')
    fireEvent.click(rows[2])
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(swapButtons()).toHaveLength(0)
    tap('Choose for me')
    expect(swapButtons()).toHaveLength(5)
  })

  it('closes the sheet with Escape and changes nothing', () => {
    toMix()
    tap('Take this one')
    tap('3 cards')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(swapButtons()).toHaveLength(1)
  })

  it('never says the person picked what the card will be', () => {
    toMix()
    tap('Choose for me')
    expect(document.body.textContent).not.toMatch(/you (chose|picked|drew)|your card is/i)
  })
})

describe('sign-in under the cards', () => {
  const guest = (api = fakeApi()) => {
    session.status = 'unauthenticated'
    vi.useFakeTimers()
    const view = toMix(api)
    tap('Choose for me')
    act(() => void vi.advanceTimersByTime(5000))
    return view
  }

  it('leaves time to swap a card, and comes only after "Keep these", with what it costs', () => {
    const api = fakeApi()
    const deal = vi.spyOn(api, 'deal')
    guest(api)
    expect(title()).toBe('They’re all in place.')
    fireEvent.click(swapButtons()[1])
    tap('Take this one')
    expect(swapButtons()).toHaveLength(3)
    tap('Keep these')
    expect(step()).toBe('signIn')
    expect(title()).toBe('Sign in and we’ll turn them.')
    expect(screen.getByText('google panel to /tarot')).toBeTruthy()
    expect(document.body.textContent).toContain(
      'They stay right where you put them. New accounts get 5 free credits, good for 90 days. This reading uses\u00a01.'
    )
    expect(document.querySelectorAll('[data-seat]')).toHaveLength(3)
    expect(deal).not.toHaveBeenCalled()
  })

  it('waits for the person after they went back from it', () => {
    guest()
    tap('Keep these')
    tap('Back')
    act(() => void vi.advanceTimersByTime(5000))
    expect(title()).toBe('They’re all in place.')
    tap('Keep these')
    expect(step()).toBe('signIn')
  })

  it('does not show the sign-in box while it is not known whether they are signed in', () => {
    session.status = 'loading'
    vi.useFakeTimers()
    toMix()
    tap('Choose for me')
    tap('Keep these')
    expect(screen.queryByText(/google panel/)).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('One moment.')
  })

  it('is honest inside an app’s own browser: the cards cannot come along', () => {
    inApp.on = true
    guest()
    tap('Keep these')
    const words = document.body.textContent
    expect(words).toContain('Google won’t sign you in inside this app.')
    expect(words).toContain('your question and cards can’t come along')
    expect(words).not.toContain('They stay right where you put them')
  })
})

describe('when the cards cannot be drawn', () => {
  const failing = async (problem: 'credits' | 'busy' | 'error') => {
    const api = fakeApi({ deal: async () => ({ ok: false, problem }) })
    const deal = vi.spyOn(api, 'deal')
    toMix(api)
    tap('Choose for me')
    tap('Keep these')
    const alert = await screen.findByRole('alert')
    return { deal, alert }
  }

  it('says that nothing was used, and tries again for free', async () => {
    const { deal, alert } = await failing('error')
    expect(alert.textContent).toContain('Nothing was used, and your cards haven’t moved.')
    deal.mockImplementation(fakeApi().deal)
    tap('Try again')
    await screen.findByRole('button', { name: /uses 1 credit/ })
    expect(deal).toHaveBeenCalledTimes(2)
  })

  it('moves the focus to the new words each time the pressed button goes away', async () => {
    const { deal } = await failing('error')
    await waitFor(() => expect(document.activeElement?.textContent).toBe('That didn’t go through.'))
    deal.mockImplementation(() => new Promise(() => {}))
    tap('Try again')
    expect(document.activeElement?.textContent).toBe('One moment.')
  })

  it('asks for a minute when it is busy', async () => {
    const { alert } = await failing('busy')
    expect(alert.textContent).toContain('Give me a minute.')
  })

  it('shows the way to more credits and says how long the cards stay', async () => {
    const { alert } = await failing('credits')
    expect(alert.textContent).toContain('This reading uses 1 credit. Nothing was used')
    expect(alert.textContent).toContain('for two hours')
    expect(within(alert).getByRole('link').getAttribute('href')).toBe('/pricing')
    expect(within(alert).getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

describe('people first', () => {
  const ask = (text: string) => {
    render(<TarotTable api={fakeApi()} />)
    type(text)
    tap('Start my reading')
  }
  const lines = () => screen.getAllByRole('link').map((a) => a.getAttribute('href'))

  it('puts numbers to tap where the cards were, and lets them go back', () => {
    ask('I want to kill myself')
    expect(title()).toBe('Let’s leave the cards for now.')
    expect(lines()).toEqual(expect.arrayContaining(['tel:988', 'sms:988', 'tel:911']))
    expect(document.body.textContent).toContain('No card was turned and no credit was used.')
    expect(document.querySelectorAll('[data-seat]')).toHaveLength(0)
    tap('That isn’t what I meant, go back')
    expect(title()).toBe('What’s on your mind?')
    expect(box().value).toBe('')
  })

  it('answers in the language it was typed in', () => {
    ask('죽고 싶어요')
    expect(title()).toBe('카드는 잠시 내려놓을게요.')
    expect(lines()).toEqual(expect.arrayContaining(['tel:109', 'tel:112', 'tel:119']))
  })
})

describe('the bar', () => {
  it('has what belongs to the table above the menu of the site, and a way to start over', async () => {
    toMix()
    tap('Menu')
    const menu = await screen.findByRole('dialog', { name: 'Menu' })
    const links = within(menu)
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'))
    expect(links.slice(0, 3)).toEqual(['/', '/tarot/daily', '/tarot/cards'])
    expect(links).toEqual(expect.arrayContaining(['/tarot', '/calendar', '/faq']))
    fireEvent.click(within(menu).getByRole('button', { name: 'Start over' }))
    expect(step()).toBe('ask')
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
    expect(screen.getByRole('link', { name: 'DestinyPal' }).getAttribute('href')).toBe('/')
    expect(screen.getByText('An AI reader')).toBeTruthy()
  })
})
