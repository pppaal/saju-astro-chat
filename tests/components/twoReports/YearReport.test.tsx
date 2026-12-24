/** The screens of the bought yearly report, with the three example files that the real tables wrote. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { YearGrid } from '@/components/twoReports/YearGrid'
import { YearReport } from '@/components/twoReports/YearReport'
import { inLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { Answer, VersionId, YearlyReport } from '@/lib/destiny/twoReports/types'
import adult from '../../fixtures/twoReports/year-single-and-with.json'
import noTime from '../../fixtures/twoReports/year-no-birth-time.json'
import teen from '../../fixtures/twoReports/year-under-19.json'

vi.mock('@/lib/destiny/twoReports/sharePicture', async (original) => ({
  ...(await original<typeof import('@/lib/destiny/twoReports/sharePicture')>()),
  drawSharePicture: async () => new Blob(['picture'], { type: 'image/png' }),
}))

const ID = 'ckreport0001'
const show = (
  report: unknown,
  { answer = 'single' as Answer, opens = 'single' as VersionId, locale = 'en' as 'en' | 'ko' } = {}
) => {
  const data = inLanguage(report as YearlyReport, locale)
  render(<YearReport {...{ answer, opens, locale }} report={data} reportId={ID} />)
  // The page keeps "August 3" together; the matchers read every space as the same.
  return JSON.parse(JSON.stringify(data).replaceAll('\u00a0', ' ')) as typeof data
}
const words = () => (document.body.textContent ?? '').replaceAll('\u00a0', ' ')
const headline = () => screen.getByRole('heading', { level: 1 })
const calendarLink = () => screen.getByRole('link', { name: /calendar/i }).getAttribute('href')

const network = vi.fn()
beforeEach(() => {
  vi.stubGlobal('fetch', network)
  vi.stubGlobal('scrollTo', vi.fn())
  URL.createObjectURL = () => 'blob:picture'
  URL.revokeObjectURL = () => {}
})
afterEach(() => {
  expect(network).not.toHaveBeenCalled()
  cleanup()
  vi.unstubAllGlobals()
  document.cookie = 'report-version=; max-age=0'
})

describe('the bought report', () => {
  it('opens with one face, the reason for the day and one main button', () => {
    const { top } = show(adult).versions.single!
    expect(headline()).toHaveTextContent(top.headline)
    expect(words()).toContain(top.why.plain)
    expect(screen.getAllByAltText(top.art.alt)).toHaveLength(1)
    const [first] = screen.getAllByRole('button')
    expect(first).toHaveTextContent(top.button!)
  })

  it('shows twelve months, each with its order, and keeps every reason behind a tap', () => {
    const { months } = show(adult).versions.single!
    expect(months.rows).toHaveLength(12)
    for (const { name, order, detail } of months.rows) {
      const row = screen.getByText(order).closest('details')!
      expect(within(row).getByText(name)).toBeInTheDocument()
      expect(row).not.toHaveAttribute('open')
      expect(row).toHaveTextContent(detail)
    }
    for (const fold of document.querySelectorAll('details')) expect(fold.open).toBe(false)
  })

  it('goes from the day straight to its scene, and lists the other good days there', () => {
    const { scene } = show(adult).versions.single!
    const first = screen.getAllByRole('heading', { level: 2 })[0]
    expect(first.closest('section')).toHaveTextContent(scene!.headline)
    expect(scene!.more).toHaveLength(2)
    for (const { day, line } of scene!.more) {
      expect(first.closest('section')).toHaveTextContent(day)
      expect(first.closest('section')).toHaveTextContent(line)
    }
  })

  it('says what kind of year it is, and keeps the three lines behind a tap: each has its own part', () => {
    const { year } = show(adult).versions.single!
    const part = screen.getByRole('heading', { name: year.headline }).closest('section')!
    expect(year.lines.map(({ name }) => name)).toEqual(['Love', 'Work', 'Money'])
    for (const { name, text } of year.lines)
      expect(within(part).getByText(name).nextElementSibling).toHaveTextContent(text)
    expect(within(part).getByText(year.lines[0].name).closest('details')).not.toHaveAttribute(
      'open'
    )
  })

  it('has one small drawing for each part, and never the first one again', () => {
    const { top, parts } = show(adult).versions.single!
    const drawn = parts.flatMap(({ art }) => (art ? [art.alt] : []))
    expect(drawn).toEqual([
      'A letter and a pen on a desk.',
      'A purse and a pile of coins.',
      'An alarm clock next to a pile of paper.',
      'A phone with a new message, next to a cup.',
    ])
    for (const alt of drawn) expect(screen.getAllByAltText(alt)).toHaveLength(1)
    expect(drawn).not.toContain(top.art.alt)
  })

  it('marks the stretches behind the days on the year page, and says each one in words', () => {
    const { calendar } = show(adult).versions.single!
    const [{ title: named }] = calendar.days
    const list = within(screen.getByText(calendar.title).closest('section')!)
      .getAllByText(named)[0]
      .closest('ul')!
    const grid = list.nextElementSibling!
    for (const title of new Set([...calendar.days, ...calendar.marks].map((x) => x.title)))
      expect(within(list).getAllByText(title)).toHaveLength(1)
    for (const { tone, from } of calendar.marks) {
      const month = grid.children[Number(from.slice(5, 7)) - 1]
      const day = within(month as HTMLElement).getByText(String(Number(from.slice(8))))
      expect(day.dataset.in).toContain(tone)
    }
    // Seven letters over each month, Sunday first: January 1, 2027 is a Friday.
    const january = grid.children[0].children[1]
    expect(january.textContent).toMatch(/^SMTWTFS1/)
    expect((january.children[7] as HTMLElement).style.gridColumnStart).toBe('6')
  })

  it('gives a single day its own colour, also in the middle of a stretch that began earlier', () => {
    const page = inLanguage((adult as unknown as YearlyReport).versions.single!, 'en').calendar
    const [first] = page.days
    const days = [
      { ...first, date: '2027-08-07', to: '2027-09-06', tone: 'ask' as const, title: 'Ask' },
      { ...first, date: '2027-09-02', to: null, tone: 'meet' as const, title: 'Meet' },
    ]
    const { container } = render(<YearGrid page={{ ...page, days }} year={2027} locale="en" />)
    const toneOf = (month: number, day: number) =>
      [...container.querySelectorAll('ul + div > div')[month - 1].querySelectorAll('span')][day - 1]
        .dataset.tone
    expect([toneOf(9, 1), toneOf(9, 2), toneOf(9, 3), toneOf(9, 7)]).toEqual([
      'ask',
      'meet',
      'ask',
      undefined,
    ])
  })

  it('tells apart the days that share a colour, and says in the list which day is which', () => {
    const page = inLanguage((adult as unknown as YearlyReport).versions.single!, 'en').calendar
    const [first] = page.days
    const day = { ...first, tone: 'ask' as const, to: null }
    const days = [
      { ...day, date: '2027-03-05', to: '2027-04-03', title: 'Good days to ask' },
      { ...day, date: '2027-03-09', title: 'Ask at work', kind: 'work' as const },
      { ...day, date: '2027-03-11', title: 'Money papers', kind: 'money' as const },
      { ...day, date: '2027-09-14', title: 'A talk that matters', kind: 'talk' as const },
    ]
    const { container } = render(<YearGrid page={{ ...page, days }} year={2027} locale="en" />)
    const march = container.querySelectorAll('ul + div > div')[2].querySelectorAll('span')
    expect([4, 8, 10].map((at) => march[at].dataset.day)).toEqual([undefined, 'work', 'money'])
    const line = (title: string) => within(container).getByText(title).closest('li')!
    for (const [title, kind, date] of [
      ['Ask at work', 'work', 'March 9'],
      ['Money papers', 'money', 'March 11'],
      ['A talk that matters', 'talk', 'September 14'],
    ]) {
      expect(line(title).querySelector('i')!.dataset.day).toBe(kind)
      // On the screen as well: the month alone does not name the day.
      const shown = line(title).querySelector('[data-shown]')!
      expect(shown.textContent!.replaceAll('\u00a0', ' ')).toBe(date)
    }
    // A stretch is seen in the months; its dates are for a screen reader and for paper.
    expect(line('Good days to ask').querySelector('[data-shown]')).toBeNull()
  })

  it('ends with one fold for all doubts', () => {
    const { sure } = show(adult).versions.single!
    const fold = screen.getByText(sure.title).closest('details')!
    for (const { items } of sure.groups)
      for (const item of items) expect(fold).toHaveTextContent(item)
  })

  it('switches to the other version without a server, and remembers it', () => {
    const { single, with: both } = show(adult).versions
    expect(calendarLink()).toBe(`/api/year-report/${ID}/ics?ref=all&for=single`)
    fireEvent.click(screen.getByRole('button', { name: single!.top.otherVersion!.button }))
    expect(headline()).toHaveTextContent(both!.top.headline)
    expect(headline()).toHaveFocus()
    expect(calendarLink()).toBe(`/api/year-report/${ID}/ics?ref=all&for=with`)
    fireEvent.click(screen.getByRole('button', { name: both!.top.otherVersion!.button }))
    expect(headline()).toHaveTextContent(single!.top.headline)
  })

  it('offers the other version right after the first screen when nothing was said', () => {
    const button = show(adult, { answer: 'unsaid' }).versions.single!.top.otherVersion!.button
    const offer = screen.getByRole('button', { name: button })
    const scene = screen.getAllByRole('heading', { level: 2 })[0]
    expect(offer.compareDocumentPosition(scene)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('without a birth time: a thing instead of a face, and why', () => {
    const { top } = show(noTime).versions.single!
    expect(top.art.kind).toBe('thing')
    expect(words()).toContain('A face needs a birth time')
  })

  it('without a birth time: the version for two draws no face, and still says what is missing', () => {
    const { top } = show(noTime, { answer: 'with', opens: 'with' }).versions.with!
    expect(top.artNote).toBeNull()
    expect(words()).toContain('Made without a birth time.')
  })

  it('under 19: one version, nothing about love, no picture for a friend', () => {
    show(teen, { opens: 'young' })
    expect(screen.queryByRole('button', { name: /friend|version|that one/i })).toBeNull()
    expect(words()).not.toMatch(/\b(partner|dating|date with|kiss|marry|marriage|lover)\b/i)
  })

  it.each([
    ['single', adult, 'single'],
    ['with someone', adult, 'with'],
    ['no birth time', noTime, 'single'],
    ['under 19', teen, 'young'],
  ] as const)('%s: English has no Korean letter, Korean is complete', (_, report, opens) => {
    show(report, { opens })
    expect(words()).not.toMatch(/[가-힣]/)
    expect(words()).not.toMatch(/undefined|null|NaN|\[object/)
    cleanup()
    show(report, { opens, locale: 'ko' })
    expect(words()).toMatch(/[가-힣]/)
    // Whole English sentences would be left-overs.
    expect(words()).not.toMatch(/\b(the|you|and|with|your)\b/i)
  })
})

describe('the picture for a friend', () => {
  it('shows what goes out, and none of it says whose it is', async () => {
    const { top, share } = show(adult).versions.single!
    fireEvent.click(screen.getByRole('button', { name: top.button! }))
    // The window is loaded when it is first opened, which takes longer on a busy computer.
    const box = await screen.findByRole('dialog', {}, { timeout: 10_000 })
    await within(box).findByAltText(`${share!.art.alt} ${share!.line}`)
    expect(box).toHaveTextContent('No name, no birthday and no date on it.')
    const outgoing = `${share!.line} ${share!.message}`
    expect(outgoing).not.toMatch(
      /January|February|March|April|May|June|July|August|September|October|November|December/
    )
    expect(outgoing.replace('2027', '')).not.toMatch(/\d/)
    expect(box).toHaveTextContent('/2027')
    expect(box).not.toHaveTextContent(ID)
  })
})
