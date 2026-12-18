/**
 * "Your 2027 Calendar" 화면(보관된 v3 리포트)과 /2027 무료 미리보기의 렌더 계약.
 * 고정 엔진 출력(tests/fixtures/yearReport/A.json) + 손으로 쓴 글(A.writer.en.json).
 * - 시안 순서의 섹션들이 다 그려진다.
 * - "지금" 카드는 주입한 now 로 고른다(구간 안 / 해 전 / 해 끝).
 * - 날 시트: 열기 → Esc · 닫기 버튼으로 닫힘, 포커스가 연 버튼으로 돌아감, "Why this day?" 접힘.
 * - 달 칩으로 달을 바꾸고, 이전/다음 달 버튼이 움직인다.
 * - 전부 받기(.ics)는 Blob 하나로 — 생일 없이.
 * - 미리보기는 첫 구간만 글과 함께, 잠긴 달력, pay 슬롯.
 */

import React from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import YearCalendarReport from '@/components/yearReport/YearCalendarReport'
import YearPreview from '@/components/yearReport/YearPreview'
import { buildYearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { buildYearCalendarView, buildYearPreviewView } from '@/lib/destiny/yearReport/calendarView'
import type { YearCalendarText } from '@/lib/destiny/yearReport/reportSchema'

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

const NOW = new Date('2027-01-20T17:00:00Z')
const fx = (n: string) =>
  JSON.parse(readFileSync(join(__dirname, '../../fixtures/yearReport', n), 'utf-8'))
const A = fx('A.json')
const TEXT = fx('A.writer.en.json') as YearCalendarText
const CAL = buildYearCalendar(A.cross, A.facts, A.cross.datesTz, NOW)
const VIEW = buildYearCalendarView({ calendar: CAL, text: TEXT, lang: 'en', uidBase: 'ckrep0001' })
const TZ = CAL.tz

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function renderReport(now = new Date('2027-07-15T17:00:00Z')) {
  return render(<YearCalendarReport view={VIEW} tz={TZ} serverToday="2027-07-15" now={now} />)
}

describe('YearCalendarReport', () => {
  it('draws every section of the approved design, in order', () => {
    const { container } = renderReport()
    const root = screen.getByTestId('year-calendar')
    expect(within(root).getByRole('heading', { level: 1 }).textContent).toContain('work')
    const ids = Array.from(container.querySelectorAll('section[id], article[id]')).map((e) => e.id)
    const want = [
      'yr-wall',
      'yr-stretches',
      'yr-cv1',
      'yr-yourcall',
      'yr-dates',
      'yr-months',
      'yr-you',
      'yr-addall',
    ]
    const at = want.map((id) => ids.indexOf(id))
    for (const [i, id] of want.entries()) expect(at[i], id).toBeGreaterThanOrEqual(0)
    expect([...at].sort((a, b) => a - b)).toEqual(at)
    for (const s of VIEW.stretches) expect(screen.getAllByText(s.title).length).toBeGreaterThan(0)
    expect(screen.getByRole('heading', { name: 'Circle these 3 dates' })).toBeTruthy()
    // 본문에 한글 없음(작은 태그 · 인장 · 범례만).
    const main = container.querySelector('main')!
    const big = Array.from(main.querySelectorAll('h1, h2, h3, p')).map((e) => e.textContent ?? '')
    for (const t of big) expect(t, t).not.toMatch(/[가-힣]/)
  })

  it('the “now” card comes right under the headline, before the 3 sentences (first phone screen)', () => {
    renderReport()
    const card = screen.getByTestId('yr-nextup')
    const h1 = screen.getByRole('heading', { level: 1 })
    const three = screen.getByRole('heading', { name: /Your year in 3 sentences/ })
    expect(h1.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(card.compareDocumentPosition(three) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('“now” card: inside a stretch → what kind, until when, and what to do; then the next marked day', () => {
    renderReport(new Date('2027-07-15T17:00:00Z'))
    const card = screen.getByTestId('yr-nextup')
    const cv4 = VIEW.stretches.find((s) => s.ref === 'cv4')!
    expect(card.textContent).toContain(cv4.pillShort)
    expect(card.textContent).toContain('Your work, in full view')
    expect(card.textContent).toContain('Now, until Aug 6')
    // 첫 화면에서 바로 "뭘 하면 되나" — 구간 카드의 굵은 do 와 같은 글. 이유는 카드의 Why 에.
    expect(cv4.do.length).toBeGreaterThan(0)
    expect(card.textContent).toContain(cv4.do)
    expect(card.textContent).toContain(VIEW.days.kd10.title)
  })

  it('“now” card: before the year → the first stretch (starts …, what to do) + next up; after the year → complete', () => {
    renderReport(NOW)
    let card = screen.getByTestId('yr-nextup')
    expect(card.textContent).toContain('Next stretch, starts Feb 3')
    expect(card.textContent).toContain(VIEW.stretches[0].do)
    expect(card.textContent).toContain('Next up')
    // 다가오는 날은 남은 때 + 시각만 — 그 날의 한 줄('… tonight')은 그날 읽는 글이다.
    expect(card.textContent).toContain(`In 2 weeks · ${VIEW.days.kd01.timeLabel}`)
    expect(card.textContent).not.toContain(VIEW.days.kd01.line)
    cleanup()
    renderReport(new Date('2028-03-01T17:00:00Z'))
    card = screen.getByTestId('yr-nextup')
    expect(card.textContent).toMatch(/year is complete/)
  })

  it('day sheet opens from a date, closes with Esc and the close button, and returns focus', () => {
    renderReport()
    const dates = document.getElementById('yr-dates')!
    const why = within(dates).getAllByRole('button', { name: 'Why this day?' })[0]
    why.focus()
    fireEvent.click(why)
    const dialog = screen.getByRole('dialog')
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    // 스크롤 잠금은 실제로 스크롤하는 <html> — body 를 잠그면(html · body height 100%) 뒤 페이지가 맨 위로 튄다.
    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(document.body.style.overflow).toBe('')
    expect(within(dialog).getByRole('heading').textContent).toBe(VIEW.days.kd04.title)
    expect(dialog.textContent).toContain('Saturday, February 13')
    expect(dialog.textContent).toContain(VIEW.days.kd04.whySaju)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(why)
    expect(document.documentElement.style.overflow).toBe('')

    fireEvent.click(why)
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('month chips switch the month; previous/next move one month', () => {
    renderReport()
    const tabs = screen.getByRole('tablist', { name: 'Months' })
    const jul = within(tabs).getByRole('tab', { name: 'Jul' })
    expect(jul.getAttribute('aria-selected')).toBe('true')
    fireEvent.click(within(tabs).getByRole('tab', { name: 'Feb' }))
    expect(screen.getByRole('tabpanel').getAttribute('aria-label')).toBe('February 2027')
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('tabpanel').getAttribute('aria-label')).toBe('March 2027')
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByRole('tabpanel').getAttribute('aria-label')).toBe('January 2027')
  })

  it('“Download all dates” makes one .ics with every stretch and every day but the birthday', async () => {
    const blobs: Blob[] = []
    const create = vi.fn((b: Blob) => {
      blobs.push(b)
      return 'blob:x'
    })
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    renderReport()
    fireEvent.click(screen.getByRole('button', { name: /Download all dates/ }))
    expect(click).toHaveBeenCalledTimes(1)
    const ics = await blobs[0].text()
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(VIEW.files.all.length)
    const birthday = Object.values(VIEW.days).find((d) => d.kind === 'birthday')
    if (birthday) expect(ics).not.toContain(birthday.date.replace(/-/g, ''))
    expect(ics).toContain('UID:ckrep0001-kd04-2027@destinypal.com')
  })

  it('a stored report links every .ics button to the owner-only route (Google stays a template link)', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(
      <YearCalendarReport
        view={VIEW}
        reportId="ckrep0001"
        tz={TZ}
        serverToday="2027-07-15"
        now={new Date('2027-07-15T17:00:00Z')}
      />
    )
    const base = '/api/year-report/ckrep0001/ics?ref='
    const all = screen.getByRole('link', { name: /Download all dates/ })
    expect(all.getAttribute('href')).toBe(`${base}all`)
    expect(screen.queryByRole('button', { name: /Download all dates/ })).toBeNull()

    const s = VIEW.stretches[0]
    const card = document.getElementById(s.anchor)!
    expect(within(card).getByRole('link', { name: 'Apple / Outlook' }).getAttribute('href')).toBe(
      `${base}${s.ref}`
    )
    const google = within(card).getByRole('link', { name: 'Google' }).getAttribute('href')!
    expect(google.startsWith('https://calendar.google.com/calendar/render?')).toBe(true)

    const dates = document.getElementById('yr-dates')!
    const hrefs = within(dates)
      .getAllByRole('link', { name: 'Apple / Outlook' })
      .map((a) => a.getAttribute('href'))
    expect(hrefs).toEqual(VIEW.top3.map((t) => `${base}${t.ref}`))

    fireEvent.click(within(dates).getAllByRole('button', { name: 'Why this day?' })[0])
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).getByRole('link', { name: 'Apple / Outlook' }).getAttribute('href')).toBe(
      `${base}${VIEW.top3[0].ref}`
    )
    // 링크라서 기기에서 파일을 만들지 않는다.
    expect(click).not.toHaveBeenCalled()
  })
})

describe('YearPreview (/2027)', () => {
  const PV = buildYearPreviewView(CAL, 'en')

  it('new year in the viewer’s time first, then the first key weeks, the bar caption in small text, a locked calendar and the pay slot', () => {
    render(
      <YearPreview
        view={PV}
        tz={TZ}
        serverToday="2027-01-20"
        pay={<div data-testid="pay-slot">pay</div>}
      />
    )
    const root = screen.getByTestId('year-preview')
    // 첫 화면(성장 계획 #6): 큰 글은 내 시간의 사주 새해, 막대 밑 작은 글은 막대의 뜻만.
    const h1 = within(root).getByRole('heading', { level: 1 }).textContent
    expect(h1).toBe('Wed, Feb 3, 7:46\u00a0PM your time')
    expect(h1).not.toContain('times')
    // 막대 설명은 뜻만 — 개수 없이(리뷰 F3).
    expect(screen.getByTestId('year-preview-count').textContent).toBe(PV.lead.stripNote)
    expect(screen.getByTestId('year-preview-count').textContent).not.toMatch(/\d/)
    // 입춘은 한 문장, 한국 날짜 · 음력설 · 설날은 2월 카드에(리뷰 F2).
    expect(screen.getByTestId('year-preview-ipchun').textContent).toBe(
      'Not Jan 1. Korean saju turns the year at Ipchun, the first day of spring.'
    )
    expect(screen.getByTestId('year-preview-febnote').textContent).toBe(PV.newYear.febNote)
    expect(screen.getByTestId('year-preview-febnote').textContent).toMatch(
      /already Feb 4 in Korea\. Lunar New Year is a different holiday: Feb 6, or Feb 7 in Korea, where it’s called Seollal\.$/
    )
    expect(screen.getByRole('article', { name: PV.lead.firstWeeks! })).toBeTruthy()
    expect(root.textContent).toContain('Wednesday, Feb 3')
    expect(root.textContent).toContain('7:46\u00a0PM')
    expect(screen.getAllByText(PV.first!.title).length).toBeGreaterThan(0)
    expect(screen.getByRole('region', { name: 'Locked calendar' })).toBeTruthy()
    expect(screen.getByTestId('pay-slot')).toBeTruthy()
    // 잠긴 구간의 글은 없다.
    for (const s of VIEW.stretches.slice(1)) expect(root.textContent).not.toContain(s.title)
    // 미리보기엔 리포트가 없다 — 첫 구간의 .ics 는 기기에서 만든다(서버 라우트 링크 없음).
    expect(within(root).getByRole('button', { name: 'Apple / Outlook' })).toBeTruthy()
    expect(root.innerHTML).not.toContain('/api/year-report/')
    // 무료 첫 몇 주의 세 줄은 열린 채로(접기 없이) 보인다.
    const cross = screen.getByTestId('year-preview-cross')
    expect(cross.closest('details')).toBeNull()
    expect(cross.textContent).toContain(
      `Same part of life: ${PV.cross!.area}, ${PV.first!.rangeLabel}`
    )
    // 나의 그림(이름표)은 첫 화면 밖 — 구매 칸 뒤에.
    const sig = screen.getByText(PV.signature.label)
    expect(
      screen.getByTestId('pay-slot').compareDocumentPosition(sig) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    // 영어 무료 미리보기에는 'stretch' 가 없다(성장 계획 #6).
    expect(root.textContent).not.toMatch(/stretch/i)
  })
})
