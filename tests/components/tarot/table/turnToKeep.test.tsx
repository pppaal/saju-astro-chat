import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TableApi } from '@/lib/tarot/table/api'
import { initialTable, type TableState } from '@/lib/tarot/table/machine'
import { RESUME_KEY, toResume } from '@/lib/tarot/table/resume'
import { seatsFor } from '@/lib/tarot/table/seats'
import type { TableReading } from '@/lib/tarot/table/types'
import { DRAWN, fakeApi, QUESTION, READING, READING_JSON, SAID } from '../../../fixtures/tarotTable'

vi.mock('next-auth/react', () => ({
  useSession: () => ({ data: { user: { id: 'user-1' } }, status: 'authenticated' }),
}))
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))
vi.mock('@/components/auth/GoogleLoginPanel', () => ({ default: () => <p>google panel</p> }))
vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'italic', style: { fontFamily: 'serif' } }),
}))

import TarotTable from '@/components/tarot/table/TarotTable'

const FIRST_TURN = 'Turn it for me uses 1 credit'
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const tap = (name: string | RegExp) => fireEvent.click(button(name))
const page = () => document.body.textContent ?? ''
const step = () => document.querySelector('[data-step]')?.getAttribute('data-step')

/** 카드가 다 놓여 있는 상. 새로고침했을 때처럼 남겨 둔 자리에서 시작한다. */
function at(over: Partial<TableState>, api: TableApi = fakeApi({ recover: async () => READING })) {
  const count = over.count ?? 3
  const state: TableState = {
    ...initialTable,
    step: 'turn',
    question: QUESTION,
    count,
    seats: seatsFor(QUESTION, count),
    picks: Array.from({ length: count }, (_, i) => i),
    drawn: DRAWN.slice(0, count),
    drawKey: 'draw-key',
    dealtAt: Date.now(),
    ...over,
  }
  window.sessionStorage.setItem(RESUME_KEY, toResume(state, 'user-1', Date.now()) ?? '')
  return render(<TarotTable api={api} />)
}

const ANSWERED: Partial<TableState> = {
  step: 'answer',
  turnId: 'turn-1',
  turned: 3,
  at: 2,
  readingId: 'tr_fake',
}

async function atAnswer(over: Partial<TableState> = {}, api?: Partial<TableApi>) {
  const view = at({ ...ANSWERED, ...over }, fakeApi({ recover: async () => READING, ...api }))
  await screen.findByRole('button', { name: 'Keep this page' })
  return view
}

beforeEach(() => {
  window.sessionStorage.clear()
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion'),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('turning the cards', () => {
  it('says what the first turn costs, and that the rest are free, before anything is spent', async () => {
    const api = fakeApi()
    const read = vi.spyOn(api, 'read')
    at({}, api)
    expect(await screen.findByRole('button', { name: FIRST_TURN })).toBeTruthy()
    expect(page()).toContain('Turning this card uses 1 credit. The others are free to turn.')
    expect(read).not.toHaveBeenCalled()
  })

  it('asks 2 credits for five cards', async () => {
    at({ count: 5, drawn: [...DRAWN, ...DRAWN.slice(0, 2)] })
    expect(
      await screen.findByRole('button', { name: 'Turn it for me uses 2 credits' })
    ).toBeTruthy()
  })

  it('keeps the card in view while the reader looks, and says so when it takes a while', async () => {
    at({}, fakeApi({ read: () => new Promise(() => {}) }))
    const turn = await screen.findByRole('button', { name: FIRST_TURN })
    vi.useFakeTimers()
    fireEvent.click(turn)
    expect(page()).toContain('Let me look at this one.')
    expect(screen.getByRole('img', { name: /^Ten of Wands/ })).toBeTruthy()
    act(() => vi.advanceTimersByTime(5100))
    expect(page()).toContain('Still looking.')
    act(() => vi.advanceTimersByTime(15000))
    expect(page()).toContain('Your cards aren’t going anywhere.')
    expect(page()).not.toMatch(/credit/i)
  })
})

describe('the red pencil', () => {
  it('makes words pressable only where this drawing has that spot', async () => {
    const [first, ...others] = READING.cards
    const made: TableReading = {
      ...READING,
      cards: [
        { ...first, looks: [...first.looks, { spot: 'left-shoe', words: 'the next few feet' }] },
        ...others,
      ],
    }
    at({ step: 'read', turnId: 'turn-1', turned: 1 }, fakeApi({ recover: async () => made }))
    await screen.findByText(SAID[0])
    const circle = () => document.querySelector('[role="img"] svg')
    await waitFor(() => expect(circle()).toBeTruthy())
    expect(button('Look at his head.')).toBeTruthy()
    expect(page()).toContain('the next few feet')
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'the next few feet' })).toBeNull()
    )
  })
})

describe('when the reading does not come', () => {
  const failed = async (over: Partial<Awaited<ReturnType<TableApi['read']>>>) => {
    at(
      {},
      fakeApi({
        read: async () =>
          ({ kind: 'failed', refund: 'notCharged', problem: 'error', ...over }) as never,
      })
    )
    fireEvent.click(await screen.findByRole('button', { name: FIRST_TURN }))
    return (await screen.findByRole('alert')).textContent
  }

  it('points to credits, and promises nothing was used', async () => {
    const words = await failed({ problem: 'credits' })
    expect(words).toContain('You’re out of credits.')
    expect(words).toContain('Nothing was used')
    const link = screen.getByRole('link', { name: 'Get credits' })
    expect(link.getAttribute('href')).toBe('/pricing')
    fireEvent.click(link)
    expect(localStorage.getItem('checkout_return_url')).toBe('/tarot')
  })

  it('lets someone sign in again right there', async () => {
    expect(await failed({ problem: 'signIn' })).toContain('You’ve been signed out.')
    expect(await screen.findByText('google panel')).toBeTruthy()
  })

  it('tells a returned credit from one it is still checking', async () => {
    expect(await failed({ refund: 'back' })).toContain('Your credit is back already')
    cleanup()
    const checking = await failed({ refund: 'checking' })
    expect(checking).toContain('We can’t tell yet whether this reading was paid for.')
    expect(checking).not.toMatch(/is back/)
  })
})

describe('the answer', () => {
  it('leads with the answer, and leaves every card within reach', async () => {
    await atAnswer()
    for (const said of [READING_JSON.opening, ...READING_JSON.overall.split('\n\n')]) {
      expect(page()).toContain(said)
    }
    tap('What tips it: The Hermit, reversed. Hear it again.')
    expect(step()).toBe('read')
    expect(page()).toMatch(SAID[2])
    // 되짚어 온 것이므로 묻지 않고, 단추는 답으로 돌아가는 것 하나다.
    tap('Back to the answer')
    expect(step()).toBe('answer')
  })

  it('circles the cards it names again', async () => {
    const named: TableReading = { ...READING, answer: { ...READING.answer, opening: '' } }
    await atAnswer({}, { recover: async () => named })
    const card = (i: number) => document.querySelector<HTMLElement>(`[data-card="${i}"]`)
    await waitFor(() => {
      for (const i of [0, 1, 2]) expect(card(i)?.querySelector('svg')).toBeTruthy()
    })
  })

  it('goes quiet for a heavy question', async () => {
    await atAnswer({ question: 'My mother died last week. How do I get through this?' })
    expect(page()).toContain('Keep this page, if you’d like it later.')
    expect(screen.queryByRole('button', { name: 'Make a picture to share' })).toBeNull()
    // 간직하는 쪽에서도 날을 권하지 않고, 맞았는지 묻지 않는다.
    tap('Keep this page')
    expect((document.querySelector('input:checked') as HTMLInputElement).value).toBe('none')
    fireEvent.click(screen.getByRole('radio', { name: /^In a month/ }))
    expect(page()).not.toContain('What would tell you this was right?')
    tap('Stamp it and keep it')
    expect(button(/^Put .* in my calendar$/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Make a picture to share' })).toBeNull()
  })

  it.each([
    ['in the question', { question: 'My roommate blows up over dishes and I tiptoe around her' }],
    [
      'before the draw',
      {
        told: {
          kind: 'own',
          askId: 'open.today',
          text: 'My wife yells when the house is a mess and I get jumpy when I hear her car',
        },
      },
    ],
  ] as const)('offers no picture to someone on guard at home (%s)', async (_, over) => {
    await atAnswer(over)
    expect(screen.queryByRole('button', { name: 'Make a picture to share' })).toBeNull()
    tap('Keep this page')
    tap('Stamp it and keep it')
    expect(screen.queryByRole('button', { name: 'Make a picture to share' })).toBeNull()
    expect(button('Ask something else')).toBeTruthy()
  })

  it('asks nothing back when the reader put the cards down', async () => {
    const quiet: TableReading = {
      ...READING,
      answer: READING.answer && { ...READING.answer, ask: '' },
    }
    await atAnswer({}, { recover: async () => quiet })
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(page()).not.toMatch(/credit/i)
  })
})

describe('answering the reader', () => {
  const box = () => screen.getByRole('textbox') as HTMLTextAreaElement
  const say = (text: string) => fireEvent.change(box(), { target: { value: text } })

  it('shows the cost, and sends only when the button or Enter says so', async () => {
    const reply = vi.fn<TableApi['reply']>(async () => ({ kind: 'done', answer: 'Then go slow.' }))
    await atAnswer({}, { reply })
    expect(page()).toContain('Sending me an answer uses 1 credit.')
    expect(button('Send 1 credit')).toHaveProperty('disabled', true)
    say('The money, honestly')
    expect(reply).not.toHaveBeenCalled()

    // 한글을 조합하는 중의 Enter 는 글자를 맺는 Enter 다.
    fireEvent.keyDown(box(), { key: 'Enter', isComposing: true })
    expect(reply).not.toHaveBeenCalled()
    fireEvent.keyDown(box(), { key: 'Enter' })
    await screen.findByText('Then go slow.')
    expect(reply).toHaveBeenCalledTimes(1)
    expect(page()).toContain('Keep the page and this part goes on it too.')
    expect(box().value).toBe('')
  })

  it.each([
    ['credits', false, 'notCharged', 'You’re out of credits. Nothing was used'],
    ['busy', false, 'notCharged', 'Nothing was used'],
    ['error', false, 'back', 'Your credit is back.'],
    ['error', true, 'checking', 'it won’t be used twice.'],
    // Nothing on this page checks it, and the same words would be a new request.
    [
      'error',
      false,
      'checking',
      'I can’t tell whether a credit was used. Look at your credits in your profile',
    ],
  ] as const)('hands the words back after %s (lost: %s)', async (problem, lost, refund, line) => {
    await atAnswer({}, { reply: async () => ({ kind: 'failed', problem, refund, lost }) })
    say('I’d miss the people')
    tap('Send 1 credit')
    expect((await screen.findByRole('alert')).textContent).toContain(line)
    expect(box().value).toBe('I’d miss the people')
  })

  it('keeps the last letters even when the page is left right after them', async () => {
    await atAnswer()
    say('I’d miss the people')
    fireEvent(window, new Event('pagehide'))
    expect(JSON.stringify({ ...window.sessionStorage })).toContain('I’d miss the people')
  })

  it('finds an answer that was cut off by a reload, and does not send it again by itself', async () => {
    const reply = vi.fn<TableApi['reply']>(() => new Promise(() => {}))
    const view = await atAnswer({}, { reply })
    say('The people')
    tap('Send 1 credit')
    await screen.findByText('Let me look at that again.')
    const key = reply.mock.calls[0][1]
    view.unmount()

    reply.mockResolvedValue({ kind: 'done', answer: 'Start with them.' })
    render(<TarotTable api={fakeApi({ recover: async () => READING, reply })} />)
    expect((await screen.findByRole('alert')).textContent).toContain('it won’t be used twice.')
    expect(reply).toHaveBeenCalledTimes(1)
    tap('Send 1 credit')
    await screen.findByText('Start with them.')
    expect(reply.mock.calls[1][1]).toBe(key)
  })

  it('keeps words that were typed and not sent: through a reload, and past a look at a card', async () => {
    const reply = vi.fn<TableApi['reply']>()
    const view = await atAnswer({}, { reply })
    say('I’d miss the people')
    fireEvent.blur(box())
    tap('What tips it: The Hermit, reversed. Hear it again.')
    tap('Back to the answer')
    expect(box().value).toBe('I’d miss the people')

    say('I’d miss the people, and lunch')
    // 다 적고 가만히 있는 동안 남는다. 글자마다 남기지는 않는다.
    await act(() => new Promise((done) => setTimeout(done, 500)))
    view.unmount()
    render(<TarotTable api={fakeApi({ recover: async () => READING, reply })} />)
    await screen.findByRole('button', { name: 'Keep this page' })
    expect(box().value).toBe('I’d miss the people, and lunch')
    expect(button('Send 1 credit')).toHaveProperty('disabled', false)
    expect(reply).not.toHaveBeenCalled()
  })

  it('stops for help, whether the words or the server say so', async () => {
    const reply = vi.fn<TableApi['reply']>(async () => ({ kind: 'care' }))
    const view = await atAnswer({}, { reply })
    say('I don’t want to be here anymore, I want to kill myself')
    tap('Send 1 credit')
    expect(screen.getByRole('link', { name: /Call 988/ })).toBeTruthy()
    expect(reply).not.toHaveBeenCalled()
    view.unmount()

    await atAnswer({}, { reply })
    say('It’s hard to say')
    tap('Send 1 credit')
    expect(await screen.findByRole('link', { name: /Call 988/ })).toBeTruthy()
  })
})

describe('keeping the page', () => {
  /** 달력 파일을 만들 때 넘어간 글. */
  function catchFiles() {
    const files: Blob[] = []
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: (blob: Blob) => (files.push(blob), 'blob:file'),
        revokeObjectURL: () => {},
      })
    )
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    return files
  }
  const toKeep = async (over?: Partial<TableState>) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 23, 15) })
    const view = await atAnswer(over)
    tap('Keep this page')
    return view
  }

  it('stamps it, then hands the day over as a calendar file', async () => {
    const files = catchFiles()
    await toKeep()
    expect(page()).toContain('December 23')
    expect(page()).toContain('In two weeksJanuary 6')
    fireEvent.change(screen.getByLabelText(/What would tell you this was right/), {
      target: { value: 'I sleep through the night' },
    })
    tap('Stamp it and keep it')
    expect(page()).toContain('Kept. It’s in your saved readings.')
    expect(page()).toContain('I sleep through the night')
    expect(files).toHaveLength(0)
    tap('Put January 6 in my calendar')
    const text = await files[0].text()
    expect(text).toContain('DTSTART;VALUE=DATE:20270106')
    expect(text).toContain('I sleep through the night')
    expect(text).not.toContain('Should I stay')
    expect(screen.getByRole('link', { name: 'See my saved readings' }).getAttribute('href')).toBe(
      '/tarot/history'
    )
  })

  it('takes another day only from someone who picks one, not from a passing tab key', async () => {
    await toKeep()
    const date = document.querySelector('input[type="date"]') as HTMLInputElement
    const chosen = () => (document.querySelector('input:checked') as HTMLInputElement).value
    act(() => date.focus())
    expect(chosen()).toBe('weeks')
    fireEvent.change(date, { target: { value: '2027-02-14' } })
    expect(chosen()).toBe('day')
    tap('Stamp it and keep it')
    expect(button('Put February 14 in my calendar')).toBeTruthy()
  })

  it('leaves the calendar alone when no day is wanted', async () => {
    await toKeep()
    fireEvent.click(screen.getByLabelText('No need'))
    expect(screen.queryByLabelText(/What would tell you/)).toBeNull()
    tap('Stamp it and keep it')
    expect(page()).toContain('Kept. It’s in your saved readings.')
    expect(screen.queryByRole('button', { name: /in my calendar/ })).toBeNull()
  })

  const seal = () => screen.queryByRole('img', { name: /^Kept\./ })

  // 저장될 줄의 id 는 글보다 먼저 온다. id 가 있다고 저장된 것은 아니다.
  it.each([null, 'tr_fake'])(
    'does not say it was saved when it was not (row %s)',
    async (readingId) => {
      const save = vi.fn(async () => null)
      await atAnswer({ readingId }, { save })
      tap('Keep this page')
      tap('Stamp it and keep it')
      expect(page()).toContain('I couldn’t put it in your saved readings this time.')
      expect(screen.queryByRole('link', { name: 'See my saved readings' })).toBeNull()
      // 도장을 찍을 때 한 번 더 해 보고, 거기서 그친다.
      await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
      await act(async () => {})
      expect(save).toHaveBeenCalledTimes(2)
      expect(page()).toContain('I couldn’t put it in your saved readings this time.')
      expect(seal()).toBeNull()
    }
  )

  it('saves it with the stamp when it did not work the first time', async () => {
    const save = vi.fn<TableApi['save']>(async () => 'tr_fake').mockResolvedValueOnce(null)
    await atAnswer({}, { save })
    tap('Keep this page')
    tap('Stamp it and keep it')
    expect(await screen.findByRole('link', { name: 'See my saved readings' })).toBeTruthy()
    expect(page()).toContain('Kept. It’s in your saved readings.')
    expect(seal()).not.toBeNull()
    expect(save).toHaveBeenCalledTimes(2)
  })

  it('says the answer in a line and gives the advice, not the whole opening once more', async () => {
    const more =
      'He may take it a good deal better than you expect him to, and if he does not, then you still said it kindly.'
    const answer = { ...READING.answer!, opening: `Tell him on Sunday. ${more} ${more}` }
    await atAnswer({}, { recover: async () => ({ ...READING, answer }) })
    tap('Keep this page')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tell him on Sunday.')
    expect(page()).not.toContain(more)
    expect(page()).toContain('I’d look, and I’d do it before I was too tired to choose well.')
    tap('Stamp it and keep it')
    expect(page()).toContain('I’d look, and I’d do it before I was too tired to choose well.')
  })

  it('keeps what was said back on the page', async () => {
    await toKeep({
      replies: [
        {
          said: 'The people',
          answer: 'Then start with them.',
          status: 'done',
          problem: null,
          refund: null,
          lost: false,
          attempt: 0,
        },
      ],
    })
    expect(page()).toContain('You told me: The people')
    expect(page()).toContain('Then start with them.')
  })

  it('puts the page down for someone who writes that they are in danger', async () => {
    await toKeep()
    fireEvent.change(screen.getByLabelText(/What would tell you this was right/), {
      target: { value: 'I want to kill myself' },
    })
    tap('Stamp it and keep it')
    expect(screen.getByRole('link', { name: /Call 988/ })).toBeTruthy()
    expect(page()).not.toContain('Kept.')
  })

  it('comes back stamped after a reload, without stamping again', async () => {
    const view = await toKeep()
    tap('Stamp it and keep it')
    expect(document.querySelector('[data-hit]')).not.toBeNull()
    view.unmount()
    render(<TarotTable api={fakeApi({ recover: async () => READING })} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Keep this page' }))
    expect(page()).toContain('Kept. It’s in your saved readings.')
    expect(document.querySelector('[data-hit]')).toBeNull()
    await waitFor(() => expect(step()).toBe('keep'))
    expect(within(document.body).queryByRole('button', { name: 'Stamp it and keep it' })).toBeNull()
  })
})
