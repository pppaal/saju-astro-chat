import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Thread, type ThreadMessage, type ThreadProps } from '@/components/counselor/chat/Thread'
import { buildClarifierUserMessage } from '@/lib/tarot/clarifierMessage'

const ask = (content: string): ThreadMessage => ({ role: 'user', content })
const say = (content: string, more: Partial<ThreadMessage> = {}): ThreadMessage => ({
  role: 'assistant',
  content,
  ...more,
})

function thread(props: Partial<ThreadProps> = {}) {
  const all: ThreadProps = {
    kind: 'destiny',
    locale: 'en',
    messages: [],
    loading: false,
    start: <p>Hello there</p>,
    next: [],
    onNext: vi.fn(),
    onTryAgain: vi.fn(),
    ...props,
  }
  const view = render(<Thread {...all} />)
  return {
    ...all,
    ...view,
    again: (more: Partial<ThreadProps>) => view.rerender(<Thread {...all} {...more} />),
  }
}

const log = () => screen.getByRole('log', { name: 'Chat messages' })

describe('Thread', () => {
  it('shows the start until the first question', () => {
    const { again } = thread()
    expect(screen.getByText('Hello there')).toBeTruthy()
    again({ messages: [ask('Will I move?')], loading: true })
    expect(screen.queryByText('Hello there')).toBeNull()
  })

  it('tells a question from an answer, also for a screen reader', () => {
    thread({ messages: [ask('Will I move?'), say('**Spring fits.**\n\nYou are ready.')] })
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'You asked',
      'Answer',
    ])
    const question = document.querySelector('[data-question]') as HTMLElement
    const answer = document.querySelector('[data-answer]') as HTMLElement
    expect(question.textContent).toContain('Will I move?')
    expect(answer.textContent).toContain('You are ready.')
    expect(log().getAttribute('aria-busy')).toBe('false')
  })

  it('can be moved with the arrow keys', () => {
    thread({ messages: [ask('Will I move?'), say('Spring fits.')] })
    expect(log().tabIndex).toBe(0)
  })

  it('keeps the text of a question as it was typed', () => {
    thread({ messages: [ask('2 * 3 * 4?\n**really**')] })
    expect(screen.getByText(/2 \* 3 \* 4\?/).textContent).toBe('2 * 3 * 4?\n**really**')
  })

  it('keeps an emoji somebody typed', () => {
    thread({ messages: [ask('💔 Why did he leave?')] })
    expect(screen.getByText('💔 Why did he leave?')).toBeTruthy()
  })

  it('shows a drawn card in a question as its name and its picture, as it lay on the table', () => {
    const card = { name: 'The Star', nameKo: '별', image: '/images/star.webp', isReversed: true }
    const { again } = thread({ messages: [ask(buildClarifierUserMessage(card, 'en'))] })
    const picture = () => screen.getByRole('img', { name: 'The Star' })
    expect(screen.getByText('One more card: The Star (reversed)')).toBeTruthy()
    expect(picture().getAttribute('src')).toBe('/images/star.webp')
    expect(picture().className).toContain('turned')

    const upright = buildClarifierUserMessage({ ...card, isReversed: false }, 'en')
    again({ messages: [ask(upright)] })
    expect(screen.getByText('One more card: The Star')).toBeTruthy()
    expect(picture().className).toBe('')
  })

  it('a note about a card without a picture, from long ago, is only its name', () => {
    thread({
      messages: [
        ask('🃏 보충 카드 한 장을 더 뽑았어요: **별 (역방향)**\n\n방금까지의 흐름에 이 카드가…'),
      ],
    })
    expect(screen.getByText('한 장 더: 별 (역방향)')).toBeTruthy()
    expect(screen.queryByRole('img')).toBeNull()
  })

  it('says that it is reading, and which try it is after a lost connection', async () => {
    const { again } = thread({ messages: [ask('Will I move?'), say('')], loading: true })
    expect(log().getAttribute('aria-busy')).toBe('true')
    await screen.findByText('Reading your chart')
    // How long it takes, for whoever would otherwise close the page.
    expect(screen.getByText(/^A full reading takes a minute or two\./)).toBeTruthy()
    again({ messages: [ask('Will I move?'), say('')], loading: true, retryCount: 1 })
    await screen.findByText('Still working on it (try 2 of 3)')
  })

  it('offers what to ask next only below a finished answer, with the price', () => {
    const messages = [ask('Will I move?'), say('Spring fits.')]
    const { again, onNext } = thread({ messages, loading: true, next: ['Where to?'] })
    expect(screen.queryByText('Ask next')).toBeNull()
    again({ messages, loading: false, next: ['Where to?', 'When?'] })
    expect(screen.getByRole('heading', { name: 'Ask next' })).toBeTruthy()
    expect(screen.getByText('3 credits each')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Where to?' }))
    expect(onNext).toHaveBeenCalledWith('Where to?')
  })

  it('offers to try again below an answer that broke off', () => {
    const { onTryAgain } = thread({
      messages: [ask('Will I move?'), say('Spring fi', { incomplete: true })],
    })
    expect(
      screen.getByText('This answer stopped early. You can try again without paying more.')
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onTryAgain).toHaveBeenCalledTimes(1)
  })

  it('hides the row that broke off, now and when the saved chat is opened again', () => {
    const table = '| When | Do |\n| --- | --- |\n| Spring | Sign |\n| Summer | Mo'
    for (const broken of [{ incomplete: true }, { cut: true }]) {
      const { again } = thread({ messages: [ask('When?'), say(table, broken)] })
      expect(screen.getAllByRole('rowheader').map((one) => one.textContent)).toEqual(['Spring'])
      again({ messages: [ask('When?'), say(`${table}ve |`)] })
      expect(screen.getAllByRole('rowheader')).toHaveLength(2)
      cleanup()
    }
  })

  it('offers that only when the rest is no longer on its way', () => {
    const messages = [ask('Will I move?'), say('Spring fi', { incomplete: true })]
    const { again } = thread({ messages, pickingUp: true })
    expect(
      screen.getByText(/^The connection dropped\. The rest is still being written/)
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
    again({ messages, pickingUp: false })
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })

  it('offers one more card right after the cards were read, and says what it costs', () => {
    const onOneMoreCard = vi.fn()
    const cards = say('🃏 **Tarot reading** - One card\n\nThe Star says yes.')
    const { unmount } = thread({ messages: [ask('Will I move?'), cards], onOneMoreCard })
    fireEvent.click(screen.getByRole('button', { name: 'Draw one more card' }))
    expect(onOneMoreCard).toHaveBeenCalledTimes(1)
    expect(log().textContent).toContain('Draw one more card3 credits')
    unmount()
    thread({ messages: [cards, ask('And then?'), say('Rest.')], onOneMoreCard })
    expect(screen.queryByRole('button', { name: 'Draw one more card' })).toBeNull()
  })

  describe('what an answer was read from', () => {
    it.each([
      ['destiny', 'en', { saju: false, astro: true }, 'From your birth chart only'],
      ['destiny', 'en', { saju: true, astro: false }, 'From your saju only'],
      ['destiny', 'ko', { saju: false, astro: true }, '점성만으로 본 답'],
      ['compat', 'en', { saju: false, astro: true }, 'From the birth charts only'],
    ] as const)('says so for one of the two: %s %s', (kind, locale, sources, words) => {
      thread({ kind, locale, messages: [ask('Love?'), say('Patience.', { sources })] })
      expect(screen.getByText(words)).toBeTruthy()
    })

    it('says nothing for both, for an old answer, and for a question', () => {
      thread({
        messages: [
          { ...ask('Love?'), sources: { saju: true, astro: false } },
          say('Both.', { sources: { saju: true, astro: true } }),
          say('Old.'),
        ],
      })
      expect(log().textContent).not.toMatch(/ only/)
    })
  })
})

describe('where the reader is', () => {
  const moved = vi.fn()
  const smooth = expect.objectContaining({ block: 'start', behavior: 'smooth' })
  beforeEach(() => {
    moved.mockClear()
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element, how) {
      moved(this.querySelector('[data-question]')?.textContent ?? this.textContent, how)
    }
  })

  it('opens an earlier chat with its last question at the top, without a ride through the rest', () => {
    const chat = [ask('First?'), say('One.'), ask('Second?'), say('Two.')]
    const { again } = thread({ messages: chat })
    expect(moved).toHaveBeenCalledTimes(1)
    expect(moved).toHaveBeenLastCalledWith(expect.stringContaining('Second?'), { block: 'start' })

    again({ messages: [ask('Another chat?'), say('Yes.')] })
    expect(moved).toHaveBeenCalledTimes(2)
    expect(moved).toHaveBeenLastCalledWith(expect.stringContaining('Another chat?'), {
      block: 'start',
    })
  })

  it('stays where it is when the chat that is open is saved or read again', () => {
    const chat = [ask('First?'), say('One.')]
    const { again } = thread({ messages: chat })
    moved.mockClear()
    again({ messages: chat.map((message) => ({ ...message, id: 'from-the-server' })) })
    expect(moved).not.toHaveBeenCalled()
  })

  it('brings a new question to the top once, and never moves while the answer grows', () => {
    const before = [ask('First?'), say('One.')]
    const { again } = thread({ messages: before })
    moved.mockClear()

    const messages = [...before, ask('Second?')]
    again({ messages, loading: true })
    expect(moved).toHaveBeenCalledTimes(1)
    expect(moved).toHaveBeenLastCalledWith(expect.stringContaining('Second?'), smooth)
    again({ messages: [...messages, say('A')], loading: true })
    again({ messages: [...messages, say('A long')], loading: true })
    again({ messages: [...messages, say('A long answer.')], loading: false })
    expect(moved).toHaveBeenCalledTimes(1)
  })

  it('does the same for the very first question of a chat', () => {
    const { again } = thread()
    const messages = [ask('First?')]
    again({ messages, loading: true })
    again({ messages: [...messages, say('One.')], loading: true })
    again({ messages: [...messages, say('One. And two.')], loading: false })
    expect(moved).toHaveBeenCalledTimes(1)
    expect(moved).toHaveBeenLastCalledWith(expect.stringContaining('First?'), smooth)
  })

  it('brings a message and the help lines that come together with it to the top', () => {
    const before = [ask('First?'), say('One.')]
    const { again } = thread({ messages: before })
    moved.mockClear()
    const message: ThreadMessage = { ...ask('Second.'), help: 'local' }
    again({ messages: [...before, message, say('Call 988.', { help: 'local' })] })
    expect(moved).toHaveBeenCalledTimes(1)
    expect(moved).toHaveBeenLastCalledWith(expect.stringContaining('Second.'), smooth)
  })

  it('brings a card reading that comes in by itself to the top', () => {
    const before = [ask('First?'), say('One.')]
    const { again } = thread({ messages: before })
    moved.mockClear()
    again({ messages: [...before, say('Your three cards.')] })
    expect(moved).toHaveBeenCalledTimes(1)
    expect(moved).toHaveBeenLastCalledWith(expect.stringContaining('Your three cards.'), smooth)
  })
})
