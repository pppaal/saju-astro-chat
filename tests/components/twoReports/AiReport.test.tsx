/** The bought report with the text of the AI in it, and the screen before it is written. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { aiText } from '@/components/twoReports/aiText'
import { WaitingReport } from '@/components/twoReports/WaitingReport'
import { YearReport } from '@/components/twoReports/YearReport'
import { withTableMonths } from '@/lib/destiny/twoReports/ai/tableMonths'
import type { StoredAi } from '@/lib/destiny/twoReports/ai/types'
import { inLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { Answer, VersionId, YearlyReport } from '@/lib/destiny/twoReports/types'
import adult from '../../fixtures/twoReports/year-single-and-with.json'
import noTime from '../../fixtures/twoReports/year-no-birth-time.json'
import { aiSample } from './aiSample'

const ID = 'ckreport0001'
const ADULT = adult as unknown as YearlyReport
const NO_TIME = noTime as unknown as YearlyReport

interface Shown {
  report?: YearlyReport
  ai?: StoredAi | null
  answer?: Answer
  opens?: VersionId
  locale?: 'en' | 'ko'
}
const show = ({
  report = ADULT,
  ai,
  answer = 'single',
  opens = 'single',
  locale = 'en',
}: Shown = {}) =>
  render(
    <YearReport
      report={inLanguage(report, locale)}
      ai={ai === null ? null : aiText(ai ?? aiSample(), locale)}
      {...{ answer, opens, locale }}
      reportId={ID}
    />
  )
const words = () => (document.body.textContent ?? '').replaceAll('\u00a0', ' ')
const h1 = () => screen.getByRole('heading', { level: 1 })
const h2 = () => screen.getAllByRole('heading', { level: 2 }).map((x) => x.textContent)
const BY_AI = 'The dates are calculated. The text was written by an AI.'
const NO_BIRTH_TIME = 'Made without a birth time.'
const CALL = '1-800-799-7233'

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
  vi.stubGlobal('print', vi.fn())
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.cookie = 'report-version=; max-age=0'
})

describe('the text of the AI', () => {
  it('stands in its own order: title, opening, dates, parts, months, the end, the year', () => {
    show()
    const { text } = aiSample()
    expect(h1()).toHaveTextContent(text.title)
    expect(h1().nextElementSibling).toHaveTextContent(text.opening[0])
    expect(h2()).toEqual([
      'Six dates to keep',
      'The talk, and the turn',
      'From feeling to paper',
      'The twelve months',
      'What is sure and what is not',
      ADULT.versions.single!.calendar.title.en,
    ])
  })

  it('lists the dates, each over its line, also a line without a date', () => {
    show()
    const rows = within(screen.getByText('Six dates to keep').closest('section')!).getAllByRole(
      'listitem'
    )
    expect(rows).toHaveLength(3)
    expect(within(rows[0]).getByText('March 16').tagName).toBe('STRONG')
    expect(rows[0]).toHaveTextContent('the day to ask at work.')
    expect(rows[2]).toHaveTextContent(/^Everything else can wait\.$/)
  })

  it('sets apart what the reader can say, and only that', () => {
    show()
    const said = screen.getByText('“I need to tell you something, and I’m not angry.”')
    expect(said.tagName).toBe('P')
    expect(said).not.toHaveTextContent('weeknight')
    expect(screen.getByText('Your neighbor says “go,” and you go.')).toBeInTheDocument()
  })

  it('opens a month on a tap: the order of the tables outside, the text inside', () => {
    show()
    const { rows } = ADULT.versions.single!.months
    rows.forEach(({ name, order }, at) => {
      const month = screen.getByText(inLanguage(order, 'en').replaceAll('\u00a0', ' '))
      const fold = month.closest('details')!
      expect(fold).not.toHaveAttribute('open')
      expect(within(fold).getByText(name.en)).toBeInTheDocument()
      if (at) expect(fold).toHaveTextContent(aiSample().text.months.rows[at].text)
    })
    expect(screen.getByText('“I would like to talk on Sunday.”').closest('details')).not.toBeNull()
  })

  it('says the order once in a month that comes from the tables', () => {
    const table = ADULT.versions.single!
    const ai = aiSample()
    show({ ai: { ...ai, text: withTableMonths(ai.text, [4], table, 'en'), tableMonths: [4] } })
    const { order, detail } = inLanguage(table.months.rows[3], 'en')
    const fold = screen.getByText(order.replaceAll('\u00a0', ' ')).closest('details')!
    expect((fold.textContent ?? '').split(order)).toHaveLength(2)
    expect(fold).toHaveTextContent(detail.replaceAll('\u00a0', ' '))
  })

  it('has no text of the tables beside its own', () => {
    show()
    const { scene, parts, year, months } = ADULT.versions.single!
    for (const { headline } of parts) expect(words()).not.toContain(headline.en)
    for (const said of [scene!.headline, year.headline, months.title, months.rows[1].detail])
      expect(words()).not.toContain(said.en)
  })

  it('draws the first picture and one that belongs to no part', () => {
    show()
    const drawn = screen.getAllByRole('img').map((x) => x.getAttribute('alt'))
    expect(drawn).toEqual([ADULT.versions.single!.top.art.alt.en, 'A letter and a pen on a desk.'])
  })

  it('marks the days only this text names on the year, and names them in the list', () => {
    show()
    const page = screen.getByText(ADULT.versions.single!.calendar.title.en).closest('section')!
    expect(within(page).getByText('Ask at work')).toBeInTheDocument()
    cleanup()
    show({ ai: null })
    expect(screen.queryByText('Ask at work')).toBeNull()
  })

  it('goes to the other version and back; that one is the text of the tables', () => {
    show()
    const { single, with: both } = ADULT.versions
    fireEvent.click(screen.getByRole('button', { name: single!.top.otherVersion!.button.en }))
    expect(h1()).toHaveTextContent(inLanguage(both!.top.headline, 'en').replace('\u00a0', ' '))
    expect(h1()).toHaveFocus()
    expect(words()).not.toContain(BY_AI)
    fireEvent.click(screen.getByRole('button', { name: both!.top.otherVersion!.button.en }))
    expect(h1()).toHaveTextContent(aiSample().text.title)
    expect(words()).toContain(BY_AI)
  })

  it('opens every month before it is printed, also from the menu of the browser', () => {
    show()
    const folds = [...document.querySelectorAll('details')]
    expect(folds).toHaveLength(12)
    window.dispatchEvent(new Event('beforeprint'))
    expect(folds.every(({ open }) => open)).toBe(true)
  })

  it('is complete in Korean, with no English left', () => {
    show({ ai: aiSample({ lang: 'ko' }), locale: 'ko', answer: 'with' })
    expect(h1()).toHaveTextContent('딴짓이 길이 되는 해')
    expect(screen.getByText('“앞으로는 제 역할로 정해 주시면 좋겠어요.”')).toBeInTheDocument()
    expect(words()).toContain('날짜는 계산한 거예요. 글은 AI가 썼어요.')
    expect(words()).toContain('집에서 무섭다면 1366')
    expect(words()).not.toMatch(/\b(the|you|and|with|your)\b/i)
    expect(words()).not.toMatch(/undefined|null|NaN|\[object/)
  })
})

describe('the lines that code prints', () => {
  const both = aiSample({ version: 'with' })
  it.each<[string, Shown, { ai: boolean; time: boolean; help: boolean }]>([
    ['single', {}, { ai: true, time: false, help: false }],
    ['did not say', { answer: 'unsaid' }, { ai: true, time: false, help: false }],
    [
      'with someone',
      { answer: 'with', opens: 'with', ai: both },
      { ai: true, time: false, help: true },
    ],
    [
      'with someone, tables',
      { answer: 'with', opens: 'with', ai: null },
      { ai: false, time: false, help: true },
    ],
    [
      'with someone who opened the other text',
      { answer: 'with', ai: null },
      { ai: false, time: false, help: true },
    ],
    ['single, tables', { ai: null }, { ai: false, time: false, help: false }],
    ['no birth time', { report: NO_TIME }, { ai: true, time: true, help: false }],
    [
      'no birth time, with someone',
      { report: NO_TIME, answer: 'with', opens: 'with', ai: both },
      { ai: true, time: true, help: true },
    ],
  ])('%s', (_, shown, lines) => {
    show(shown)
    expect(words().includes(BY_AI)).toBe(lines.ai)
    expect(words().includes(NO_BIRTH_TIME)).toBe(lines.time)
    expect(words().includes(`Afraid at home? ${CALL}`)).toBe(lines.help)
    if (lines.help)
      expect(screen.getByRole('link', { name: CALL })).toHaveAttribute('href', 'tel:18007997233')
    // On paper as well: neither line stands in the part that stays off the sheet.
    for (const line of [BY_AI, CALL])
      expect(screen.queryByText(line)?.closest('[data-print-hide]') ?? null).toBeNull()
  })

  it('says it right under the opening', () => {
    show({ report: NO_TIME })
    const note = screen.getByText(new RegExp(NO_BIRTH_TIME))
    expect(note.previousElementSibling).toHaveTextContent(aiSample().text.opening[0])
  })
})

describe('while it is written', () => {
  const { label, headline, art } = ADULT.versions.single!.top
  it('shows what is known at once: the drawing, the best day, and how long it takes', () => {
    render(<WaitingReport top={inLanguage({ label, headline, art }, 'en')} locale="en" />)
    expect(screen.getByAltText(art.alt.en)).toBeInTheDocument()
    expect(words()).toContain('Your 2027')
    expect(h1()).toHaveTextContent('Look for this face on August 3.')
    expect(screen.getByRole('status')).toHaveTextContent(
      'Your report is being written. Usually about a minute.'
    )
    expect(words()).toContain('your credits go back automatically')
  })

  it('waits without them as well, in both languages', () => {
    render(<WaitingReport top={null} locale="ko" />)
    expect(h1()).toHaveTextContent('나의 2027년')
    expect(screen.getByRole('status')).toHaveTextContent(
      '리포트를 쓰는 중이에요. 보통 1분쯤 걸려요.'
    )
    expect(words()).not.toMatch(/\b(the|you|your)\b/i)
  })
})
