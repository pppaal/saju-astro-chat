// The whole way of the table of twelve, from the first tap to the friend's own answer. All birth years are made up.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FunnelEvent } from '@/lib/metrics/trackFunnel'

vi.mock('next/navigation', () => ({
  usePathname: () => window.location.pathname,
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
}))
const counted = vi.hoisted(() => [] as string[])
vi.mock('@/lib/metrics/trackFunnel', () => ({
  trackFunnel: (event: FunnelEvent) => counted.push(event),
}))
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('@/components/ui/Toast', async (original) => ({
  ...(await original<object>()),
  useToast: () => toast,
}))
const copyToClipboard = vi.hoisted(() => vi.fn())
vi.mock('@/lib/utils/clipboard', () => ({ copyToClipboard }))

import { resetFunnelOnceForTests } from '@/lib/metrics/funnelOnce'
import { YEAR_LINES } from '@/lib/zodiacYear/lines'
import { TABLE_PATH } from '@/lib/zodiacYear/paths'
import { readSeats, TABLE_QUESTION } from '@/lib/zodiacYear/table'

const share = vi.fn()

/** Opens a table the way a browser does: the address first, then a page that knows nothing yet. */
async function open(slug = '', hash = '') {
  return render(await page(slug, hash))
}

async function page(slug = '', hash = '') {
  window.history.replaceState(null, '', `${TABLE_PATH}${slug && `/${slug}`}${hash}`)
  vi.resetModules()
  const { TableScreen } = await import('@/app/korean-zodiac/table/TableScreen')
  return (
    <TableScreen
      seats={slug ? readSeats(slug)! : []}
      locale="en"
      year={2027}
      lastYear={2026}
      after={null}
    />
  )
}

const headline = () => screen.getByRole('heading', { level: 1 })
const field = () => screen.getByRole('textbox')
const type = (year: string) => fireEvent.change(field(), { target: { value: year } })
const press = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }))
  })
const table = () => screen.getByRole('img', { name: /table/i })

beforeEach(() => {
  counted.length = 0
  window.sessionStorage.clear()
  resetFunnelOnceForTests()
  share.mockReset().mockResolvedValue(undefined)
  copyToClipboard.mockReset().mockResolvedValue(true)
  toast.success.mockReset()
  Object.defineProperty(navigator, 'share', { value: share, configurable: true, writable: true })
})
afterEach(() => {
  Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
})

describe('the first person', () => {
  it('types a birth year and is somebody, without a button and without the year in the address', async () => {
    await open()
    expect(headline()).toHaveTextContent('Which animals sit at your table?')
    expect(counted).toEqual(['zodiac.table_seen'])

    type('1987')
    expect(headline()).toHaveTextContent('You’re the Rabbit.')
    expect(headline()).toHaveFocus()
    expect(screen.getByText(YEAR_LINES[2027].rabbit.en)).toBeInTheDocument()
    expect(table()).toHaveAccessibleName('At the table: a Rabbit.')
    expect(window.location.pathname).toBe('/korean-zodiac/table/rabbit')
    expect(counted).toEqual(['zodiac.table_seen', 'zodiac.table_made'])
    expect(JSON.stringify({ ...window.sessionStorage }) + window.location.href).not.toMatch(/1987/)
  })

  it('is heard even if the year was typed before our scripts arrived', async () => {
    const ui = await page()
    const container = document.body.appendChild(document.createElement('div'))
    container.innerHTML = renderToString(ui)
    container.querySelector('input')!.value = '1987'
    render(ui, { container, hydrate: true })
    expect(await screen.findByText('You’re the Rabbit.')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/korean-zodiac/table/rabbit')
    expect(counted).toEqual(['zodiac.table_seen', 'zodiac.table_made'])
  })

  it('sees the answer from its top, although the browser scrolls to where the field was', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    await open()
    type('1987')
    await act(() => new Promise((next) => requestAnimationFrame(next)))
    expect(scrollTo).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' })
    scrollTo.mockRestore()
  })

  it('finds the button before the picture, or a small phone hides it under the cookie notice', async () => {
    await open()
    type('1987')
    const button = screen.getByRole('button', { name: 'Send it to family or friends' })
    expect(button.compareDocumentPosition(table())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('sends the table with one tap: the share window gets the sentence and the address', async () => {
    await open()
    type('1987')
    await press('Send it to family or friends')
    expect(share).toHaveBeenCalledExactlyOnceWith({
      title: 'Which zodiac animal are you?',
      text: `I’m the Rabbit. ${TABLE_QUESTION.en}`,
      url: `${window.location.origin}/korean-zodiac/table/rabbit`,
    })
    expect(counted.at(-1)).toBe('zodiac.table_sent')
  })

  it('opens the share window in the same moment as the tap, as an iPhone demands', async () => {
    await open()
    type('1987')
    fireEvent.click(screen.getByRole('button', { name: 'Send it to family or friends' }))
    expect(share).toHaveBeenCalledOnce()
    await act(async () => {})
  })

  it('closing the share window is no failure and no sending', async () => {
    share.mockRejectedValue(new DOMException('', 'AbortError'))
    await open()
    type('1987')
    await press('Send it to family or friends')
    expect(copyToClipboard).not.toHaveBeenCalled()
    expect(counted).not.toContain('zodiac.table_sent')
  })

  it('copies the sentence with the link when the browser refuses to share, and shows the link when it cannot copy', async () => {
    share.mockRejectedValue(new DOMException('', 'NotAllowedError'))
    await open()
    type('1987')
    await press('Send it to family or friends')
    expect(copyToClipboard).toHaveBeenCalledWith(
      `I’m the Rabbit. ${TABLE_QUESTION.en} ${window.location.origin}/korean-zodiac/table/rabbit`
    )
    expect(toast.success).toHaveBeenCalledWith('Copied. Paste it into a message.')
    expect(counted.at(-1)).toBe('zodiac.table_sent')

    copyToClipboard.mockResolvedValue(false)
    await press('Copy link')
    expect(field()).toHaveValue(`${window.location.origin}/korean-zodiac/table/rabbit`)
  })

  it('without a share window the button copies the sentence with the link, and "Copy link" the link alone', async () => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
    await open()
    type('1987')
    expect(screen.queryByRole('button', { name: /Send it/ })).toBeNull()
    const link = `${window.location.origin}/korean-zodiac/table/rabbit`
    await press('Copy it for family or friends')
    expect(copyToClipboard).toHaveBeenLastCalledWith(`I’m the Rabbit. ${TABLE_QUESTION.en} ${link}`)
    expect(counted.at(-1)).toBe('zodiac.table_sent')
    await press('Copy link')
    expect(copyToClipboard).toHaveBeenLastCalledWith(link)
  })
})

describe('the friend', () => {
  it('sees who sits there, sits down and sends it back', async () => {
    await open('ox-rabbit')
    expect(headline()).toHaveTextContent('Which one are you?')
    expect(screen.getByText(/^An Ox and a Rabbit sit at this table\./)).toBeInTheDocument()

    type('1989')
    expect(headline()).toHaveTextContent('You’re the Snake.')
    expect(window.location.pathname).toBe('/korean-zodiac/table/ox-rabbit-snake')
    expect(screen.queryByRole('button', { name: 'Already at this table?' })).toBeNull()
    expect(counted).toEqual(['zodiac.table_opened', 'zodiac.table_joined'])

    await press('Send it back')
    expect(share.mock.calls[0][0].text).toBe(
      'I’m the Snake. That makes 3 of the 12 zodiac animals.'
    )
    expect(screen.getByRole('link', { name: 'The Snake in 2027, month by month' })).toHaveAttribute(
      'href',
      '/korean-zodiac/snake'
    )
  })

  it('reads what the year holds for the others too, each on its own, but only after his own answer', async () => {
    await open('ox-rabbit')
    const lines = YEAR_LINES[2027]
    expect(screen.queryByText(lines.rabbit.en)).toBeNull()
    type('1989')
    const others = within(screen.getByRole('region', { name: 'Also at this table' }))
    expect(others.getAllByRole('term').map((one) => one.textContent)).toEqual(['Ox', 'Rabbit'])
    expect(others.getAllByRole('definition').map((one) => one.textContent)).toEqual([
      lines.ox.en,
      lines.rabbit.en,
    ])
    expect(screen.getAllByText(lines.snake.en)).toHaveLength(1)
  })

  it('has nobody else to read about when both are the same animal', async () => {
    await open('rabbit')
    type('1999')
    expect(headline()).toHaveTextContent('You’re the Rabbit.')
    expect(screen.queryByRole('region', { name: 'Also at this table' })).toBeNull()
  })

  it('can ask the next people at a table of his own, and only his animal goes along', async () => {
    const { unmount } = await open('ox-rabbit')
    type('1989')
    expect(screen.getByRole('link', { name: 'Start your own table' })).toHaveAttribute(
      'href',
      '/korean-zodiac/table/snake#me'
    )
    unmount()
    await open('snake', '#me')
    expect(headline()).toHaveTextContent('You’re the Snake.')
    expect(counted.at(-1)).toBe('zodiac.table_made')
    expect(screen.queryByRole('link', { name: 'Start your own table' })).toBeNull()
  })

  it('has a seat at both tables, so the way back does not ask him again', async () => {
    const first = await open('ox-rabbit')
    type('1989')
    first.unmount()
    const second = await open('snake', '#me')
    second.unmount()
    await open('ox-rabbit-snake')
    expect(headline()).toHaveTextContent('You’re the Snake.')
    expect(screen.getByRole('button', { name: 'Send it back' })).toBeInTheDocument()
  })

  it.each(['null', '{"me":"ox"}', '[null,{"me":"cat"},3]', '{'])(
    'is simply asked when the browser hands back nonsense: %s',
    async (nonsense) => {
      window.sessionStorage.setItem('dp-zodiac-seat', nonsense)
      await open('ox')
      expect(headline()).toHaveTextContent('Which one are you?')
      type('1989')
      expect(headline()).toHaveTextContent('You’re the Snake.')
    }
  )

  it('starts a table of his own when all twelve seats are taken', async () => {
    await open(Array.from({ length: 12 }, () => 'ox').join('-'))
    expect(screen.getByText(/^All twelve seats at this table are taken\./)).toBeInTheDocument()
    type('1989')
    expect(window.location.pathname).toBe('/korean-zodiac/table/snake')
    expect(counted.at(-1)).toBe('zodiac.table_made')
  })

  it('is not asked again after a reload, but at another table', async () => {
    const { unmount } = await open('ox')
    type('1989')
    unmount()
    const again = await open('ox-snake')
    expect(headline()).toHaveTextContent('You’re the Snake.')
    expect(screen.getByRole('button', { name: 'Send it back' })).toBeInTheDocument()
    again.unmount()
    await open('pig')
    expect(headline()).toHaveTextContent('Which one are you?')
  })
})

describe('the sender, when her table comes back', () => {
  it('says which animal she is instead of typing her year again', async () => {
    await open('rabbit-snake')
    expect(screen.queryByRole('button', { name: 'I’m the Rabbit' })).toBeNull()
    await press('Already at this table?')
    expect(screen.getAllByRole('button', { name: /^I’m the/ })).toHaveLength(2)
    await press('I’m the Rabbit')
    expect(headline()).toHaveTextContent('You’re the Rabbit.')
    expect(headline()).toHaveFocus()
    expect(window.location.pathname).toBe('/korean-zodiac/table/rabbit-snake')
    expect(screen.queryByRole('button', { name: 'Born in January or February?' })).toBeNull()

    await press('Send it to family or friends')
    expect(share.mock.calls[0][0].text).toBe(
      'We have 2 of the 12 zodiac animals. Which one are you?'
    )
    expect(counted).toEqual(['zodiac.table_opened', 'zodiac.table_sent'])
  })

  it('may type her year all the same: one tap and she sits there once, and nobody new is counted', async () => {
    await open('rabbit-snake')
    type('1987')
    expect(window.location.pathname).toBe('/korean-zodiac/table/rabbit-rabbit-snake')
    expect(counted).toEqual(['zodiac.table_opened'])
    await press('Already at this table?')
    expect(window.location.pathname).toBe('/korean-zodiac/table/rabbit-snake')
    expect(headline()).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Already at this table?' })).toBeNull()
    await press('Send it to family or friends')
    expect(counted).toEqual(['zodiac.table_opened', 'zodiac.table_sent'])
  })

  it('a friend with the same animal counts when he sends it back', async () => {
    await open('rabbit')
    type('1999')
    expect(counted).toEqual(['zodiac.table_opened'])
    await press('Send it back')
    expect(share.mock.calls[0][0].text).toBe('I’m the Rabbit too.')
    expect(counted).toEqual(['zodiac.table_opened', 'zodiac.table_joined', 'zodiac.table_sent'])
  })

  it('nobody has sat at an empty table before', async () => {
    await open()
    expect(screen.queryByRole('button', { name: 'Already at this table?' })).toBeNull()
  })
})

describe('who comes from an animal’s own page', () => {
  it('has a seat already', async () => {
    await open('rabbit', '#me')
    expect(headline()).toHaveTextContent('You’re the Rabbit.')
    expect(window.location.hash).toBe('')
    expect(counted).toEqual(['zodiac.table_made'])
    expect(screen.queryByRole('button', { name: 'Born in January or February?' })).toBeNull()
  })
})

describe('a wrong answer', () => {
  it('born before the zodiac year began: one tap to the animal before', async () => {
    await open('ox')
    type('1987')
    await press('Born in January or February?')
    await press('I’m the Tiger')
    expect(headline()).toHaveTextContent('You’re the Tiger.')
    expect(window.location.pathname).toBe('/korean-zodiac/table/ox-tiger')
    expect(screen.queryByRole('button', { name: 'Born in January or February?' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Send it back' })).toBeInTheDocument()
  })

  it('"Not you?" asks again and takes the old seat away', async () => {
    await open('ox')
    type('1978')
    await press('Not you?')
    expect(field()).toHaveFocus()
    type('1987')
    expect(window.location.pathname).toBe('/korean-zodiac/table/ox-rabbit')
  })

  it.each(['1899', '2027', '9999'])('a year that cannot be: %s', async (year) => {
    await open()
    type(year)
    expect(screen.getByRole('alert')).toHaveTextContent('Type a year from 1900 to 2026.')
    expect(window.location.pathname).toBe(TABLE_PATH)
  })

  it.each([
    ['03/14/1987', '03/14'],
    ['1987-03-14', '19'],
    ['03141987', '031419'],
    ['3 14 1987', '3 14 19'],
  ])('a whole birthday is fine too: %s', async (birthday, halfway) => {
    await open()
    type(halfway)
    expect(headline()).toHaveTextContent('Which animals sit at your table?')
    expect(field()).toHaveValue(halfway)
    expect(screen.queryByRole('alert')).toBeNull()
    type(birthday)
    expect(headline()).toHaveTextContent('You’re the Rabbit.')
    expect(JSON.stringify({ ...window.sessionStorage }) + window.location.href).not.toMatch(
      /1987|03/
    )
  })

  it('two digits are not enough, and letters never arrive', async () => {
    await open()
    type('19a')
    expect(field()).toHaveValue('19')
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.blur(field())
    expect(screen.getByRole('alert')).toHaveTextContent('Type all four digits, like 1988.')
  })
})

describe('more people on one phone', () => {
  it('each year is one more person, and the last one can get up again', async () => {
    await open()
    type('1987')
    await press('Add someone')
    type('1961')
    expect(screen.getByRole('status')).toHaveTextContent('1961 is the Ox.')
    expect(field()).toHaveValue('')
    type('1950')
    expect(window.location.pathname).toBe('/korean-zodiac/table/ox-tiger-rabbit')
    await press('Take back')
    expect(window.location.pathname).toBe('/korean-zodiac/table/ox-rabbit')
    expect(field()).toHaveFocus()

    await press('Send it to family or friends')
    expect(share.mock.calls[0][0].text).toBe(
      'We have 2 of the 12 zodiac animals. Which one are you?'
    )
    await press('Done')
    expect(headline()).toHaveTextContent('You’re the Rabbit.')
    expect(counted.filter((event) => event === 'zodiac.table_made')).toHaveLength(1)
  })
})

it('two people of one animal share its seat, and mine has a sign', async () => {
  await open('ox-rabbit')
  expect(within(table()).queryByText('You')).toBeNull()
  type('1987')
  expect(within(table()).getByText('You')).toBeInTheDocument()
  expect(within(table()).getByText('×2')).toBeInTheDocument()
})

it('no link leads to a fuller table, or a robot could follow millions of them', async () => {
  const { container } = await open('ox-rabbit')
  const tables = () =>
    [...container.querySelectorAll('a')]
      .map((a) => a.getAttribute('href'))
      .filter((href) => href?.startsWith(TABLE_PATH))
  expect(container.querySelectorAll('a').length).toBeGreaterThan(5)
  expect(tables()).toEqual([])
  type('1989')
  expect(tables()).toEqual(['/korean-zodiac/table/snake#me'])
})
