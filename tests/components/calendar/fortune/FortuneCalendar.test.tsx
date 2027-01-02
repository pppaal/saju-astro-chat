/**
 * 쉬운 달력 화면(FortuneCalendar) — 압축 달력(K1r2r3)의 모양 · 동작을 잠근다.
 *
 *  - 머리: 내 달력은 'Your chart' + 출생 줄, 예시는 'Example: a sample birthday' + 'Make yours'(owner T5).
 *  - 오늘 카드(휴대폰): 버튼 하나(화살표 하나, owner T4) — 이름 · 한 줄 · 'Why:'. 형제 'Next good day'.
 *  - 그리드: 일요일부터, 1일 앞 빈칸 = firstDow, 오늘 aria-current, 지난 날 표시(표시는 남긴다).
 *    data-k 는 엔진 종류, data-mark 는 그려지는 표시(mixed · ordinary 는 빈칸). 별은 month.best 에만.
 *    열쇠 줄은 한 줄 4 항목, 개수 없음. 칸에는 숫자 · 표시만(공휴일 · 달은 읽기 이름 · 시트로).
 *  - 휴대폰: 날짜 → 바텀 시트(dialog), 닫기 버튼에 포커스, Escape · 배경으로 닫고 누른 칸으로 포커스.
 *  - 넓은 화면(≥960px): 시트 없이 왼쪽 패널이 그 날을 보인다(꼬리: Next good day · Back to today).
 *  - 닫힌 시트: 회색 줄 → 한 줄 → 'Why:' → Good for · Try not to 첫 줄 → Share this day(내 달력) → 접힘
 *    'More about this day'(owner T3). 접힘 안: Also 목록 → Reasons in detail → Hours and dates → Tip →
 *    넣기 · 묻기 → 약속 아님 → 달력이 정하는 방식.
 *  - 'agree' · 'both bring up' 같은 말은 화면에 없다. 'today' → 'that day'.
 *  - 달 줄(내 달력만): Share my {Month} · Add {Month}'s good days. 예시 달엔 없다. 좋은 날이 남지 않은 달
 *    끝에는 다음 달 것.
 *  - 꼬리: 닫힌 'How this calendar works' 접힘(설명 · 시계 줄 · Change · 큰 그림) + 2027 링크 한 줄.
 *  - 다른 달은 /api/calendar/month 로(override 쿼리 포함), 실패하면 안내.
 *  - 퍼널 이벤트엔 이름만(출생 정보 · 날짜 없음).
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within, act, waitFor, cleanup } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import FortuneCalendar from '@/components/calendar/fortune/FortuneCalendar'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'
import { MonthTitle } from '@/components/calendar/fortune/MonthTitle'
import { drawnState } from '@/components/calendar/fortune/calendarView'
import { ui } from '@/lib/calendar-engine/plain/plainWords'
import { KEY, makeLaViewerModel, makeModel, makeMonth } from './fixture'
import { resetFunnelOnceForTests } from '@/lib/metrics/funnelOnce'
import { trackFunnelEvent } from '@/lib/metrics/trackFunnelEvent'

const trackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))
vi.mock('@/lib/metrics/trackFunnelEvent', () => ({ trackFunnelEvent: vi.fn() }))

// 하루 기준 — 새로 받기(router.refresh)와 기기 존(Intl)을 테스트가 정한다.
const refresh = vi.fn()
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
}))
let deviceTz: string | null = 'Asia/Seoul'
vi.mock('@/lib/datetime/dayBasisShared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/datetime/dayBasisShared')>()),
  deviceTimeZone: () => deviceTz,
}))

function clearDayBasisState() {
  for (const name of ['dp_tz', 'dp_basis']) document.cookie = `${name}=; Max-Age=0; Path=/`
  try {
    window.sessionStorage.clear()
  } catch {
    // jsdom 은 늘 있다
  }
}
const cookieOf = (name: string) =>
  document.cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${name}=`))
    ?.slice(name.length + 1) ?? null

function setDesktop(desktop: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn((q: string) => ({
      matches: desktop && q.includes('min-width: 960px'),
      media: q,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      onchange: null,
      dispatchEvent: vi.fn(),
    })),
  })
}

const cell = (iso: string) => document.querySelector<HTMLButtonElement>(`[data-iso="${iso}"]`)!
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]')!
const panel = () => document.querySelector<HTMLElement>(`aside.${styles.panel}`)!
const todayCard = () => screen.getByRole('region', { name: 'Today' })
const monthCard = () => document.querySelector<HTMLElement>('section[aria-labelledby="fc-mtitle"]')!

/** jsdom Blob → 글(Blob.text 가 없으면 FileReader). */
function readBlob(b: Blob): Promise<string> {
  if (typeof b.text === 'function') return b.text()
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsText(b)
  })
}

async function flushFrames() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 30))
  })
}

beforeEach(() => {
  // .ics 테스트의 a.click() 은 happy-dom 을 'blob:x' 로 옮긴다 — 그 뒤에는 쿠키가 없다. 되돌린다.
  if (location.protocol !== 'http:') {
    ;(window as unknown as { happyDOM: { setURL: (u: string) => void } }).happyDOM.setURL(
      'http://localhost:3000/'
    )
  }
  trackFunnel.mockClear()
  refresh.mockClear()
  deviceTz = 'Asia/Seoul'
  clearDayBasisState()
  // The open day stands in the browser's history: every test starts on a page of its own.
  window.history.replaceState(null, '')
  setDesktop(false)
  ;(useSession as ReturnType<typeof vi.fn>).mockReturnValue({
    status: 'unauthenticated',
    data: null,
    update: vi.fn(),
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
})

describe('month grid', () => {
  it('uses real CSS module class names (so class assertions below mean something)', () => {
    for (const k of [
      'isPast',
      'isSel',
      'isToday',
      'selQuiet',
      'sheetOn',
      'panel',
      'scrim',
      'mhead',
      'yr',
      'mGood',
      'mBest',
      'mEasy',
      'wd',
      'col',
      'main',
      'chev',
      'more',
      'grade',
      'pfoot',
      'fold',
      'monthActions',
      'root',
    ]) {
      expect(typeof (styles as Record<string, string>)[k], k).toBe('string')
      expect((styles as Record<string, string>)[k].length, k).toBeGreaterThan(0)
    }
  })

  it('titles the month in two pieces and lists Sunday-first one-letter weekday heads', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).toBe('December 2026')
    expect(h1.querySelectorAll('span')).toHaveLength(2)
    const heads = [...document.querySelectorAll<HTMLElement>(`.${styles.wd}`)]
    expect(heads.map((s) => s.textContent)).toEqual(['S', 'M', 'T', 'W', 'T', 'F', 'S'])
    expect(heads.every((h) => h.getAttribute('aria-hidden') === 'true')).toBe(true)
  })

  it('puts firstDow blanks before day 1 and one button per day', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const grid = screen.getByRole('group', { name: 'December 2026' })
    const kids = [...grid.children].filter((k) => !k.classList.contains(styles.wd))
    expect(kids.slice(0, 2).every((k) => k.getAttribute('aria-hidden') === 'true')).toBe(true) // Tue
    expect(kids[2].getAttribute('data-iso')).toBe('2026-12-01')
    expect(grid.querySelectorAll('button[data-iso]')).toHaveLength(31)
    expect(grid.getAttribute('data-rows')).toBe('5')
  })

  it('marks today, past days and the selected day', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(cell('2026-12-11').getAttribute('aria-current')).toBe('date')
    expect(cell('2026-12-11').className).toContain(styles.isToday)
    expect(cell('2026-12-12').getAttribute('aria-current')).toBeNull()
    expect(cell('2026-12-10').className).toContain(styles.isPast)
    expect(cell('2026-12-12').className).not.toContain(styles.isPast)
    // 처음 고른 날(오늘)은 휴대폰에서 테두리 없이(selQuiet).
    expect(cell('2026-12-11').className).toContain(styles.isSel)
    expect(cell('2026-12-11').className).toContain(styles.selQuiet)
    fireEvent.click(cell('2026-12-20'))
    expect(cell('2026-12-20').className).toContain(styles.isSel)
    expect(cell('2026-12-20').className).not.toContain(styles.selQuiet)
  })

  it('draws marks only from the engine kind: data-k is the kind, data-mark the drawn state', () => {
    const model = makeModel()
    render(<FortuneCalendar model={model} />)
    const m = model.months[0]
    const tint = { good: styles.mGood, best: styles.mBest, easy: styles.mEasy } as const
    for (const d of m.days) {
      const c = cell(d.iso)
      expect(c.getAttribute('data-k'), d.iso).toBe(d.k)
      expect(c.getAttribute('data-mark'), d.iso).toBe(drawnState(d.k))
      const icon = c.querySelector('svg')
      if (d.k === 'mixed' || d.k === 'ordinary') {
        // In-between days are blank: no icon, no tint.
        expect(icon, d.iso).toBeNull()
        for (const t of Object.values(tint)) expect(c.className).not.toContain(t)
      } else {
        expect(icon, d.iso).not.toBeNull()
        expect(c.className).toContain(tint[d.k])
      }
      // 칸에는 날짜 숫자뿐 — 공휴일 글자 · 달 모서리 점 없음.
      expect(c.textContent).toBe(String(d.d))
    }
    // 별은 month.best 하나에만 — 그리고 좋은 날과 다른 칠(owner T1).
    expect(document.querySelectorAll('[data-iso][data-mark="best"]')).toHaveLength(1)
    expect(cell(`2026-12-${m.best}`).className).toContain(styles.mBest)
    expect(cell(`2026-12-${m.best}`).className).not.toContain(styles.mGood)
    // 지난 날도 표시는 남는다(owner T2 — 흐리게만).
    expect(cell('2026-12-05').getAttribute('data-mark')).toBe('good')
    expect(cell('2026-12-05').className).toContain(styles.isPast)
    expect(cell('2026-12-05').querySelector('svg')).not.toBeNull()
  })

  it('labels each day with its date, when, and drawn name for screen readers', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(cell('2026-12-20').getAttribute('aria-label')).toBe('Sunday, December 20: Best day')
    expect(cell('2026-12-11').getAttribute('aria-label')).toBe(
      'Friday, December 11, today: Take it easy'
    )
    expect(cell('2026-12-10').getAttribute('aria-label')).toBe(
      'Thursday, December 10, passed: In-between day'
    )
    expect(cell('2026-12-12').getAttribute('aria-label')).toBe('Saturday, December 12: Good day')
    expect(cell('2026-12-23').getAttribute('aria-label')).toBe(
      'Wednesday, December 23: In-between day'
    )
    // 달 모양은 시트의 'Hours and dates' 로 옮겼다.
    expect(cell('2026-12-09').getAttribute('aria-label')).not.toContain('New moon')
  })

  it('reads a holiday in the label without its soft hyphen, and never prints it in the cell', () => {
    const model = makeModel()
    const month = model.months[0]
    const hol = month.events.find((e) => e.kind === 'holiday')!
    hol.label = 'Christ\u00ADmas Day'
    render(<FortuneCalendar model={model} />)
    const c = cell('2026-12-25')
    expect(c.getAttribute('aria-label')).toBe('Friday, December 25: Take it easy, Christmas Day')
    expect(c.textContent).toBe('25')
  })

  it('explains the marks in one 4-item key line, without counts', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const key = screen.getByRole('list', { name: 'Key' })
    const items = within(key).getAllByRole('listitem')
    expect(items.map((i) => i.textContent)).toEqual([
      'Good',
      'Best',
      'Take it easy',
      'No mark: in-between',
    ])
    expect(items.map((i) => i.getAttribute('data-mark'))).toEqual(['good', 'best', 'easy', 'none'])
    // 별 열쇠도 따로 된 칠.
    expect(items[1].querySelector(`.${styles.mBest}`)).not.toBeNull()
    expect(items[3].querySelector('svg')).toBeNull()
    expect(key.textContent).not.toMatch(/\d/)
    expect(screen.getByText('Tap a day to see why.')).toBeTruthy()
  })

  it('leaves the one <main> landmark to the site layout', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(document.querySelector('main')).toBeNull()
    expect(document.querySelector(`.${styles.main}`)).toBeTruthy()
  })

  it('hides the Today button on the current month', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(screen.queryByRole('button', { name: 'Today' })).toBeNull()
  })

  it('drops the old sections: strip, best days, report, dot bar, best-day-left header', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const text = document.body.textContent ?? ''
    for (const gone of [
      'Next 7 days',
      'Your best days in',
      'Best day left',
      'good days in December',
      'Read today in full',
      'What set',
      'See every reason',
      'For you, not the weather',
      'Fortune calendar',
      'Why does December',
    ]) {
      expect(text, gone).not.toContain(gone)
    }
    expect(screen.queryByRole('img', { name: /^What set/ })).toBeNull()
  })

  it('without a birth time: said above the month (monthKey), and what is left out stands under How this calendar works', () => {
    const LEFT_OUT = 'What needs the exact clock is left out'
    const { unmount } = render(<FortuneCalendar model={makeModel()} />)
    expect(document.body.textContent).not.toContain(LEFT_OUT)
    unmount()
    render(<FortuneCalendar model={makeModel({ timeUnknown: true })} />)
    const how = screen.getByText(ui('howCalendar', 'en')).closest('details')!
    expect(how.open).toBe(false)
    expect(how.textContent).toContain(LEFT_OUT)
    expect(how.textContent).toContain('the best day can be another one')
    expect(document.body.textContent!.split(LEFT_OUT)).toHaveLength(2)
    expect(document.querySelector(`.${styles.root}`)!.textContent).toContain(
      'Your good days, read from your birth date by Korean and Western astrology.'
    )
  })
})

describe('header', () => {
  it('names an own chart plainly, with the birth line', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const who = document.querySelector(`.${styles.who}`)!
    const top = who.parentElement!
    expect(who.querySelector('b')!.textContent).toBe('Your chart')
    expect(who.textContent).toContain('Born Seoul · Feb 9, 1995 · 6:40\u00a0AM')
    expect(top.textContent).toContain(
      'Your good days, read from your birth date and hour by Korean and Western astrology.'
    )
    expect(screen.queryByTestId('make-mine')).toBeNull()
  })

  it('writes the name of the month in the order of the language', () => {
    const { container, rerender } = render(<MonthTitle y={2027} m={1} locale="en" />)
    expect(container.textContent).toBe('January 2027')
    rerender(<MonthTitle y={2027} m={1} locale="ko" />)
    expect(container.textContent).toBe('2027년 1월')
  })

  it('says who you are, and what to do with the month (a row without pictures)', () => {
    const acts = [makeMonth('2026-12', { acts: 'old' })]
    const { unmount } = render(<FortuneCalendar model={makeModel({ months: acts })} />)
    expect(document.querySelector(`.${styles.lede}`)!.textContent).toBe(KEY.who!.text)
    expect(document.querySelector(`.${styles.mnote}`)!.textContent).toBe(
      'Sunday the 20th is your best day to ask a favor: ask for the big favor (day 20). Take it easy on the 18th and the 25th. Tap a day to see why.'
    )
    unmount()
    // Somebody else's birthday: the example keeps its own words.
    render(<FortuneCalendar model={makeModel({ sample: true, months: acts })} />)
    expect(document.querySelector(`.${styles.lede}`)!.textContent).toContain('Your good days, read')
    expect(document.querySelector(`.${styles.mnote}`)!.textContent).toBe('Tap a day to see why.')
  })

  it('a month with pictures: only the hint under the days, the plan further down, without a line of its own', () => {
    const months = [makeMonth('2026-12', { acts: true })]
    render(<FortuneCalendar model={makeModel({ months })} />)
    expect(document.querySelector(`.${styles.mnote}`)!.textContent).toBe('Tap a day to see why.')
    expect(document.querySelector(`.${styles.plan}`)!.textContent).toBe(
      'Sunday the 20th is your best day to ask a favor. Take it easy on the 18th and the 25th.'
    )
  })

  it('explains the four signs once, under the month, in one closed line', () => {
    const months = [makeMonth('2026-12', { acts: true })]
    const { unmount } = render(<FortuneCalendar model={makeModel({ months })} />)
    const box = screen.getByTestId('your-signs')
    expect(box.querySelector('summary')!.textContent).toBe('Your four signs')
    expect(box.querySelectorAll('details')).toHaveLength(1)
    expect(box.querySelector('details')!.open).toBe(false)
    expect(box.textContent).toContain('What is a good match?')
    expect([...box.querySelectorAll('dl > div')].map((r) => r.textContent)).toEqual([
      'FamilyDogbirth year',
      'WorkRabbitbirth month',
      'LoveRoosterbirth day',
      'ProjectsGoatbirth hour',
    ])
    expect(box.textContent).toContain('Your two helper animals are the Pig and the Rooster.')
    // Each animal has its drawing; the name beside it says the same, so a screen reader skips it.
    const art = [...box.querySelectorAll<HTMLImageElement>('dl img')]
    expect(art).toHaveLength(4)
    expect(art.map((x) => x.alt)).toEqual(['', '', '', ''])
    // Below the month, so the first screen stays the month.
    const grid = document.querySelector(`.${styles.grid}`)!
    expect(grid.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    unmount()
    // Without a birth time: only what is sure.
    const three = { ...KEY, signs: KEY.signs.slice(0, 3), helpers: [] }
    render(
      <FortuneCalendar
        model={makeModel({ timeUnknown: true, months: [{ ...months[0], key: three }] })}
      />
    )
    const box3 = screen.getByTestId('your-signs')
    expect(box3.querySelector('summary')!.textContent).toBe('Your three signs')
    expect(box3.textContent).not.toContain('helper animals')
  })

  it('the example month has no box of signs: they are nobody’s own', () => {
    const months = [makeMonth('2026-12', { acts: true })]
    render(<FortuneCalendar model={makeModel({ sample: true, months })} />)
    expect(screen.queryByTestId('your-signs')).toBeNull()
  })

  it('without a birth time the honest sentence and the link stand above the month', () => {
    const month = {
      ...makeMonth('2026-12', { acts: 'old' }),
      key: {
        ...KEY,
        who: { text: 'No birth time: even the best day may change.' },
      },
    }
    render(<FortuneCalendar model={makeModel({ timeUnknown: true, months: [month] })} />)
    const lede = document.querySelector(`.${styles.lede}`)!
    expect(lede.textContent).toBe('No birth time: even the best day may change.')
    // One link opens the birthday: it asks for the time instead of saying 'Change'.
    const link = screen.getByRole('link', { name: 'Add time of birth' })
    expect(link.textContent).toBe('Add time')
    expect(link.getAttribute('href')).toBe('/?openBirth=1')
    expect(screen.queryByRole('link', { name: 'Change your birth details' })).toBeNull()
    expect(document.querySelector(`.${styles.mnote}`)!.textContent).toBe(
      'Sunday the 20th is your best day to ask a favor: ask for the big favor (day 20). Take it easy on the 18th and the 25th. Tap a day to see why.'
    )
  })

  it('says plainly that the example is a sample birthday, with Make yours next to it (owner T5)', () => {
    render(<FortuneCalendar model={makeModel({ sample: true })} />)
    const who = document.querySelector(`.${styles.who}`)!
    expect(who.querySelector('b')!.textContent).toBe('Example: a sample birthday')
    const mine = screen.getByTestId('make-mine')
    expect(mine.closest(`.${styles.who}`)).toBe(who)
    expect(mine.getAttribute('href')).toBe('/calendar')
    expect(mine.textContent).toBe('Make yours')
    expect(who.textContent).not.toContain('Your chart')
    expect(document.body.textContent).not.toMatch(/Example chart/)
  })
})

describe('Today card (phones)', () => {
  const main = () =>
    within(todayCard()).getByRole('button', {
      name: 'Today, Friday December 11: Take it easy. Open the full reading',
    })

  it('is one button above the month card, with exactly one chevron (owner T4)', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const card = todayCard()
    expect(
      card.compareDocumentPosition(monthCard()) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    // 카드 버튼 하나 + 형제 'Next good day'(오늘 12/11 은 쉬어 가는 날).
    expect(within(card).getAllByRole('button')).toHaveLength(2)
    const btn = main()
    expect(btn.querySelectorAll(`.${styles.chev}`)).toHaveLength(1)
    // 카드 전체에서도 꺾쇠는 하나뿐 — 'Next good day' 줄은 꺾쇠 없이 그린다.
    expect(card.querySelectorAll(`.${styles.chev}`)).toHaveLength(1)
    expect(card.querySelector('[data-next-good]')!.querySelector(`.${styles.chev}`)).toBeNull()
    // 버튼 안에는 다른 버튼 · 링크 · 제목이 없다.
    expect(btn.querySelector('button, a, h1, h2, h3')).toBeNull()
    const t = btn.textContent ?? ''
    expect(t).toContain('Take it easy')
    expect(t).toContain('Tasks tend to move (day 11).')
    expect(btn.querySelector(`.${styles.why}`)!.textContent).toBe(
      "Why: In Korean astrology, the day's element (Earth) feeding your core element (Metal) lifts the day a lot."
    )
    expect(t).not.toMatch(/both bring up|Good for|Try not to|What set|today:/)
    expect(card.parentElement!.className).toBe(styles.col)
  })

  it('opens today in the sheet and counts day_open', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(main())
    await flushFrames()
    expect(dialog().hidden).toBe(false)
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Friday, December 11')
    expect(trackFunnel).toHaveBeenCalledWith('calendar.day_open')
  })

  it('opens the next good day from the sibling Next good day button', async () => {
    const model = makeModel()
    const today = model.months[0].days.find((d) => d.iso === model.todayIso)!
    expect(['good', 'best']).not.toContain(today.k)
    render(<FortuneCalendar model={model} />)
    const next = within(todayCard()).getByRole('button', { name: /^Next good day:/ })
    expect(next.closest(`.${styles.tbtn}`)).toBeNull()
    const want = model.months[0].days.find(
      (d) => d.iso > model.todayIso && (d.k === 'good' || d.k === 'best')
    )!
    expect(next.getAttribute('data-next-good')).toBe(want.iso)
    expect(next.textContent).toBe(`Next good day: Sat, Dec ${want.d}`)
    fireEvent.click(next)
    await flushFrames()
    expect(dialog().getAttribute('aria-label')).toContain(`December ${want.d}`)
    expect(trackFunnel).toHaveBeenCalledWith('calendar.day_open')
  })

  it('drops Next good day on a good day; the grey note holds the name of the day and its hours', () => {
    const { unmount } = render(<FortuneCalendar model={makeModel({ todayIso: '2026-12-12' })} />)
    expect(within(todayCard()).queryByRole('button', { name: /^Next good day/ })).toBeNull()
    expect(within(todayCard()).getAllByRole('button')).toHaveLength(1)
    unmount()
    const { unmount: gone } = render(
      <FortuneCalendar model={makeModel({ todayIso: '2026-12-24' })} />
    )
    const note = () => todayCard().querySelector(`.${styles.tnote}`)?.textContent ?? null
    expect(todayCard().textContent).toContain('In-between day')
    // Hours stand on good days only: nobody plans something big for this one.
    expect(note()).toBeNull()
    gone()
    const { unmount: closed } = render(
      <FortuneCalendar model={makeModel({ todayIso: '2026-12-15' })} />
    )
    expect(note()).toBe('best 7:30–11:30 am')
    closed()
    // No name and no hours: no note, and nothing in its place.
    render(<FortuneCalendar model={makeModel({ todayIso: '2026-12-02' })} />)
    expect(note()).toBeNull()
  })

  it('a day with a picture: the small picture, the name and the hours, no line and no reason', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {}))
    )
    const months = [makeMonth('2026-12', { acts: true })]
    render(<FortuneCalendar model={makeModel({ months, todayIso: '2026-12-15' })} />)
    const card = todayCard()
    expect(card.querySelector('[data-kind="favor"]')!.getAttribute('data-state')).toBe('good')
    expect(card.querySelector('img')!.getAttribute('src')).toBe('/ink/kinds/v1/favor-small.webp')
    expect(card.querySelector(`.${styles.verdict}`)!.textContent).toBe('Good day to ask a favor')
    expect(card.querySelector(`.${styles.tnote}`)!.textContent).toBe('best 7:30–11:30 am')
    expect(card.querySelector(`.${styles.say}`)).toBeNull()
    expect(card.querySelector(`.${styles.why}`)).toBeNull()
  })

  it('says one thing to do and why, in the words of the day window (a row without pictures)', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {}))
    )
    const months = [makeMonth('2026-12', { acts: 'old' })]
    // An in-between day leads with a thing to do, never with a don't.
    const { unmount } = render(
      <FortuneCalendar model={makeModel({ months, todayIso: '2026-12-24' })} />
    )
    const act = months[0].days[23].acts!.do!
    expect(todayCard().querySelector(`.${styles.say}`)!.textContent).toBe(act.text)
    expect(todayCard().querySelector(`.${styles.why}`)!.textContent).toBe(`Why: ${act.why}`)
    unmount()
    // A slow day leads with the thing to leave.
    render(<FortuneCalendar model={makeModel({ months, todayIso: '2026-12-25' })} />)
    const leave = months[0].days[24].acts!.leave!
    expect(todayCard().querySelector(`.${styles.say}`)!.textContent).toBe(leave.text)
    expect(todayCard().querySelector(`.${styles.why}`)!.textContent).toBe(`Why: ${leave.why}`)
  })

  it('stays put while another month is shown', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        json: async () => ({
          data: { month: makeMonth(new URL(url, 'http://x').searchParams.get('ym')!) },
        }),
      }))
    )
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('January 2027')
    )
    expect(main()).toBeTruthy()
  })
})

describe('day sheet (mobile)', () => {
  it('opens a dialog for the tapped day, focuses close, and Escape returns focus', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(dialog().hidden).toBe(true)
    const trigger = cell('2026-12-20')
    fireEvent.click(trigger)
    await flushFrames()
    expect(dialog().hidden).toBe(false)
    expect(dialog().className).toContain(styles.sheetOn)
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Sunday, December 20')
    expect(within(dialog()).getByRole('heading', { name: 'Best day' })).toBeTruthy()
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(dialog().className).not.toContain(styles.sheetOn)
    expect(document.activeElement).toBe(trigger)
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300))
    })
    expect(dialog().hidden).toBe(true)
  })

  it('keeps Tab inside the open sheet, makes the page behind inert, and locks scrolling', async () => {
    render(
      <div>
        <a href="#main">Skip to main content</a>
        <FortuneCalendar model={makeModel()} />
      </div>
    )
    const skip = screen.getByText('Skip to main content')
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const close = within(dialog()).getByRole('button', { name: 'Close' })
    expect(document.activeElement).toBe(close)
    // 뒤 화면(달력 머리 · 본문 · 꼬리를 담은 첫 상자, 사이트의 건너뛰기 링크)은 inert, 시트 · 스크림은 아니다.
    const page = document.querySelector<HTMLElement>(`.${styles.root} > div`)!
    expect(page.inert).toBe(true)
    for (const sel of [`.${styles.who}`, `.${styles.main}`, `.${styles.foot}`]) {
      expect(page.contains(document.querySelector(sel)), sel).toBe(true)
    }
    expect(skip.inert).toBe(true)
    expect(dialog().inert).toBeFalsy()
    expect(document.querySelector<HTMLElement>(`.${styles.scrim}`)!.inert).toBeFalsy()
    // <html> is what scrolls. <body> is 100 % high: locked, it cut the page to one screen, and closing the
    // window threw the reader to the top (e2e/calendar-v2.spec.ts measures the position).
    expect(document.documentElement.style.overflow).toBe('hidden')
    expect(document.body.style.overflow).toBe('')

    // 마지막 → Tab → 처음, 처음 → Shift+Tab → 마지막(닫힌 details 안은 그 summary 만 — 바깥 접힘이
    // 닫혀 있으면 안쪽 almanac 접힘의 summary 도 닿지 않는다).
    const reachable = Array.from(
      dialog().querySelectorAll<HTMLElement>('a[href], button:not([disabled]), summary')
    ).filter((el) => {
      for (
        let d = el.parentElement?.closest('details');
        d;
        d = d.parentElement?.closest('details')
      ) {
        if (!d.open && !(el.tagName === 'SUMMARY' && el.parentElement === d)) return false
      }
      return true
    })
    const first = reachable[0]
    const last = reachable[reachable.length - 1]
    expect(reachable).toContain(close)
    // 닫힌 시트의 마지막 자리는 'More about this day' 접힘.
    expect(last.textContent?.trim()).toBe('More about this day')
    last.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(first)
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(last)
    // 포커스가 시트 밖(예: body)이면 Tab 은 시트 처음으로.
    ;(document.activeElement as HTMLElement).blur()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(first)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(page.inert).toBe(false)
    expect(skip.inert).toBe(false)
    expect(document.documentElement.style.overflow).toBe('')
  })

  it('the back button of the phone closes the day, forward opens it again, the X takes its step back', async () => {
    const start = window.history.length
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(window.history.state).toMatchObject({ calendarDay: '2026-12-20' })
    // Walking on in the window is no step of its own.
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Next day' }))
    await flushFrames()
    expect(window.history.state).toMatchObject({ calendarDay: '2026-12-21' })
    expect(window.history.length).toBe(start + 1)

    const go = async (step: 'back' | 'forward') => {
      await act(async () => {
        window.history[step]()
        await new Promise((r) => setTimeout(r, 300))
      })
    }
    await go('back')
    expect(dialog().hidden).toBe(true)
    expect(document.documentElement.style.overflow).toBe('')
    expect(document.activeElement).toBe(cell('2026-12-21'))
    await go('forward')
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Monday, December 21')

    fireEvent.click(within(dialog()).getByRole('button', { name: 'Close' }))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300))
    })
    expect(dialog().hidden).toBe(true)
    // The next back leaves the calendar: no step without a window is left behind.
    expect(window.history.state?.calendarDay).toBeUndefined()
  })

  it('coming back from another page finds the day open again', async () => {
    window.history.replaceState({ calendarDay: '2026-12-20' }, '')
    render(<FortuneCalendar model={makeModel()} />)
    await flushFrames()
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Sunday, December 20')
  })

  it('returns focus to the grid cell of the day shown after moving inside the sheet', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Next day' }))
    await flushFrames()
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Monday, December 21')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.activeElement).toBe(cell('2026-12-21'))
  })

  it('moves day by day with the arrow keys and the day buttons', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    fireEvent.keyDown(document, { key: 'ArrowRight' })
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Monday, December 21')
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Previous day' }))
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Sunday, December 20')
  })

  it('closes from the scrim', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    fireEvent.click(document.querySelector(`.${styles.scrim}`)!)
    expect(dialog().className).not.toContain(styles.sheetOn)
  })

  it('says "that day" on other days and "today" on today', async () => {
    const model = makeModel()
    for (const d of model.months[0].days) {
      d.lineParts = { area: 'work', rest: 'Tasks tend to move today.' }
    }
    render(<FortuneCalendar model={model} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(within(dialog()).getByText('Tasks tend to move that day.')).toBeTruthy()
    expect(within(dialog()).queryByText('Tasks tend to move today.')).toBeNull()
    fireEvent.click(cell('2026-12-11'))
    await flushFrames()
    expect(within(dialog()).getByText('Tasks tend to move today.')).toBeTruthy()
    // 날짜 읽기는 'Friday, December 11, today' (칩은 읽지 않는다).
    expect(dialog().textContent).toContain('Friday, December 11, today')
  })

  it('puts one grey line under the name: past or not, the name of the day, and the best hours of a good one', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    const grade = () => dialog().querySelector(`.${styles.grade}`)?.textContent ?? null
    const heading = () => within(dialog()).getByRole('heading', { level: 2 }).textContent
    const cases: Array<[string, string, string | null]> = [
      ['2026-12-20', 'Best day', null],
      ['2026-12-15', 'Good day', 'best 7:30–11:30 am'],
      ['2026-12-22', 'Good day', null],
      ['2026-12-24', 'In-between day', null],
      ['2026-12-23', 'In-between day', null],
      ['2026-12-25', 'Take it easy', 'Christmas Day'],
      ['2026-12-01', 'Good day', 'Past day'],
    ]
    for (const [iso, name, line] of cases) {
      fireEvent.click(cell(iso))
      await flushFrames()
      expect(heading(), iso).toBe(name)
      expect(grade(), iso).toBe(line)
    }
  })

  it('a day with a picture: its look, then Share, then one closed fold with everything else', async () => {
    const months = [makeMonth('2026-12', { acts: true })]
    render(<FortuneCalendar model={makeModel({ months })} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const text = dialog().textContent!
    const order = [
      'Best day to ask a favor',
      'Do: advice · asking for a babysitter · help moving',
      'Why',
      'Korean astrology (saju):',
      'Western astrology:',
      'Share this day',
      'More about this day',
      'Why the mark:',
      'Reasons in detail',
    ].map((s) => text.indexOf(s))
    expect(order.every((i) => i > -1)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(dialog().querySelectorAll('img')).toHaveLength(1)
    const fold = dialog().querySelector<HTMLDetailsElement>(`.${styles.more}`)!
    expect(fold.open).toBe(false)
    const a = months[0].days[19].acts!
    expect(fold.querySelector(`.${styles.why}`)!.textContent).toBe(`Why the mark: ${a.mark}`)
    expect([...fold.querySelectorAll(`.${styles.acts} li`)].map((li) => li.textContent)).toEqual([
      `Do: ${a.do!.text}`,
      `Careful: ${a.leave!.text}${a.leave!.why}`,
    ])
    // The arrows walk on and Close is there, as on every day.
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Next day' }))
    await flushFrames()
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Monday, December 21')
    expect(within(dialog()).getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('says why the mark, then one thing to do and one to leave, the side of the mark first (a row without pictures)', async () => {
    const months = [makeMonth('2026-12', { acts: 'old' })]
    render(<FortuneCalendar model={makeModel({ months })} />)
    const read = async (iso: string) => {
      fireEvent.click(cell(iso))
      await flushFrames()
      const list = dialog().querySelector(`ul.${styles.acts}`)!
      return {
        why: dialog().querySelector(`.${styles.dbody} .${styles.why}`)?.textContent ?? null,
        rows: [...list.children].map((li) => li.textContent),
      }
    }
    const best = await read('2026-12-20')
    const a = months[0].days[19].acts!
    expect(best.why).toBe(`Why: ${a.mark}`)
    // 'Why:' has said the first reason already, so that row stands alone: nothing is said twice.
    expect(best.rows).toEqual([`Do: ${a.do!.text}`, `Careful: ${a.leave!.text}${a.leave!.why}`])
    // A slow day starts with what to leave.
    expect((await read('2026-12-25')).rows[0]).toBe(
      `Careful: ${months[0].days[24].acts!.leave!.text}`
    )
    // An in-between day has no mark to explain; its first row names the day itself.
    const plain = await read('2026-12-24')
    expect(plain.why).toBeNull()
    expect(plain.rows[0]).toContain('It’s a Rooster day.')
    // Unless its element is one that suits the reader. Then the sentence says why there is no mark, and never
    // stands there like the reason of the day's own name.
    const quiet = months[0].days[27]
    expect(drawnState(quiet.k)).toBe('none')
    quiet.acts!.mark =
      'It’s a Metal Ox day. Metal is good for you, but the Ox is the opposite of your Goat.'
    expect((await read(quiet.iso)).why).toBe(`Why no mark: ${quiet.acts!.mark}`)
    await read('2026-12-24')
    // The older lists are all under 'More about this day'.
    expect(dialog().querySelector(`dl.${styles.dolist}`)).toBeNull()
    const fold = dialog().querySelector(`.${styles.mbody}`)!.textContent!
    expect(fold).toMatch(/^Reasons in detail/)
    // The older lists come from another table and could contradict the two rows above: gone.
    expect(fold).not.toMatch(/Good for|Try not to|\bTip\b/)
    expect(fold).not.toContain('A task you can finish on your own')
  })

  it('keeps the closed sheet short on a day without acts: grey line, line, Why, first Good for / Try not to, Share, fold', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const text = dialog().textContent ?? ''
    const at = (s: string) => text.indexOf(s)
    const order = [
      'Best day',
      'Tasks tend to move (day 20).',
      'Why:',
      'Good for',
      'Try not to',
      'Share this day',
      'More about this day',
    ].map(at)
    expect(
      order.every((i) => i > -1),
      `${order}`
    ).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(dialog().querySelector(`.${styles.why}`)!.textContent).toBe(
      "Why: In Korean astrology, the day's element (Earth) feeding your core element (Metal) lifts the day a lot; in Western astrology, the Moon in harmony with Venus's place in your birth chart lifts the day a little."
    )
    // 첫 줄씩만 — 나머지는 접힘의 Also 목록.
    const dl = dialog().querySelector<HTMLElement>(`dl.${styles.dolist}`)!
    expect([...dl.querySelectorAll('dd')].map((d) => d.textContent)).toEqual([
      'A task you can finish on your own',
      'Skim what needs a close read',
    ])
    expect(text).not.toMatch(/Go easy on/)
    // 시트에는 다음 좋은 날 · 오늘로 · 10점 막대 · 기준 줄이 없다(패널 꼬리만).
    expect(within(dialog()).queryByRole('img')).toBeNull()
    expect(text).not.toMatch(/What set|Next good day|Back to today|Seoul time ·/)
    // 엔진 틀('both bring up')은 그리지 않는다 · 'agree' 없음.
    expect(text).not.toMatch(/both bring up|\bagree/i)
  })

  /** 'More about this day' 접힘(처음엔 닫힘). */
  const fold = () => dialog().querySelector<HTMLDetailsElement>(`details.${styles.more}`)!
  const openFold = () => {
    fold().open = true
  }

  it("keeps everything else in one closed 'More about this day' fold, in the same order every day", async () => {
    render(<FortuneCalendar model={makeModel()} />)
    for (const iso of ['2026-12-20', '2026-12-21']) {
      fireEvent.click(cell(iso))
      await flushFrames()
      const f = fold()
      expect(f.open, iso).toBe(false)
      // <details>/<summary>: 키보드로 여는 기본 요소 — 이름은 날마다 같다(owner T3).
      expect(f.querySelector(':scope > summary')!.textContent!.trim()).toBe('More about this day')
      openFold()
      const region = within(f).getByRole('region', { name: 'Reasons in detail' })
      const heads = [...region.querySelectorAll(':scope > h4')].map((h) => h.textContent)
      // No hours on the 20th, and the 21st is no day for something big: no heading over nothing.
      expect(heads, iso).toEqual(['Also good for', 'Also try not to', 'Reasons in detail', 'Tip'])
      const text = region.textContent ?? ''
      const order = [
        'Also good for',
        'Reasons in detail',
        'Tip',
        'Add this day to my calendar',
        'Ask about this day',
        'How the calendar decides',
      ].map((s) => text.indexOf(s))
      expect(
        order.every((i) => i > -1),
        `${iso} ${order}`
      ).toBe(true)
      expect([...order].sort((a, b) => a - b)).toEqual(order)
      expect(text).toContain("Checking the details carefully · Building on what's already working")
      expect(text).toContain('Lean on others for every choice')
      // No fold inside the fold, and no names that only an almanac uses.
      expect(region.querySelector('details')).toBeNull()
      expect(text).not.toMatch(/almanac|Day pillar|parts Korean astrology/)
      expect(
        within(region).getByRole('link', { name: 'How the calendar decides' }).getAttribute('href')
      ).toBe('/calendar/how')
      expect(text).not.toMatch(/both bring up|\bagree/i)
    }
  })

  it('lists every reason by system in plain words, without numbers, bars or "agree"', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    openFold()
    const card = dialog().querySelector<HTMLElement>('[data-evidence]')!
    const c = within(card)
    // The "Why:" has said once how the reasons add up.
    expect(card.textContent).not.toMatch(/More (?:lifted|pulled)|can swing/)
    expect(c.getByText('Korean astrology (saju)')).toBeTruthy()
    expect(c.getByText('Western astrology')).toBeTruthy()
    const rows = [...card.querySelectorAll('li')].map((li) => [
      li.querySelector('span')!.textContent,
      li.querySelector('em')!.textContent,
    ])
    expect(rows).toEqual([
      ['Earth-element day feeds your core element (Metal)', 'lifts a lot'],
      [
        "The day's animal (Dragon) rubs against your zodiac animal (Pig: home and family)",
        'slows somewhat',
      ],
      ["Moon in harmony with Venus's place in your birth chart · around 1:20 pm", 'lifts a little'],
    ])
    expect(c.queryByRole('img')).toBeNull()
    expect(card.textContent).not.toMatch(/\bagree|both bring up|confirm/i)
    // No Hangul or Hanja on the card.
    expect(card.textContent).not.toMatch(/[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff]/)
  })

  it('leaves Western astrology out when nothing from it counted', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-21'))
    await flushFrames()
    openFold()
    const card = dialog().querySelector<HTMLElement>('[data-evidence]')!
    expect(card.textContent).toContain('Korean astrology')
    expect(card.textContent).not.toMatch(/Western astrology|Not in the mark/)
    expect(dialog().querySelector(`.${styles.why}`)!.textContent).toBe(
      "Why: In Korean astrology, the day's element (Earth) feeding your core element (Metal) lifts the day a lot."
    )
  })

  it('what is the same for everybody is no reason of the reader’s, so it is not shown', async () => {
    const month = makeMonth('2026-12')
    const ev = month.days[19].ev!
    const star = {
      ...ev.astro!,
      key: 'star',
      long: 'Venus at the star Antares',
      everyone: true as const,
    }
    const withStar = (own: typeof ev.saju) => {
      month.days[19] = {
        ...month.days[19],
        ev: { ...ev, astro: star, groups: [...ev.saju, star, ...own] },
      }
    }
    // Something from the reader's own chart counted too: that is the one worth reading.
    withStar([ev.astro!])
    const { unmount } = render(<FortuneCalendar model={makeModel({ months: [month] })} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(dialog().querySelector('[data-evidence]')!.textContent).toContain('Moon in harmony')
    expect(dialog().textContent).not.toContain('Antares')
    unmount()
    withStar([])
    render(<FortuneCalendar model={makeModel({ months: [month] })} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    openFold()
    const card = dialog().querySelector<HTMLElement>('[data-evidence]')!
    expect(card.textContent).toContain('Korean astrology')
    expect(card.textContent).not.toMatch(/Antares|Western astrology/)
  })

  it('a row that lifts and slows at once has no tag', async () => {
    const month = makeMonth('2026-12')
    const ev = month.days[20].ev!
    const both = { ...ev.saju[1], tag: { size: 'medium' as const, dir: 'mix' as const } }
    month.days[20] = {
      ...month.days[20],
      ev: { ...ev, saju: [ev.saju[0], both], groups: [ev.saju[0], both] },
    }
    render(<FortuneCalendar model={makeModel({ months: [month] })} />)
    fireEvent.click(cell('2026-12-21'))
    await flushFrames()
    const rows = [...dialog().querySelectorAll('[data-evidence] li')]
    expect(rows.map((li) => li.querySelector('em')?.textContent ?? null)).toEqual([
      'lifts a lot',
      null,
    ])
  })

  it('shows the hours, moon and holiday lines under Hours and dates', async () => {
    const month = makeMonth('2026-12')
    month.days[14].hoursOf = [['Water']]
    render(<FortuneCalendar model={makeModel({ months: [month] })} />)
    fireEvent.click(cell('2026-12-15'))
    await flushFrames()
    openFold()
    expect(fold().textContent).toContain(
      'Best hours: 7:30 am – 11:30 am (Seoul time). On this day these are Water hours, good for you.'
    )
    fireEvent.click(cell('2026-12-09'))
    await flushFrames()
    openFold()
    expect(fold().textContent).toContain('Hours and dates')
    expect(fold().textContent).toContain('New moon at 9:52 am (Seoul time)')
    fireEvent.click(cell('2026-12-25'))
    await flushFrames()
    openFold()
    expect(fold().textContent).toContain('Christmas Day · US public holiday')
  })

  it('no birth time: hours stay when the helpful element is stable, else say it depends', async () => {
    const { unmount } = render(<FortuneCalendar model={makeModel({ timeUnknown: true })} />)
    // Dec 15 is a good day with hours in the fixture (d % 3 === 0).
    fireEvent.click(cell('2026-12-15'))
    await flushFrames()
    openFold()
    expect(within(dialog()).getByText(/7:30 am – 11:30 am/)).toBeTruthy()
    // The hours come from the elements that hold for the whole birth date: no word about it is needed.
    expect(dialog().textContent).not.toMatch(/without your birth time|depend on your birth hour/)
    unmount()
    const month = makeMonth('2026-12')
    for (const d of month.days) d.hours = null
    render(
      <FortuneCalendar
        model={makeModel({ timeUnknown: true, balanceStable: false, months: [month] })}
      />
    )
    fireEvent.click(cell('2026-12-15'))
    await flushFrames()
    openFold()
    expect(within(dialog()).getByText(/The best hours depend on your birth hour\./)).toBeTruthy()
    expect(within(dialog()).getByRole('link', { name: 'Add it' }).getAttribute('href')).toBe(
      '/?openBirth=1'
    )
  })

  it('reports opening a day with the event name only', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    expect(trackFunnel).toHaveBeenCalledWith('calendar.day_open')
    for (const call of trackFunnel.mock.calls) expect(call).toHaveLength(1)
  })

  it('shows Share this day on your own calendar only', async () => {
    const { unmount } = render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const share = dialog().querySelector<HTMLButtonElement>('[data-share="day"]')!
    expect(share.textContent).toBe('Share this day')
    // 접힘 앞, 보이는 자리.
    expect(share.closest('details')).toBeNull()
    unmount()
    render(<FortuneCalendar model={makeModel({ sample: true })} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(dialog().querySelector('[data-share]')).toBeNull()
  })
})

describe('desktop panel', () => {
  it('shows the tapped day in the panel without a dialog', async () => {
    setDesktop(true)
    render(<FortuneCalendar model={makeModel()} />)
    expect(within(panel()).getByText(/Friday, December 11/)).toBeTruthy()
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(dialog().hidden).toBe(true)
    expect(within(panel()).getByText(/Sunday, December 20/)).toBeTruthy()
    expect(cell('2026-12-20').className).toContain(styles.isSel)
  })

  it('ends the panel with Next good day on today, and Back to today on other days', async () => {
    setDesktop(true)
    render(<FortuneCalendar model={makeModel()} />)
    const foot = () => panel().querySelector<HTMLElement>(`.${styles.pfoot}`)
    expect(
      within(foot()!).getByRole('button', { name: /^Next good day: Sat, Dec 12/ })
    ).toBeTruthy()
    // 패널에는 닫기 버튼이 없다.
    expect(within(panel()).queryByRole('button', { name: 'Close' })).toBeNull()
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const back = within(foot()!).getByRole('button', { name: 'Back to today' })
    fireEvent.click(back)
    await flushFrames()
    expect(within(panel()).getByText(/Friday, December 11/)).toBeTruthy()
    // 오늘이 좋은 날이면 꼬리가 없다.
    cleanup()
    setDesktop(true)
    render(<FortuneCalendar model={makeModel({ todayIso: '2026-12-12' })} />)
    expect(panel().querySelector(`.${styles.pfoot}`)).toBeNull()
  })
})

describe('ask and add to calendar (inside the fold)', () => {
  const openDayFold = () => {
    dialog().querySelector<HTMLDetailsElement>(`details.${styles.more}`)!.open = true
  }

  it('links to the counselor with the question prefilled and honest credit copy', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    openDayFold()
    const ask = within(dialog()).getByRole('link', { name: /Ask about this day/ })
    const href = ask.getAttribute('href')!
    expect(href.startsWith('/destiny-counselor?')).toBe(true)
    expect(href).toContain(`draft=${encodeURIComponent('What is Dec 20 good for, in my chart?')}`)
    expect(href).not.toContain('&q=')
    const caption = dialog().textContent ?? ''
    expect(caption).toContain('Each question uses 3 credits.')
    expect(caption).toContain('Your first 2 questions are free when you sign up.')
    fireEvent.click(ask)
    expect(trackFunnel).toHaveBeenCalledWith('calendar.counselor_day')
  })

  it('leaves the credit caption empty until the sign-in check finishes', async () => {
    ;(useSession as ReturnType<typeof vi.fn>).mockReturnValue({
      status: 'loading',
      data: null,
      update: vi.fn(),
    })
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(dialog().textContent).not.toMatch(/credit/)
  })

  it('drops the sign-up line for signed-in people', async () => {
    ;(useSession as ReturnType<typeof vi.fn>).mockReturnValue({
      status: 'authenticated',
      data: { user: { id: 'u1' } },
      update: vi.fn(),
    })
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(dialog().textContent).not.toContain('free when you sign up')
  })

  it('carries the drawn person to the counselor when given', async () => {
    render(
      <FortuneCalendar
        model={makeModel()}
        counselorBirth={{
          birthDate: '1995-02-09',
          birthTime: '06:40',
          birthTimeUnknown: false,
          gender: 'male',
          latitude: 37.5665,
          longitude: 126.978,
          timeZone: 'Asia/Seoul',
        }}
      />
    )
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    openDayFold()
    const href = within(dialog())
      .getByRole('link', { name: /Ask about this day/ })
      .getAttribute('href')!
    expect(href).toContain('1995-02-09')
    expect(href).toContain('draft=')
  })

  it('offers Google and a calendar file, with no birth details in either', async () => {
    const createObjectURL = vi.fn(() => 'blob:x')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    openDayFold()
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Add this day to my calendar' }))
    const g = within(dialog()).getByRole('link', { name: /Google Calendar/ })
    const gHref = g.getAttribute('href')!
    expect(gHref.startsWith('https://calendar.google.com/calendar/render?')).toBe(true)
    expect(gHref).toContain('dates=20261220%2F20261221')
    expect(gHref).not.toMatch(/1995|06%3A40|Seoul/)
    // 고정 안내 줄 — 읽기는 경향이지 약속이 아니다(Google 메모 · .ics 둘 다).
    const details = new URL(gHref).searchParams.get('details') ?? ''
    expect(details.split('\n')).toContain('A reading is a tendency, not a promise.')
    // 성장 계획 #2 — 마지막 줄은 내 달 전체로 돌아오는 링크(출생 값 없음).
    expect(details.split('\n').at(-1)).toBe(
      'Your full month: destinypal.com/calendar?utm_source=ics'
    )
    fireEvent.click(within(dialog()).getByRole('button', { name: /Apple or Outlook/ }))
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0]
    expect(blob.type).toBe('text/calendar;charset=utf-8')
    const ics = await readBlob(blob)
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220')
    expect(ics).toContain('DTEND;VALUE=DATE:20261221')
    expect(ics.replace(/\r\n /g, '')).toContain('A reading is a tendency\\, not a promise.')
    expect(ics.replace(/\r\n /g, '')).toContain(
      'URL:https://destinypal.com/calendar?utm_source=ics&utm_medium=cal_file'
    )
    expect(ics).not.toMatch(/1995|06:40|Seoul/)
    expect(trackFunnel).toHaveBeenCalledWith('calendar.add_to_calendar')
    expect(screen.getByRole('status').textContent).toContain('Calendar file saved')
  })
})

describe('other months', () => {
  it('sends only the server-given birth fields, never the address bar query', async () => {
    window.history.replaceState(
      null,
      '',
      '/calendar?name=Jane&place=Somewhere&utm_source=x&date=1990-01-01'
    )
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => ({
        data: { month: makeMonth(new URL(url, 'http://x').searchParams.get('ym')!) },
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const url = new URL(fetchMock.mock.calls[0][0], 'http://x')
    // 계산 필드(없음) + 달 + 이 화면이 센 존(vtz)만.
    expect([...url.searchParams.keys()]).toEqual(['ym', 'vtz'])
    expect(url.searchParams.get('vtz')).toBe('Asia/Seoul')
    window.history.replaceState(null, '', '/')
  })

  it('ignores a late month response after the person moved elsewhere', async () => {
    let resolve: (v: unknown) => void = () => {}
    const fetchMock = vi.fn(
      () =>
        new Promise((r) => {
          resolve = r
        })
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('button', { name: 'Next month' }).getAttribute('aria-busy')).toBe(
      'true'
    )
    // 1월을 읽는 중에 이전 달 — 1월에서 센 이전 달 = 12월(이미 있음)로 바로 돌아온다.
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('December 2026')
    await act(async () => {
      resolve({ ok: true, json: async () => ({ data: { month: makeMonth('2027-01') } }) })
    })
    // 늦게 온 1월은 화면을 바꾸지 않는다(받은 달은 기억해서 다음엔 요청 없이 연다).
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('December 2026')
    expect(screen.queryByRole('status', { name: /Reading/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('January 2027')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('counts a second Next tap from the month still loading', async () => {
    const pending = new Map<string, (v: unknown) => void>()
    const fetchMock = vi.fn(
      (url: string) =>
        new Promise((r) => {
          pending.set(new URL(url, 'http://x').searchParams.get('ym')!, r)
        })
    )
    vi.stubGlobal('fetch', fetchMock)
    render(<FortuneCalendar model={makeModel()} />)
    const next = screen.getByRole('button', { name: 'Next month' })
    fireEvent.click(next)
    fireEvent.click(next)
    const asked = fetchMock.mock.calls.map((c) => new URL(c[0], 'http://x').searchParams.get('ym'))
    expect(asked).toEqual(['2027-01', '2027-02'])
    // 1월이 늦게 와도 화면은 2월을 기다린다.
    await act(async () => {
      pending.get('2027-01')!({
        ok: true,
        json: async () => ({ data: { month: makeMonth('2027-01') } }),
      })
    })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('December 2026')
    await act(async () => {
      pending.get('2027-02')!({
        ok: true,
        json: async () => ({ data: { month: makeMonth('2027-02') } }),
      })
    })
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('February 2027')
    )
  })

  it('does not show a stale failure on top of the month now shown', async () => {
    let reject: (e: unknown) => void = () => {}
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise((_r, j) => {
            reject = j
          })
      )
    )
    render(<FortuneCalendar model={makeModel()} />)
    // 11월(없음)을 읽는 중에 다음 달 — 11월에서 센 다음 달 = 12월로 바로 돌아온다.
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    await act(async () => {
      reject(new Error('boom'))
    })
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('December 2026')
    expect(screen.queryByText("Couldn't load that month. Try again.")).toBeNull()
  })

  it('fetches the next month with the override query and shows it', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => ({
        data: { month: makeMonth(new URL(url, 'http://x').searchParams.get('ym')!) },
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    render(
      <FortuneCalendar model={makeModel()} fetchParams={{ date: '1995-02-09', tz: 'Asia/Seoul' }} />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('January 2027')
    )
    const url = new URL(fetchMock.mock.calls[0][0], 'http://x')
    expect(url.pathname).toBe('/api/calendar/month')
    expect(url.searchParams.get('ym')).toBe('2027-01')
    expect(url.searchParams.get('date')).toBe('1995-02-09')
    // 다른 달에선 Today 버튼이 보이고, 누르면 돌아온다(다시 받지 않는다).
    fireEvent.click(screen.getByRole('button', { name: 'Today' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('December 2026')
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('January 2027')
    expect(fetchMock.mock.calls.filter((c) => String(c[0]).includes('ym=2027-01'))).toHaveLength(1)
  })

  it('prefetches next month once when the page goes idle on the current month', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => ({
        data: { month: makeMonth(new URL(url, 'http://x').searchParams.get('ym')!) },
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    const idle: Array<() => void> = []
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => idle.push(cb))
    vi.stubGlobal('cancelIdleCallback', vi.fn())
    render(<FortuneCalendar model={makeModel()} />)
    expect(fetchMock).not.toHaveBeenCalled()
    await act(async () => {
      idle.splice(0).forEach((cb) => cb())
    })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    expect(new URL(fetchMock.mock.calls[0][0], 'http://x').searchParams.get('ym')).toBe('2027-01')
    // 받아 둔 달은 다시 묻지 않는다 — 'Next' 는 요청 없이 바로 열린다.
    await act(async () => {
      idle.splice(0).forEach((cb) => cb())
    })
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('January 2027')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does not prefetch on idle with data saver on, or when next month is out of range', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const idle: Array<() => void> = []
    vi.stubGlobal('requestIdleCallback', (cb: () => void) => idle.push(cb))
    vi.stubGlobal('navigator', { ...navigator, connection: { saveData: true } })
    const { unmount } = render(<FortuneCalendar model={makeModel()} />)
    expect(idle).toHaveLength(0)
    unmount()
    vi.stubGlobal('navigator', { ...navigator, connection: { effectiveType: '4g' } })
    render(<FortuneCalendar model={makeModel({ maxYm: '2026-12' })} />)
    expect(idle).toHaveLength(0)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('says so when a month fails to load', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({ error: { message: 'boom' } }) }))
    )
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    await waitFor(() =>
      expect(screen.getByText("Couldn't load that month. Try again.")).toBeTruthy()
    )
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('December 2026')
  })

  it('stays inside the 12-month range', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<FortuneCalendar model={makeModel({ maxYm: '2026-12' })} />)
    const next = screen.getByRole('button', { name: 'Next month' })
    expect(next.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(next)
    expect(screen.getByText('The calendar goes up to 12 months from today.')).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('today after midnight', () => {
  it('moves Today forward when the birthplace date turns over while the tab stays open', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    // 23:59 Seoul on Dec 11 — 1분 뒤 Seoul 은 Dec 12.
    vi.setSystemTime(new Date('2026-12-11T14:59:30Z'))
    try {
      render(<FortuneCalendar model={makeModel()} />)
      expect(cell('2026-12-11').getAttribute('aria-current')).toBe('date')
      act(() => {
        vi.advanceTimersByTime(60_000)
      })
      expect(cell('2026-12-12').getAttribute('aria-current')).toBe('date')
      expect(cell('2026-12-11').getAttribute('aria-current')).toBeNull()
      expect(cell('2026-12-11').getAttribute('aria-label')).toContain(', passed:')
    } finally {
      vi.useRealTimers()
    }
  })

  it('never moves Today back when the device clock is behind', () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    vi.setSystemTime(new Date('2026-12-09T03:00:00Z'))
    try {
      render(<FortuneCalendar model={makeModel()} />)
      act(() => {
        vi.advanceTimersByTime(60_000)
      })
      expect(cell('2026-12-11').getAttribute('aria-current')).toBe('date')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the chosen day under the month (phones)', () => {
  const months = [makeMonth('2026-12', { acts: true })]
  const card = () => screen.getByTestId('day-card')

  it('shows today until somebody taps another day, right after the month', async () => {
    render(<FortuneCalendar model={makeModel({ months })} />)
    expect(card().getAttribute('aria-label')).toBe('Friday, December 11')
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(card().getAttribute('aria-label')).toBe('Sunday, December 20')
    expect(within(card()).getByRole('heading', { level: 2, hidden: true }).textContent).toBe(
      'Best day to ask a favor'
    )
  })

  it('has no buttons but the fold, and fills the fold when it is opened first', () => {
    render(<FortuneCalendar model={makeModel({ months })} />)
    expect(card().querySelectorAll('button, a')).toHaveLength(0)
    const fold = card().querySelector<HTMLDetailsElement>('details')!
    fold.open = true
    fireEvent(fold, new Event('toggle'))
    expect(within(fold).getByRole('button', { name: 'Share this day' })).toBeTruthy()
    expect(fold.textContent).toContain('Reasons in detail')
    expect(trackFunnel).toHaveBeenCalledWith('calendar.why_open')
  })

  it('is not there for a month stored before the thirteen kinds', () => {
    render(
      <FortuneCalendar model={makeModel({ months: [makeMonth('2026-12', { acts: 'old' })] })} />
    )
    expect(screen.queryByTestId('day-card')).toBeNull()
    expect(document.querySelector('[data-kind]')).toBeNull()
  })
})

describe('month action row (own calendar only)', () => {
  it('sits under the day with Share my December and Add good days, plus the share note', () => {
    render(
      <FortuneCalendar model={makeModel({ months: [makeMonth('2026-12', { acts: true })] })} />
    )
    const row = document.querySelector<HTMLElement>(`.${styles.monthActions}`)!
    expect(monthCard().nextElementSibling).toBe(screen.getByTestId('day-card'))
    expect(screen.getByTestId('day-card').nextElementSibling).toBe(row)
    const share = within(row).getByRole('button', { name: 'Share my December' })
    expect(share.getAttribute('data-share')).toBe('month')
    const add = within(row).getByRole('button', { name: "Add December's good days to my calendar" })
    expect(add.getAttribute('data-add')).toBe('month')
    expect(row.textContent).toContain(
      'It sends your marks and these words: “Sunday, December 20 is my best day to ask a favor. What’s yours for?” Not your name or birthday.'
    )
  })

  it('the example month has no action row and no share buttons', async () => {
    render(<FortuneCalendar model={makeModel({ sample: true })} />)
    expect(document.querySelector(`.${styles.monthActions}`)).toBeNull()
    expect(document.querySelector('[data-share]')).toBeNull()
    expect(screen.queryByRole('button', { name: /good days to my calendar/ })).toBeNull()
  })

  it("exports the month's good days from today as one calendar file", async () => {
    const createObjectURL = vi.fn(() => 'blob:x')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    const model = makeModel()
    render(<FortuneCalendar model={model} />)
    fireEvent.click(screen.getByRole('button', { name: "Add December's good days to my calendar" }))
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const ics = await readBlob((createObjectURL.mock.calls[0] as unknown as [Blob])[0])
    const want = model.months[0].days
      .filter((d) => (d.k === 'good' || d.k === 'best') && d.iso >= model.todayIso)
      .map((d) => d.iso.replace(/-/g, ''))
    const got = [...ics.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((x) => x[1])
    expect(want.length).toBeGreaterThan(0)
    expect(got).toEqual(want)
    // 칸에 그려진 좋은 날 · 최고의 날(오늘부터)과 같은 날들.
    const drawn = [
      ...document.querySelectorAll<HTMLElement>('[data-mark="good"],[data-mark="best"]'),
    ]
      .map((c) => c.getAttribute('data-iso')!)
      .filter((iso) => iso >= model.todayIso)
      .map((iso) => iso.replace(/-/g, ''))
    expect(got).toEqual(drawn)
    const unfolded = ics.replace(/\r\n /g, '')
    expect(unfolded.split('A reading is a tendency\\, not a promise.').length - 1).toBe(want.length)
    expect(ics).not.toMatch(/1995|06:40|Seoul/)
    expect(trackFunnel).toHaveBeenCalledWith('calendar.add_to_calendar')
    expect(screen.getByRole('status').textContent).toContain(`Saved ${want.length} good days`)
  })

  it('leaves Add good days out when none are left and the next month is not here yet', () => {
    const model = makeModel({ months: [makeMonth('2026-12', { allEasy: true })] })
    render(<FortuneCalendar model={model} />)
    expect(document.querySelector('[data-add="month"]')).toBeNull()
    expect(screen.getByRole('button', { name: 'Share my December' })).toBeTruthy()
  })

  it('late in a month without a good day left, line and buttons turn to the next month', async () => {
    const createObjectURL = vi.fn(() => 'blob:x')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() }))
    const months = [makeMonth('2026-12', { acts: true }), makeMonth('2027-01', { acts: true })]
    // The last good day of the fixture is the 29th.
    const model = makeModel({ todayIso: '2026-12-30', months })
    render(<FortuneCalendar model={model} />)
    expect(screen.getByRole('heading', { name: 'December 2026' })).toBeTruthy()
    expect(document.querySelector(`.${styles.plan}`)!.textContent).toMatch(
      /^In January, Wednesday the 20th is your best day to ask a favor\. /
    )
    const row = document.querySelector<HTMLElement>(`.${styles.monthActions}`)!
    expect(within(row).getByRole('button', { name: 'Share my January' })).toBeTruthy()
    expect(row.textContent).toContain('“Wednesday, January 20 is my best day to ask a favor.')
    fireEvent.click(within(row).getByRole('button', { name: /^Add January/ }))
    const ics = await readBlob((createObjectURL.mock.calls[0] as unknown as [Blob])[0])
    const got = [...ics.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((x) => x[1])
    expect(got).toHaveLength(months[1].counts.good)
    expect(got.every((x) => x.startsWith('202701'))).toBe(true)
  })
})

describe('footer', () => {
  const how = () =>
    document.querySelector<HTMLDetailsElement>(`.${styles.foot} details.${styles.fold}`)!

  it('folds how it works and the clock line into one closed fold', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const f = how()
    expect(f.open).toBe(false)
    expect(f.querySelector(':scope > summary')!.textContent!.trim()).toBe('How this calendar works')
    expect(f.textContent).toContain(
      'DestinyPal reads your Korean astrology (saju, from your birth date and hour)'
    )
    // Where the reader is, not where they were born: that is what 'today' and the hours are about.
    expect(f.textContent).toContain('Days and hours are in your local time (Seoul).')
    // The one link that belonged to no sentence is gone.
    expect(within(f).queryByRole('link', { name: 'Your bigger picture' })).toBeNull()
    expect(within(f).queryByRole('link', { name: 'Make yours, free' })).toBeNull()
  })

  it('links a sample visitor to their own calendar from the fold', () => {
    render(<FortuneCalendar model={makeModel({ sample: true })} />)
    const f = how()
    expect(f.textContent).toContain(
      'This example is a made-up person born Feb 9, 1995, 6:40 AM in Seoul.'
    )
    expect(within(f).getByRole('link', { name: 'Make yours, free' }).getAttribute('href')).toBe(
      '/calendar'
    )
    expect(f.textContent).toContain('Days and hours are in your local time (Seoul).')
    expect(screen.queryByRole('link', { name: 'Your bigger picture' })).toBeNull()
  })

  it('the example seen from elsewhere follows the viewer clock and names its own birth city', () => {
    render(<FortuneCalendar model={makeLaViewerModel({ sample: true })} />)
    expect(how().textContent).toContain(
      'Days and hours are in your local time (US Pacific). The example’s birth chart uses the clock at the birthplace (Seoul time).'
    )
  })
})

describe('date basis (where you are now)', () => {
  const clockDialog = () =>
    screen.getByRole('dialog', { name: 'Which clock should your calendar use?' })
  const changeBtn = () =>
    screen.getByRole('button', { name: 'Change which clock the calendar uses' })

  it('a viewer born where they are has nothing to switch and reads one short clock line', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(
      screen.queryByRole('button', { name: 'Change which clock the calendar uses' })
    ).toBeNull()
    expect(
      screen.queryByRole('dialog', { name: 'Which clock should your calendar use?' })
    ).toBeNull()
    const foot = screen.getByTestId('calendar-foot').textContent
    expect(foot).toContain('Days and hours are in your local time (Seoul).')
    expect(foot).not.toContain('birthplace')
  })

  it('says so on the very first visit too, when only the browser knows the clock', () => {
    // No cookie and no header yet: the server counts on the birthplace and calls it 'born'.
    const model = makeModel()
    model.dayBasis = { ...model.dayBasis, role: 'born', hereInput: null }
    const { unmount } = render(<FortuneCalendar model={model} />)
    expect(screen.getByTestId('calendar-foot').textContent).toContain(
      'Days and hours are in your local time (Seoul).'
    )
    unmount()
    // Another clock than the device's stays named as the birthplace.
    deviceTz = 'America/Los_Angeles'
    render(<FortuneCalendar model={model} />)
    expect(screen.getByTestId('calendar-foot').textContent).toContain(
      'Days follow Seoul time, where you were born.'
    )
  })

  it('a Seoul-born viewer in Los Angeles reads US Pacific time, with the birth chart from Seoul', async () => {
    deviceTz = 'America/Los_Angeles'
    render(<FortuneCalendar model={makeLaViewerModel()} />)
    const foot = screen.getByTestId('calendar-foot').textContent ?? ''
    expect(foot).toContain(
      'Days and hours are in your local time (US Pacific). Your birth chart uses the clock at the birthplace (Seoul time).'
    )
    // 'Change' 는 꼬리 접힘 'How this calendar works' 안.
    expect(changeBtn().closest(`.${styles.foot} details.${styles.fold}`)).toBeTruthy()
    expect(changeBtn().textContent).toBe('Change')
    // 오늘은 LA 날짜.
    expect(cell('2026-12-10').getAttribute('aria-current')).toBe('date')

    // 시트: 기준 줄은 없다 · 가장 좋은 시간은 LA 시계로(접힘 'Hours and dates').
    fireEvent.click(cell('2026-12-12'))
    await flushFrames()
    expect(within(dialog()).queryByRole('button', { name: /where you are now/ })).toBeNull()
    expect(dialog().textContent).toContain('Best hours: 7:30 am – 11:30 am (US Pacific time).')
    expect(dialog().textContent).not.toContain('where you were born')
    // 기기 존이 서버가 쓴 존과 같다 — 새로 받지 않는다.
    expect(refresh).not.toHaveBeenCalled()
    expect(cookieOf('dp_tz')).toBe('America%2FLos_Angeles')
    fireEvent.keyDown(document, { key: 'Escape' })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300))
    })

    // 시계 고르기 — 지금 기준에 체크 · 포커스, Escape 는 고르기를 닫고 포커스는 연 버튼으로.
    fireEvent.click(changeBtn())
    await flushFrames()
    expect(clockDialog()).toBeTruthy()
    const here = within(clockDialog()).getByRole('radio', {
      name: 'Where I am now (US Pacific time)',
    })
    expect((here as HTMLInputElement).checked).toBe(true)
    expect(document.activeElement).toBe(here)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(
      screen.queryByRole('dialog', { name: 'Which clock should your calendar use?' })
    ).toBeNull()
    expect(document.activeElement).toBe(changeBtn())
    expect(cookieOf('dp_basis')).toBeNull()
  })

  it('switching to birthplace time saves the choice in a cookie and refreshes', async () => {
    deviceTz = 'America/Los_Angeles'
    render(<FortuneCalendar model={makeLaViewerModel()} />)
    fireEvent.click(changeBtn())
    await flushFrames()
    const box = clockDialog()
    expect(box.getAttribute('aria-modal')).toBe('true')
    // Tab 은 고르기 안에서 돈다(고른 라디오 → Cancel → Done → 다시 라디오).
    const done = within(box).getByRole('button', { name: 'Done' })
    done.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(document.activeElement).toBe(
      within(box).getByRole('radio', { name: 'Where I am now (US Pacific time)' })
    )
    fireEvent.click(within(box).getByRole('radio', { name: 'Where I was born (Seoul time)' }))
    expect(box.textContent).toContain(
      'Your birth chart always uses the clock where you were born (Seoul time).'
    )
    fireEvent.click(done)
    expect(cookieOf('dp_basis')).toBe('birth')
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('keeps the picked day when the clock change remounts the calendar', async () => {
    deviceTz = 'America/Los_Angeles'
    const { unmount } = render(<FortuneCalendar model={makeLaViewerModel()} />)
    fireEvent.click(cell('2026-12-03'))
    await flushFrames()
    fireEvent.keyDown(document, { key: 'Escape' })
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300))
    })
    fireEvent.click(changeBtn())
    await flushFrames()
    const box = clockDialog()
    // 시계를 바꾸면 표시도 바뀔 수 있다고 미리 말한다.
    expect(box.textContent).toContain(
      "The marks can change too, because each day is read for that place's date."
    )
    fireEvent.click(within(box).getByRole('radio', { name: 'Where I was born (Seoul time)' }))
    fireEvent.click(within(box).getByRole('button', { name: 'Done' }))
    expect(refresh).toHaveBeenCalledTimes(1)
    // 존이 바뀐 새 화면(page 의 key 가 바뀌어 새로 뜬다) — 고른 날이 그대로, 닫혀 있던 시트는 닫힌 채.
    unmount()
    const seoul = makeLaViewerModel({
      timeZone: 'Asia/Seoul',
      zone: 'Seoul',
      todayIso: '2026-12-11',
    })
    seoul.dayBasis = { ...seoul.dayBasis, basis: 'birth', role: 'born' }
    render(<FortuneCalendar model={seoul} />)
    await flushFrames()
    expect(dialog().hidden).toBe(true)
    expect(cell('2026-12-03').className).toContain(styles.isSel)
    expect(cell('2026-12-03').className).not.toContain(styles.selQuiet)
  })

  it('reopens the day sheet once when it was open as the clock changed', async () => {
    deviceTz = 'America/Los_Angeles'
    window.sessionStorage.setItem(
      'dp_cal_keep_day',
      JSON.stringify({ iso: '2026-12-03', open: true, from: 'America/Los_Angeles', at: Date.now() })
    )
    const seoul = makeLaViewerModel({
      timeZone: 'Asia/Seoul',
      zone: 'Seoul',
      todayIso: '2026-12-11',
    })
    seoul.dayBasis = { ...seoul.dayBasis, basis: 'birth', role: 'born' }
    const again = render(<FortuneCalendar model={seoul} />)
    await flushFrames()
    expect(dialog().hidden).toBe(false)
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Thursday, December 3')
    expect(cell('2026-12-03').className).toContain(styles.isSel)
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Close')
    // 한 번만 — 같은 존으로 새로 들어오면 시트는 닫힌 채로 시작한다.
    again.unmount()
    window.history.replaceState(null, '')
    render(<FortuneCalendar model={seoul} />)
    await flushFrames()
    expect(dialog().hidden).toBe(true)
  })

  it('does not reopen a day on a new visit in the same clock', async () => {
    deviceTz = 'America/Los_Angeles'
    window.sessionStorage.setItem(
      'dp_cal_keep_day',
      JSON.stringify({ iso: '2026-12-03', open: true, from: 'America/Los_Angeles', at: Date.now() })
    )
    render(<FortuneCalendar model={makeLaViewerModel()} />)
    await flushFrames()
    expect(dialog().hidden).toBe(true)
    expect(window.sessionStorage.getItem('dp_cal_keep_day')).toBeNull()
  })

  it('a stale saved day from long ago is ignored', async () => {
    deviceTz = 'America/Los_Angeles'
    window.sessionStorage.setItem(
      'dp_cal_keep_day',
      JSON.stringify({
        iso: '2026-12-03',
        open: true,
        from: 'Asia/Seoul',
        at: Date.now() - 600_000,
      })
    )
    render(<FortuneCalendar model={makeLaViewerModel()} />)
    await flushFrames()
    expect(dialog().hidden).toBe(true)
  })

  it('on desktop the kept day shows in the panel', async () => {
    deviceTz = 'America/Los_Angeles'
    setDesktop(true)
    window.sessionStorage.setItem(
      'dp_cal_keep_day',
      JSON.stringify({ iso: '2026-12-20', open: false, from: 'Asia/Seoul', at: Date.now() })
    )
    render(<FortuneCalendar model={makeLaViewerModel()} />)
    await flushFrames()
    expect(dialog().hidden).toBe(true)
    expect(within(panel()).getByText(/Sunday, December 20/)).toBeTruthy()
  })

  it('Cancel and the same choice change nothing', async () => {
    deviceTz = 'America/Los_Angeles'
    render(<FortuneCalendar model={makeLaViewerModel()} />)
    fireEvent.click(changeBtn())
    await flushFrames()
    fireEvent.click(
      within(clockDialog()).getByRole('radio', { name: 'Where I was born (Seoul time)' })
    )
    fireEvent.click(within(clockDialog()).getByRole('button', { name: 'Cancel' }))
    expect(cookieOf('dp_basis')).toBeNull()
    expect(document.activeElement).toBe(changeBtn())

    fireEvent.click(changeBtn())
    await flushFrames()
    // 다시 열면 지금 기준에서 시작한다.
    expect(
      (
        within(clockDialog()).getByRole('radio', {
          name: 'Where I am now (US Pacific time)',
        }) as HTMLInputElement
      ).checked
    ).toBe(true)
    fireEvent.click(within(clockDialog()).getByRole('button', { name: 'Done' }))
    expect(cookieOf('dp_basis')).toBeNull()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('switching back to where you are now also records the device zone', async () => {
    deviceTz = 'America/Los_Angeles'
    const model = makeLaViewerModel({
      timeZone: 'Asia/Seoul',
      zone: 'Seoul',
      todayIso: '2026-12-11',
    })
    model.dayBasis = { ...model.dayBasis, basis: 'birth', role: 'born' }
    render(<FortuneCalendar model={model} />)
    expect(screen.getByTestId('calendar-foot').textContent).toContain(
      'Days follow Seoul time, where you were born.'
    )
    // 태어난 곳을 골랐으면 기기 존이 달라도 새로 받지 않는다.
    expect(refresh).not.toHaveBeenCalled()
    fireEvent.click(changeBtn())
    await flushFrames()
    fireEvent.click(
      within(clockDialog()).getByRole('radio', { name: 'Where I am now (US Pacific time)' })
    )
    fireEvent.click(within(clockDialog()).getByRole('button', { name: 'Done' }))
    expect(cookieOf('dp_basis')).toBe('here')
    expect(cookieOf('dp_tz')).toBe('America%2FLos_Angeles')
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('corrects the server once when the device zone differs from what it used', async () => {
    // 서버는 IP 헤더로 LA 를 골랐는데, 기기는 뉴욕.
    deviceTz = 'America/New_York'
    const { unmount } = render(<FortuneCalendar model={makeLaViewerModel()} />)
    await flushFrames()
    expect(cookieOf('dp_tz')).toBe('America%2FNew_York')
    expect(refresh).toHaveBeenCalledTimes(1)
    unmount()
    // 같은 세션에서 다시 떠도(서버가 아직 그 존을 못 썼어도) 되풀이하지 않는다.
    render(<FortuneCalendar model={makeLaViewerModel()} />)
    await flushFrames()
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('a legacy device name that the server canonicalized is not a difference', async () => {
    deviceTz = 'Asia/Calcutta'
    const model = makeLaViewerModel({ timeZone: 'Asia/Kolkata', zone: 'Kolkata' })
    model.dayBasis = {
      ...model.dayBasis,
      hereZone: 'Asia/Kolkata',
      hereCity: 'Kolkata',
      hereInput: 'Asia/Calcutta',
    }
    render(<FortuneCalendar model={model} />)
    await flushFrames()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('a legacy device name is the same place even when the server used the IP header', async () => {
    // 헤더는 정식 이름('Asia/Kolkata')을 싣고, 기기는 옛 이름 — 서버가 보낸 옛 이름 목록으로 알아본다.
    deviceTz = 'Asia/Calcutta'
    const model = makeLaViewerModel({ timeZone: 'Asia/Kolkata', zone: 'Kolkata' })
    model.dayBasis = {
      ...model.dayBasis,
      hereZone: 'Asia/Kolkata',
      hereCity: 'Kolkata',
      hereInput: 'Asia/Kolkata',
      hereAliases: ['Asia/Calcutta'],
    }
    render(<FortuneCalendar model={model} />)
    await flushFrames()
    expect(refresh).not.toHaveBeenCalled()
  })

  it('other months are fetched in the same clock', async () => {
    deviceTz = 'America/Los_Angeles'
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => ({
        data: { month: makeMonth(new URL(url, 'http://x').searchParams.get('ym')!) },
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    render(<FortuneCalendar model={makeLaViewerModel()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const url = new URL(fetchMock.mock.calls[0][0], 'http://x')
    expect(url.searchParams.get('vtz')).toBe('America/Los_Angeles')
  })
})

// 성장 계획 #2 · #3 — 무료 2027 미리보기 교차 링크와 퍼널 이벤트(이름만, 예시 달은 세지 않음).
describe('growth: 2027 cross-link and funnel events', () => {
  beforeEach(() => resetFunnelOnceForTests())
  const shownCalls = () => trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.shown').length
  const monthFetch = () =>
    vi.fn(async (url: string) => ({
      ok: true,
      json: async () => ({
        data: { month: makeMonth(new URL(url, 'http://x').searchParams.get('ym')!) },
      }),
    }))

  it('the footer links to the free 2027 preview, outside the fold, only when the server passes yearHref', async () => {
    const { unmount } = render(<FortuneCalendar model={makeModel()} yearHref="/2027" />)
    const footerLink = document.querySelector(`.${styles.foot} a[data-cross="year"]`)
    expect(footerLink?.getAttribute('href')).toBe('/2027')
    expect(footerLink?.textContent).toBe('See your 2027. The first part is free.')
    // 접힘 밖 — 보이는 한 줄.
    expect(footerLink?.closest('details')).toBeNull()
    // 하루 시트에는 2027 링크가 없다(꼬리 하나만).
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(dialog().querySelector('a[data-cross="year"]')).toBeNull()
    unmount()
    render(<FortuneCalendar model={makeModel()} />)
    expect(document.querySelector('a[data-cross="year"]')).toBeNull()
    expect(screen.queryByRole('link', { name: /See your 2027/ })).toBeNull()
  })

  it('counts a click on the 2027 cross-link (name only, origin-only referrer), not on the sample month', async () => {
    const stop = (e: Event) => e.preventDefault()
    document.addEventListener('click', stop, true)
    try {
      const { unmount } = render(<FortuneCalendar model={makeModel()} yearHref="/2027" />)
      const footerLink = document.querySelector(
        `.${styles.foot} a[data-cross="year"]`
      ) as HTMLElement
      // 출생 쿼리가 담긴 이 주소가 다음 페이지의 referrer 로 가지 않게.
      expect(footerLink.getAttribute('referrerpolicy')).toBe('origin')
      fireEvent.click(footerLink)
      expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.year_click')).toEqual([
        ['calendar.year_click'],
      ])
      unmount()
      trackFunnel.mockClear()
      render(<FortuneCalendar model={makeModel({ sample: true })} yearHref="/2027" />)
      fireEvent.click(document.querySelector(`.${styles.foot} a[data-cross="year"]`) as HTMLElement)
      expect(trackFunnel).not.toHaveBeenCalledWith('calendar.year_click')
    } finally {
      document.removeEventListener('click', stop, true)
    }
  })

  it('counts "calendar shown" once per view, with the event name only', () => {
    const { rerender, unmount } = render(<FortuneCalendar model={makeModel()} />)
    expect(shownCalls()).toBe(1)
    rerender(<FortuneCalendar model={makeModel()} />)
    unmount()
    render(<FortuneCalendar model={makeModel()} />)
    expect(shownCalls()).toBe(1)
    for (const call of trackFunnel.mock.calls) expect(call).toHaveLength(1)
  })

  it('never counts the sample month as a shown calendar', () => {
    render(<FortuneCalendar model={makeModel({ sample: true })} />)
    expect(shownCalls()).toBe(0)
  })

  it('counts a month switch (name only), not on the sample month', async () => {
    vi.stubGlobal('fetch', monthFetch())
    const { unmount } = render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(trackFunnel).toHaveBeenCalledWith('calendar.month_switch')
    unmount()
    trackFunnel.mockClear()
    render(<FortuneCalendar model={makeModel({ sample: true })} />)
    const next = screen.getByRole('button', { name: 'Next month' })
    if (!(next as HTMLButtonElement).disabled) fireEvent.click(next)
    expect(trackFunnel).not.toHaveBeenCalledWith('calendar.month_switch')
  })

  it("counts opening 'More about this day' (name only), not on the sample month", async () => {
    const { unmount } = render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const why = within(dialog()).getByText('More about this day').closest('details')!
    why.open = true
    fireEvent(why, new Event('toggle'))
    expect(trackFunnel).toHaveBeenCalledWith('calendar.why_open')
    // 닫을 때는 세지 않는다.
    trackFunnel.mockClear()
    why.open = false
    fireEvent(why, new Event('toggle'))
    expect(trackFunnel).not.toHaveBeenCalledWith('calendar.why_open')
    unmount()
    render(<FortuneCalendar model={makeModel({ sample: true })} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const sampleWhy = within(dialog()).getByText('More about this day').closest('details')!
    sampleWhy.open = true
    fireEvent(sampleWhy, new Event('toggle'))
    expect(trackFunnel).not.toHaveBeenCalledWith('calendar.why_open')
  })
})

// The step after the free month (src/components/site/NextCard.tsx): which card stands there is chosen elsewhere.
describe('the card after the month', () => {
  const YEAR_HREF = '/2027?date=1992-04-08'
  const BIRTH = {
    birthDate: '1992-04-08',
    birthTime: '06:10',
    birthTimeUnknown: false,
    gender: 'female' as const,
  }
  const line = () => screen.queryByRole('link', { name: ui('yearLink', 'en') })
  const pressed = () =>
    vi.mocked(trackFunnelEvent).mock.calls.filter(([type]) => type === 'next_card_pressed')

  const stay = (e: Event) => e.preventDefault()
  beforeEach(async () => {
    document.addEventListener('click', stay, true)
    await import('@/lib/sales/cards') // the words come later in the page; here they are ready
  })

  async function show(card: string, { sample = false, birth = true, year = true } = {}) {
    vi.mocked(trackFunnelEvent).mockClear()
    const asked = vi.fn(async (url: unknown) =>
      String(url) === '/api/next-card'
        ? { ok: true, json: async () => ({ data: { cards: { calendar: card } } }) }
        : { ok: false, status: 404, json: async () => ({}) }
    )
    vi.stubGlobal('fetch', asked)
    // The end of the page is below the screen.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: 5000 } as DOMRect)
    render(
      <FortuneCalendar
        model={sample ? makeModel({ sample: true }) : makeModel()}
        counselorBirth={birth ? BIRTH : null}
        yearHref={year ? YEAR_HREF : undefined}
      />
    )
    await flushFrames()
    return asked.mock.calls.filter(([url]) => String(url) === '/api/next-card').length
  }
  afterEach(() => {
    document.removeEventListener('click', stay, true)
    vi.restoreAllMocks()
  })

  it('keeps the line to 2027 as the first card, and counts its press under both names', async () => {
    expect(await show('calendar_today')).toBe(1)
    expect(document.querySelector('[data-next-card]')).toBeNull()
    fireEvent.click(line()!)
    expect(trackFunnel).toHaveBeenCalledWith('calendar.year_click')
    expect(pressed()).toEqual([['next_card_pressed', { source: 'calendar_today' }]])
  })

  it('puts the 2027 card in the place of the line, with the same address', async () => {
    await show('calendar_year')
    expect(line()).toBeNull()
    const card = document.querySelector<HTMLElement>('[data-next-card="calendar_year"]')!
    const button = within(card).getByRole('link', { name: 'See your free preview' })
    expect(button.getAttribute('href')).toBe(YEAR_HREF)
    expect(button.getAttribute('referrerpolicy')).toBe('origin')
    fireEvent.click(button)
    expect(trackFunnel).toHaveBeenCalledWith('calendar.year_click')
    expect(pressed()).toEqual([['next_card_pressed', { source: 'calendar_year' }]])
  })

  it('takes the birth details along to the counselor and leaves the line to 2027 where it was', async () => {
    await show('calendar_ask')
    const card = document.querySelector<HTMLElement>('[data-next-card="calendar_ask"]')!
    const button = within(card).getByRole('link', { name: 'Ask a question' })
    expect(button.getAttribute('href')).toContain('1992-04-08')
    fireEvent.click(line()!)
    expect(pressed()).toEqual([])
    fireEvent.click(button)
    expect(trackFunnel).toHaveBeenCalledWith('calendar.counselor_cta')
    expect(pressed()).toEqual([['next_card_pressed', { source: 'calendar_ask' }]])
  })

  it('has no lever on the sample month, nor where the birthday is not known', async () => {
    for (const how of [{ sample: true }, { birth: false }]) {
      expect(await show('calendar_year', how)).toBe(0)
      fireEvent.click(line()!)
      expect(document.querySelector('[data-next-card]')).toBeNull()
      expect(trackFunnelEvent).not.toHaveBeenCalled()
      cleanup()
    }
  })

  it('never leads to 2027 when the page has no address for it', async () => {
    await show('calendar_year', { year: false })
    expect(document.querySelector('[data-next-card]')).toBeNull()
  })
})
