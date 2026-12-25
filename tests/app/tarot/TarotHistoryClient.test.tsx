import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import TarotHistoryClient from '@/app/tarot/history/TarotHistoryClient'
import { Toasts } from '@/components/site/Toast'
import { ToastProvider } from '@/components/ui/Toast'
import { axe } from '../../a11y/axe-helper'

const { push, showLogin, apiFetch } = vi.hoisted(() => ({
  push: vi.fn(),
  showLogin: vi.fn(),
  apiFetch: vi.fn(),
}))
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
vi.mock('@/lib/api', () => ({ apiFetch }))
vi.mock('@/contexts/LoginModalContext', () => ({ useLoginModal: () => ({ showLogin }) }))
vi.mock('@/app/tarot/history/ShareReading', () => ({
  default: ({ reading }: { reading: { question: string } }) => <p>Sharing {reading.question}</p>,
}))

type Raw = Record<string, unknown>

const card = (name: string, position: string, isReversed = false) => ({
  name,
  position,
  isReversed,
})

/** What GET /api/tarot/save sends for one reading. Everything here is made up. */
const raw = (id: string, over: Raw = {}): Raw => ({
  id,
  createdAt: '2026-12-04T12:00:00Z',
  question: `Question ${id}`,
  spreadId: 'past-present-future',
  spreadTitle: 'Past, Present, Future',
  cards: [
    card('Knight of Pentacles', 'Past', true),
    card('Six of Cups', 'Present'),
    card('The High Priestess', 'Future'),
  ],
  overallMessage: 'Go slowly. **Ask twice** before you sign.',
  guidance: 'Write down what you want first.',
  cardInsights: [
    { position: 'Past', card_name: 'Knight of Pentacles', interpretation: 'You kept at it.' },
    { position: 'Present', card_name: 'Six of Cups', interpretation: 'An old friend helps.' },
    { position: 'Future', card_name: 'The High Priestess', interpretation: 'Listen first.' },
  ],
  source: 'standalone',
  ...over,
})

const answer = (body: unknown, status = 200) => ({
  ok: status < 400,
  status,
  json: async () => body,
})
const page = (readings: Raw[], hasMore = false) => answer({ data: { readings, hasMore } })
/** Lets the page answer by address; the first page for everything that isn't named. */
const serve = (first: Raw[], more: Record<string, unknown> = {}) =>
  apiFetch.mockImplementation(async (url: string, init?: { method?: string }) => {
    const key = `${init?.method ?? 'GET'} ${url}`
    const hit = Object.keys(more).find((part) => key.includes(part))
    return hit ? more[hit] : page(first)
  })

const keepHere = (reading: Raw = {}) =>
  localStorage.setItem(
    'tarot_saved_readings',
    JSON.stringify([
      {
        id: 'local-1',
        timestamp: Date.UTC(2026, 10, 2, 12),
        question: 'Should I call my sister?',
        spread: { title: 'One Card', cardCount: 1 },
        cards: [card('The Star', 'Answer')],
        interpretation: { overallMessage: 'Yes, call.', guidance: '', cardInsights: [] },
        categoryId: 'general-insight',
        spreadId: 'quick-reading',
        ...reading,
      },
    ])
  )

const show = (locale: 'en' | 'ko' = 'en') =>
  render(
    <ToastProvider>
      <TarotHistoryClient locale={locale} />
      <Toasts locale={locale} />
    </ToastProvider>
  )
const rowOf = async (question: string) =>
  (await screen.findByRole('link', { name: question })).closest('li') as HTMLElement
const openIt = async (question: string) => {
  fireEvent.click(await screen.findByRole('link', { name: question }))
  return screen.findByRole('article', { name: question })
}
/** The way back stands above and under a reading. */
const goBack = () => fireEvent.click(screen.getAllByRole('button', { name: 'All readings' })[0])
const requests = () =>
  apiFetch.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${String(url)}`)

// Its code comes when it opens. On a busy machine that takes longer than findBy waits.
beforeAll(async () => {
  await import('@/components/site/QuestionWindow')
})

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  window.history.replaceState(null, '', '/tarot/history')
  vi.stubGlobal('scrollTo', vi.fn())
  Element.prototype.scrollIntoView = vi.fn()
  serve([])
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('the list', () => {
  it('waits with a word, then shows the readings month by month', async () => {
    serve([raw('a'), raw('b', { createdAt: '2026-10-20T12:00:00Z', source: 'counselor' })])
    show()
    expect(screen.getByRole('status')).toHaveTextContent('Getting your readings')

    const row = await rowOf('Question a')
    expect(row).toHaveTextContent('Dec 4 · Past, Present, Future')
    expect(row).toHaveTextContent('Knight of Pentacles (reversed), Six of Cups, The High Priestess')
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'December 2026',
      'October 2026',
      'Cards you draw most',
    ])
    expect(await rowOf('Question b')).toHaveTextContent(
      'Oct 20 · Past, Present, Future · From a chat'
    )
  })

  it('names five cards of many, and the spread when nothing was asked', async () => {
    const names = ['The Fool', 'The Sun', 'The Moon', 'Death', 'Justice', 'The Star', 'Strength']
    serve([raw('a', { question: '', cards: names.map((name) => card(name, 'Place')) })])
    show()
    const row = await rowOf('Past, Present, Future')
    expect(row).toHaveTextContent('The Fool, The Sun, The Moon, Death, Justice and 2 more')
    expect(within(row).getByText('Dec 4')).toBeInTheDocument()
  })

  it('speaks Korean when the site does', async () => {
    serve([raw('a')])
    show('ko')
    const row = await rowOf('Question a')
    expect(row).toHaveTextContent('12월 4일')
    expect(row).toHaveTextContent('펜타클 기사 (역방향), 컵 6, 여사제')
    expect(screen.getByRole('heading', { name: '2026년 12월' })).toBeInTheDocument()
  })

  it('shows the way to a first reading when there is none', async () => {
    show()
    expect(await screen.findByRole('heading', { name: 'No saved readings yet' })).toBeVisible()
    expect(screen.getByRole('link', { name: 'New reading' })).toHaveAttribute('href', '/tarot')
    expect(screen.getByRole('link', { name: 'Draw today’s card' })).toHaveAttribute(
      'href',
      '/tarot/daily'
    )
  })

  it('has no accessibility faults, closed and open', async () => {
    serve(['a', 'b', 'c', 'd', 'e'].map((id) => raw(id)))
    const { container } = show()
    await rowOf('Question a')
    expect((await axe(container)).violations).toEqual([])
    await openIt('Question a')
    expect((await axe(container)).violations).toEqual([])
  })
})

describe('signed out, and no answer', () => {
  it('asks to sign in and never says that there are no readings', async () => {
    apiFetch.mockResolvedValue(answer({ error: 'unauthorized' }, 401))
    show()
    expect(
      await screen.findByRole('heading', { name: 'Sign in to see your readings' })
    ).toBeVisible()
    expect(screen.queryByText('No saved readings yet')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(showLogin).toHaveBeenCalledWith('/tarot/history')
  })

  it('still shows what this browser has kept, and opens it', async () => {
    keepHere()
    apiFetch.mockResolvedValue(answer({}, 401))
    show()
    expect(await screen.findByRole('heading', { name: 'Only on this device' })).toBeVisible()
    expect(await rowOf('Should I call my sister?')).toHaveTextContent('November 2, 2026')
    expect(await openIt('Should I call my sister?')).toHaveTextContent('Yes, call.')
  })

  it.each([
    ['the server answers with an error', () => apiFetch.mockResolvedValueOnce(answer({}, 500))],
    ['there is no network', () => apiFetch.mockRejectedValueOnce(new TypeError('offline'))],
  ])('says so when %s, and tries again', async (_, fail) => {
    serve([raw('a')])
    fail()
    show()
    expect(await screen.findByRole('heading', { name: 'Your readings didn’t load' })).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await rowOf('Question a')).toBeVisible()
  })

  it('moves readings from this browser into the account and says how many', async () => {
    keepHere()
    serve([raw('a', { question: 'Should I call my sister?' })], { 'POST ': answer({}) })
    show()
    expect(await rowOf('Should I call my sister?')).toBeVisible()
    expect(screen.getByText('1 reading from this device is in your account now')).toBeVisible()
    expect(requests()).toEqual([
      'GET /api/tarot/save?limit=50&offset=0',
      'POST /api/tarot/save',
      'GET /api/tarot/save?limit=50&offset=0',
    ])
  })
})

describe('finding one', () => {
  const five = [
    raw('job', { question: 'Will I hear back about the job?' }),
    raw('move', { question: 'Is this a good time to move?', cards: [card('The Tower', 'Now')] }),
    raw('c'),
    raw('d'),
    raw('old', { createdAt: '2026-01-02T12:00:00Z' }),
  ]
  const field = () => screen.findByRole('searchbox', { name: 'Find a reading' })

  it('has no search while a look is enough', async () => {
    serve(five.slice(0, 4))
    show()
    await rowOf('Question c')
    expect(screen.queryByRole('searchbox')).toBeNull()
  })

  it('looks in questions and card names, in either language', async () => {
    serve(five)
    show()
    fireEvent.change(await field(), { target: { value: ' JOB ' } })
    expect(screen.getByRole('status')).toHaveTextContent('1 reading with “JOB”')
    expect(screen.queryByRole('link', { name: 'Question c' })).toBeNull()

    fireEvent.change(await field(), { target: { value: 'tower' } })
    expect(await rowOf('Is this a good time to move?')).toBeVisible()
    expect(screen.queryByRole('link', { name: 'Question c' })).toBeNull()
  })

  it('leads back to all readings when nothing fits', async () => {
    serve(five)
    show()
    fireEvent.change(await field(), { target: { value: 'garden' } })
    expect(screen.getByRole('status')).toHaveTextContent('No reading with “garden”')
    expect(screen.getByRole('heading', { name: 'Try another word' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Oldest first' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Show all readings' }))
    expect(await rowOf('Question c')).toBeVisible()
    expect(await field()).toHaveValue('')
  })

  it('turns the order around', async () => {
    serve(five)
    show()
    fireEvent.click(await screen.findByRole('button', { name: 'Oldest first' }))
    expect(screen.getAllByRole('link').at(0)).toHaveTextContent('Question old')
    fireEvent.click(screen.getByRole('button', { name: 'Newest first' }))
    expect(screen.getAllByRole('link').at(-1)).toHaveTextContent('Question old')
  })

  it('gets the older pages by itself before it answers a search', async () => {
    const garden = raw('g', { question: 'What about the garden?' })
    apiFetch
      .mockResolvedValueOnce(page(five, true))
      .mockResolvedValueOnce(page([raw('f')], true))
      .mockResolvedValueOnce(page([garden]))
    show()
    expect(await screen.findByText('Your latest 5 readings')).toBeVisible()
    fireEvent.change(await field(), { target: { value: 'garden' } })
    expect(screen.getByRole('status')).toHaveTextContent('Looking through your older readings too')
    expect(await rowOf('What about the garden?')).toBeVisible()
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('1 reading with “garden”')
    )
    expect(requests().slice(1)).toEqual([
      'GET /api/tarot/save?limit=50&offset=5',
      'GET /api/tarot/save?limit=50&offset=6',
    ])
    expect(screen.queryByRole('button', { name: 'Show older readings' })).toBeNull()
  })

  it('shows older readings without doubles, and says when they did not come', async () => {
    apiFetch
      .mockResolvedValueOnce(page(five, true))
      .mockResolvedValueOnce(answer({}, 500))
      .mockResolvedValueOnce(page([raw('old'), raw('older')]))
    show()
    const more = await screen.findByRole('button', { name: 'Show older readings' })
    fireEvent.click(more)
    expect(
      await screen.findByText('Your older readings didn’t load. Please try again.')
    ).toBeVisible()
    fireEvent.click(more)
    expect(await rowOf('Question older')).toBeVisible()
    expect(screen.getAllByRole('link', { name: 'Question old' })).toHaveLength(1)
    expect(screen.queryByText('Your older readings didn’t load. Please try again.')).toBeNull()
  })

  it('counts the cards that keep coming, and shows the readings of one', async () => {
    serve(five)
    show()
    const most = (await screen.findByRole('heading', { name: 'Cards you draw most' })).closest(
      'section'
    ) as HTMLElement
    expect(most).toHaveTextContent('Counted over all 5 readings.')
    expect(most).toHaveTextContent('Knight of Pentacles4 times, 4 reversed')
    expect(most).not.toHaveTextContent('The Tower')
    fireEvent.click(within(most).getByRole('button', { name: 'Six of Cups' }))
    expect(screen.getByRole('status')).toHaveTextContent('4 readings with “Six of Cups”')
    expect(await field()).toHaveValue('Six of Cups')
  })
})

describe('an open reading', () => {
  it('takes the place of the list, with every card and every word', async () => {
    serve([raw('a', { source: 'counselor-destiny' }), raw('b')])
    show()
    const reading = await openIt('Question a')
    expect(screen.queryByRole('link', { name: 'Question b' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Question a' })).toHaveFocus()
    expect(reading).toHaveTextContent(
      'December 4, 2026 · Past, Present, Future · From a chat about your chart'
    )
    expect(reading).toHaveTextContent('Go slowly. Ask twice before you sign.')
    expect(within(reading).getByText('Ask twice').tagName).toBe('STRONG')
    expect(reading).toHaveTextContent('Write down what you want first.')

    expect(
      within(reading)
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent)
    ).toEqual([
      'The reading',
      'Advice',
      'Past: Knight of Pentacles (reversed)',
      'Present: Six of Cups',
      'Future: The High Priestess',
    ])
    expect(reading).toHaveTextContent('You kept at it.')
    expect(
      within(reading).getByRole('link', { name: 'More about Knight of Pentacles' })
    ).toHaveAttribute('href', '/tarot/cards/knight-of-pentacles')
  })

  it('folds the cards of a large spread, and names them for a screen reader', async () => {
    const names = ['The Fool', 'The Sun', 'The Moon', 'Death', 'Justice']
    serve([
      raw('a', {
        cards: names.map((name, i) => card(name, `Place ${i + 1}`, i === 1)),
        cardInsights: names.map((name) => ({ card_name: name, interpretation: `On ${name}.` })),
      }),
    ])
    show()
    const reading = await openIt('Question a')
    expect(
      within(reading)
        .getAllByRole('img')
        .map((img) => img.getAttribute('alt'))
    ).toEqual(['The Fool', 'The Sun (reversed)', 'The Moon', 'Death', 'Justice'])
    const first = within(reading).getByText('1. Place 1: The Fool').closest('details')
    expect(first).not.toHaveAttribute('open')
    expect(first).toHaveTextContent('On The Fool.')
  })

  it('names the cards of a large spread also when nothing was written about them', async () => {
    const names = ['The Fool', 'The Sun', 'The Moon', 'Death']
    serve([raw('a', { cards: names.map((name) => card(name, 'Place')), cardInsights: null })])
    show()
    const reading = await openIt('Question a')
    expect(within(reading).getByText('Place: Death').closest('ol')?.children).toHaveLength(4)
  })

  it('shows what was asked afterward, with the one more card where it was drawn', async () => {
    serve([
      raw('a', {
        clarifierCard: { name: 'The Star', isReversed: true },
        followupTurns: [
          { role: 'user', content: 'How long will it take?' },
          { role: 'assistant', content: '## Soon\nA few weeks. *Rest* first.' },
          {
            role: 'user',
            content:
              '🃏 One more clarifier card drawn: **The Star (reversed)**\n\n![The Star](/images/tarot/17.webp)',
          },
        ],
      }),
      raw('b', { clarifierCard: { name: 'The Sun', isReversed: false } }),
    ])
    show()
    const reading = await openIt('Question a')
    expect(within(reading).getByRole('heading', { name: 'What you asked next' })).toBeVisible()
    expect(reading).toHaveTextContent('YouHow long will it take?')
    expect(reading).toHaveTextContent('DestinyPal AISoonA few weeks. Rest first.')
    expect(within(reading).getAllByText('One more card: The Star (reversed)')).toHaveLength(1)
    expect(reading.textContent).not.toMatch(/🃏|\/images\/|\*/)

    goBack()
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
    const other = await openIt('Question b')
    expect(within(other).getByText('One more card: The Sun')).toBeVisible()
    expect(within(other).queryByText('What you asked next')).toBeNull()
  })

  it('closes with the back button, and the list is as it was left', async () => {
    serve([raw('a'), raw('b')])
    show()
    await rowOf('Question b')
    vi.stubGlobal('scrollY', 640)
    await openIt('Question b')
    expect(window.location.href).toMatch(/\/tarot\/history$/)

    act(() => window.history.back())
    await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 640)
    expect(screen.getByRole('link', { name: 'Question b' })).toHaveFocus()
  })

  it('is open again for somebody who comes back from another page, also an older one', async () => {
    apiFetch
      .mockResolvedValueOnce(page([raw('a')], true))
      .mockResolvedValueOnce(page([raw('b')], true))
      .mockResolvedValueOnce(page([raw('older')]))
    window.history.pushState({ reading: 'older' }, '')
    show()
    expect(await screen.findByRole('article', { name: 'Question older' })).toBeVisible()
    expect(requests()).toHaveLength(3)
  })

  it('shows the list when the reading is not there any more', async () => {
    serve([raw('a')])
    window.history.pushState({ reading: 'gone' }, '')
    show()
    expect(await rowOf('Question a')).toBeVisible()
    expect(screen.queryByRole('article')).toBeNull()
  })

  it('can be opened in a new tab, and has the list behind it there too', async () => {
    serve([raw('a')])
    show()
    const link = await screen.findByRole('link', { name: 'Question a' })
    expect(link).toHaveAttribute('href', '#reading-a')
    cleanup()

    window.history.replaceState(null, '', '/tarot/history#reading-a')
    show()
    expect(await screen.findByRole('article', { name: 'Question a' })).toBeVisible()
    expect(window.location.hash).toBe('')
    goBack()
    expect(await rowOf('Question a')).toBeVisible()
  })

  it('goes on where it ended: the question and the whole reading travel along', async () => {
    serve([raw('a')])
    show()
    const reading = await openIt('Question a')
    fireEvent.click(within(reading).getByRole('button', { name: 'Ask more about this reading' }))
    const [address] = push.mock.calls[0]
    const { pathname, searchParams } = new URL(address, 'https://example.com')
    expect(pathname).toMatch(/^\/tarot\/[\w-]+\/past-present-future$/)
    expect(searchParams.get('question')).toBe('Question a')
    const kept = sessionStorage.getItem(`tarot_restore_reading:${searchParams.get('restoreKey')}`)
    expect(JSON.parse(kept ?? '{}').reading.id).toBe('a')
  })

  it('opens the window to share it', async () => {
    serve([raw('a')])
    show()
    const reading = await openIt('Question a')
    fireEvent.click(within(reading).getByRole('button', { name: 'Share' }))
    expect(await screen.findByText('Sharing Question a')).toBeVisible()
  })

  // A reading from the tarot table: its cards and seats don't fit the old reading room.
  describe('from the tarot table', () => {
    const table = (question: string, over: Raw = {}) =>
      raw('t', { question, cards: [card('The Fool', 'What to hear')], ...over })
    const buttons = async (question: string, reading: Raw) => {
      serve([reading])
      show()
      const page = within(await openIt(question))
      return {
        more: page.queryByRole('button', { name: 'Ask more about this reading' }),
        share: page.queryByRole('button', { name: 'Share' }),
      }
    }

    it('does not open in the old reading room', async () => {
      const question = 'What do I need to hear?'
      const { more, share } = await buttons(question, table(question))
      expect(more).toBeNull()
      expect(share).toBeInTheDocument()
    })

    it.each([
      ['a loss', 'My dog died on Friday. What now?', {}],
      ['someone on guard at home', 'My roommate blows up over dishes and I tiptoe around', {}],
      [
        'a loss that came up later',
        'What do I need to hear?',
        { followupTurns: [{ role: 'user', content: 'My mom passed away in May' }] },
      ],
    ])('offers no picture for %s', async (_, question, over) => {
      expect((await buttons(question, table(question, over))).share).toBeNull()
    })

    it('changes nothing for a reading from the old page', async () => {
      const question = 'My dog died on Friday. What now?'
      const { more, share } = await buttons(question, raw('o', { question }))
      expect(more).toBeInTheDocument()
      expect(share).toBeInTheDocument()
    })
  })
})

describe('deleting', () => {
  const ask = async (question: string) => {
    const row = await rowOf(question)
    fireEvent.click(within(row).getByRole('button', { name: `Delete: ${question}` }))
    return screen.findByRole('dialog', { name: 'Delete this reading?' })
  }

  it('asks first, and does nothing when the answer is no', async () => {
    serve([raw('a')])
    show()
    const dialog = await ask('Question a')
    expect(dialog).toHaveTextContent('“Question a” can’t be brought back.')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep it' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(requests()).toHaveLength(1)
    expect(await rowOf('Question a')).toBeVisible()
  })

  it('takes it out of the account and out of the list', async () => {
    serve([raw('a'), raw('b')], { 'DELETE ': answer({}) })
    show()
    fireEvent.click(within(await ask('Question a')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Reading deleted')).toBeVisible()
    expect(requests()).toContain('DELETE /api/tarot/save/a')
    expect(screen.queryByRole('link', { name: 'Question a' })).toBeNull()
    expect(await rowOf('Question b')).toBeVisible()
  })

  it('keeps it and says so when it could not be deleted', async () => {
    serve([raw('a')], { 'DELETE ': answer({}, 500) })
    show()
    fireEvent.click(within(await ask('Question a')).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('It wasn’t deleted. Please try again.')).toBeVisible()
    expect(await rowOf('Question a')).toBeVisible()
  })

  it('works from the open reading, and then shows the list', async () => {
    serve([], { 'DELETE ': answer({}), 'GET ': page([raw('a'), raw('b')], true) })
    show()
    const reading = await openIt('Question a')
    fireEvent.click(within(reading).getByRole('button', { name: 'Delete this reading' }))
    const dialog = await screen.findByRole('dialog', { name: 'Delete this reading?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await rowOf('Question b')).toBeVisible()
    expect(screen.queryByRole('article')).toBeNull()
    expect(requests()).toEqual([
      'GET /api/tarot/save?limit=50&offset=0',
      'DELETE /api/tarot/save/a',
    ])
  })

  it('removes one that is only in this browser without asking the server', async () => {
    keepHere()
    apiFetch.mockResolvedValue(answer({}, 401))
    show()
    const dialog = await ask('Should I call my sister?')
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('Reading deleted')).toBeVisible()
    expect(localStorage.getItem('tarot_saved_readings')).toBe('[]')
    expect(requests()).toHaveLength(1)
  })
})
