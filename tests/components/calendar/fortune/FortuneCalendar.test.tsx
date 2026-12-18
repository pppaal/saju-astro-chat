/**
 * 쉬운 달력 화면(FortuneCalendar) — 프로토타입의 모양 · 동작을 잠근다.
 *
 *  - 그리드: 일요일부터, 1일 앞 빈칸 = firstDow, 오늘 aria-current, 지난 날 표시, 범례 개수 = 표시 개수.
 *  - 제목은 달 이름 · 연도 두 덩이(긴 달 이름이 'January 2…' 로 잘리지 않게 CSS 가 감싼다).
 *  - 모바일: 날짜 → 바텀 시트(dialog), 닫기 버튼에 포커스, Escape · 배경으로 닫고 누른 칸으로 포커스.
 *  - 데스크톱: 시트 없이 오른쪽 패널이 그 날을 보인다.
 *  - 오늘이 아닌 날의 'today' → 'that day'.
 *  - 한 줄 바로 아래 'Why:' 한 문장 · 'What set …' 10점 막대(몫 문장과 같은 수), 근거 카드는 닫힌
 *    'See every reason' 접힘 안. 칩은 접힘 · almanac 접힘을 열고 그 줄을 강조한다. 점성에서 센 게
 *    없으면 'Not in the mark'. 몫 문장은 접힘 'How the mark was set' 에만. 'agree' 라는 말은 없다.
 *  - 접힘 순서는 날마다 같다: Your chart in plain words → … → For checking against an almanac(마지막).
 *  - 휴대폰: 오늘 카드가 달 격자 위, 머리줄은 'Best day left' — 지난 날을 부르지 않는다(audit F6).
 *  - 출생시각 미상: 페이지 안내 + 도움 되는 오행이 시각에 기대면 'Depends on your birth hour'.
 *  - 'Ask about this day' — 입력창만 채우는 상담사 링크 + 실제 상수에서 온 크레딧 안내.
 *  - 다른 달은 /api/calendar/month 로(override 쿼리 포함), 실패하면 안내.
 *  - 퍼널 이벤트엔 이름만(출생 정보 · 날짜 없음).
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, within, act, waitFor } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import FortuneCalendar from '@/components/calendar/fortune/FortuneCalendar'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'
import { dkeyAttr } from '@/components/calendar/fortune/DayRead'
import { makeLaViewerModel, makeModel, makeMonth } from './fixture'
import { resetFunnelOnceForTests } from '@/lib/metrics/funnelOnce'

const trackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))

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
      matches: desktop && q.includes('min-width: 1000px'),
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
      'dimmed',
      'sheetOn',
      'panel',
      'scrim',
      'mhead',
      'mname',
      'yr',
    ]) {
      expect(typeof (styles as Record<string, string>)[k], k).toBe('string')
      expect((styles as Record<string, string>)[k].length, k).toBeGreaterThan(0)
    }
  })

  it('titles the month in two pieces and lists Sunday-first weekday heads', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const h1 = screen.getByRole('heading', { level: 1 })
    expect(h1.textContent).toBe('December 2026')
    expect(h1.querySelectorAll('span')).toHaveLength(2)
    const heads = [...document.querySelectorAll(`.${styles.dow} span`)].map((s) => s.textContent)
    expect(heads).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
  })

  it('puts firstDow blanks before day 1 and one button per day', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const grid = screen.getByRole('group', { name: 'December 2026' })
    const kids = [...grid.children]
    expect(kids.slice(0, 2).every((k) => k.getAttribute('aria-hidden') === 'true')).toBe(true) // Tue
    expect(kids[2].getAttribute('data-iso')).toBe('2026-12-01')
    expect(grid.querySelectorAll('button[data-iso]')).toHaveLength(31)
  })

  it('marks today, past days and the selected day', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(cell('2026-12-11').getAttribute('aria-current')).toBe('date')
    expect(cell('2026-12-12').getAttribute('aria-current')).toBeNull()
    expect(cell('2026-12-10').className).toContain(styles.isPast)
    expect(cell('2026-12-12').className).not.toContain(styles.isPast)
    expect(cell('2026-12-11').className).toContain(styles.isSel)
  })

  it('labels each day with its date and state for screen readers', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(cell('2026-12-20').getAttribute('aria-label')).toBe('Sunday, December 20: Best day')
    expect(cell('2026-12-11').getAttribute('aria-label')).toBe(
      'Friday, December 11: Take-it-easy day (today)'
    )
    expect(cell('2026-12-09').getAttribute('aria-label')).toContain('New moon')
  })

  it('shows a holiday name with its soft hyphen in the cell, but reads it without one', () => {
    const model = makeModel()
    const month = model.months[0]
    const hol = month.events.find((e) => e.kind === 'holiday')!
    hol.label = 'Christ\u00ADmas'
    render(<FortuneCalendar model={model} />)
    const c = cell('2026-12-25')
    expect(c.getAttribute('aria-label')).toContain('Christmas')
    expect(c.getAttribute('aria-label')).not.toContain('\u00AD')
    expect(c.textContent).toContain('Christ\u00ADmas')
  })

  it('shows legend counts that equal the marks on the grid', () => {
    const model = makeModel()
    render(<FortuneCalendar model={model} />)
    const m = model.months[0]
    const count = (k: string) => document.querySelector(`li[data-kind="${k}"] b`)?.textContent
    expect(count('good')).toBe(
      String(m.days.filter((d) => d.k === 'good' || d.k === 'best').length)
    )
    expect(count('mixed')).toBe(String(m.days.filter((d) => d.k === 'mixed').length))
    expect(count('ordinary')).toBe(String(m.days.filter((d) => d.k === 'ordinary').length))
    expect(count('easy')).toBe(String(m.days.filter((d) => d.k === 'easy').length))
    expect(screen.getByText('For you, not the weather.')).toBeTruthy()
  })

  it('leaves the one <main> landmark to the site layout', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(document.querySelector('main')).toBeNull()
    expect(document.querySelector(`.${styles.layout}`)).toBeTruthy()
  })

  it('hides the Today button on the current month', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(screen.queryByRole('button', { name: 'Today' })).toBeNull()
  })

  it('shows the time-unknown note only when the birth time is unknown', () => {
    const { unmount } = render(<FortuneCalendar model={makeModel()} />)
    expect(screen.queryByText('No birth time? Your calendar still works.')).toBeNull()
    unmount()
    const r = render(<FortuneCalendar model={makeModel({ timeUnknown: true })} />)
    expect(screen.getByText('No birth time? Your calendar still works.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/depends on your birth hour, so treat/)
    const add = screen.getAllByRole('link', { name: 'Add your birth time' })[0]
    expect(add.getAttribute('href')).toBe('/profile')
    r.unmount()
    // The helpful element changes with the birth hour: say the marks are a rough guide.
    render(<FortuneCalendar model={makeModel({ timeUnknown: true, balanceStable: false })} />)
    expect(document.body.textContent).toMatch(
      "Your chart's balance depends on your birth hour, so treat the marks as a rough guide"
    )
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
    // 뒤 화면(달력 머리 · 본문 · 꼬리, 사이트의 건너뛰기 링크)은 inert, 시트 · 스크림은 아니다.
    expect(document.querySelector('header')!.inert).toBe(true)
    expect(document.querySelector<HTMLElement>(`.${styles.layout}`)!.inert).toBe(true)
    expect(document.querySelector('footer')!.inert).toBe(true)
    expect(skip.inert).toBe(true)
    expect(dialog().inert).toBeFalsy()
    expect(document.querySelector<HTMLElement>(`.${styles.scrim}`)!.inert).toBeFalsy()
    expect(document.body.style.overflow).toBe('hidden')

    // 마지막 → Tab → 처음, 처음 → Shift+Tab → 마지막(닫힌 details 안은 summary 만).
    const reachable = Array.from(
      dialog().querySelectorAll<HTMLElement>('a[href], button:not([disabled]), summary')
    ).filter((el) => {
      const closed = el.closest('details:not([open])')
      return !closed || (el.tagName === 'SUMMARY' && el.parentElement === closed)
    })
    const first = reachable[0]
    const last = reachable[reachable.length - 1]
    expect(reachable).toContain(close)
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
    expect(document.querySelector<HTMLElement>(`.${styles.layout}`)!.inert).toBe(false)
    expect(skip.inert).toBe(false)
    expect(document.body.style.overflow).toBe('')
  })

  it('returns focus to the grid cell of the day shown after moving inside the sheet', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    // 'The days after' 줄에서 다른 날로 — 그 버튼은 시트가 다시 그려지며 사라진다.
    const strip = within(dialog())
      .getAllByRole('button')
      .find((b) => /22/.test(b.textContent ?? ''))!
    fireEvent.click(strip)
    await flushFrames()
    expect(dialog().getAttribute('aria-label')).toBe('Day reading: Tuesday, December 22')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.activeElement).toBe(cell('2026-12-22'))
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
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    expect(within(dialog()).getByText(/both bring up work that day/)).toBeTruthy()
    expect(within(dialog()).queryByText(/both bring up work today/)).toBeNull()
    // 접힘의 주제 줄도 그날 시제로.
    expect(dialog().textContent).toContain("come from the day's saju theme")
    fireEvent.click(cell('2026-12-11'))
    await flushFrames()
    expect(within(dialog()).getByText(/both bring up work today/)).toBeTruthy()
    expect(dialog().textContent).toContain("come from today's saju theme")
    // 날짜와 오늘 배지는 읽을 때 붙지 않는다('December 11TODAY' 가 아니다).
    expect(dialog().textContent).toContain('Friday, December 11, TODAY')
    expect(dialog().textContent).not.toMatch(/\dTODAY/)
  })

  it('lists Good for and Try not to, never "Go easy on"', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const d = within(dialog())
    expect(d.getByText('Good for')).toBeTruthy()
    expect(d.getByText('Try not to')).toBeTruthy()
    expect(d.getByText('Skim what needs a close read')).toBeTruthy()
    expect(dialog().textContent).not.toMatch(/Go easy on/)
  })

  it('keeps the same fold order every day, Your chart in plain words first and the almanac fold last', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    for (const iso of ['2026-12-20', '2026-12-21']) {
      fireEvent.click(cell(iso))
      await flushFrames()
      const why = within(dialog()).getByText('Why this day?').closest('details')!
      const text = why.textContent ?? ''
      const order = [
        'Your chart in plain words',
        'What set the mark',
        'Also in the planets (not counted)',
        'Where each one lands',
        'How the mark was set',
        'In the background',
        'How the marks work',
        'For checking against an almanac',
      ].map((h) => text.indexOf(h))
      expect(
        order.every((i) => i > -1),
        `${iso} ${order}`
      ).toBe(true)
      expect([...order].sort((a, b) => a - b)).toEqual(order)
      const nested = why.querySelectorAll('details')
      expect(nested[nested.length - 1].textContent).toContain('For checking against an almanac')
      // The 4-in-10 base rate lives only in 'Where each one lands'; the old caption is gone.
      expect(dialog().textContent).not.toMatch(/Saju: today's Snake/)
      expect(
        within(why).getByRole('link', { name: 'How the calendar decides' }).getAttribute('href')
      ).toBe('/calendar/how')
    }
  })

  /** 'See every reason' 접힘(처음엔 닫힘)과 그 안의 근거 카드. */
  const every = () => within(dialog()).getByText('See every reason').closest('details')!
  const openEvery = () => {
    every().open = true
  }

  it('puts a plain Why sentence and the What set dots right under the day sentence', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const text = dialog().textContent ?? ''
    const line = text.indexOf('both bring up work that day')
    const why = text.indexOf('Why: In saju,')
    const dots = within(dialog()).getByRole('img', {
      name: 'What set this day: about 9 of 10 parts Korean saju, 1 from the planets',
    })
    const seeAll = text.indexOf('See every reason')
    // 한 줄 → 'Why:' → 10점 막대 → 'See every reason' → 전체 Good for 목록. 'Good for:' 한 줄은
    // 따로 없다(목록이 바로 아래라 같은 말이 두 번 붙어 나왔다).
    expect(line).toBeGreaterThan(-1)
    expect(why).toBeGreaterThan(line)
    expect(text.indexOf('What set this day:')).toBeGreaterThan(why)
    expect(seeAll).toBeGreaterThan(text.indexOf('What set this day:'))
    expect(text.indexOf('Good for')).toBeGreaterThan(seeAll)
    expect(text).not.toContain('Good for:')
    // 같은 몫(sajuParts 9): 찬 점 9 · 빈 점 1, 그 옆에 두 수(열을 나눈 몫이라는 걸 보인다).
    expect(dots.querySelectorAll(`.${styles.dotSaju}`)).toHaveLength(9)
    expect(dots.querySelectorAll(`.${styles.dotAstro}`)).toHaveLength(1)
    expect(dots.textContent).toBe('What set this day:Korean saju91planets')
    // 끝말 · 수 · 점 · 수 · 끝말은 한 덩어리(줄바꿈 없음).
    expect(dots.querySelector(`.${styles.wsBar}`)!.textContent).toBe('Korean saju91planets')
    // 'agree' 배지 · 물음 없음.
    expect(text).not.toMatch(/\bagree/i)
  })

  it("keeps every reason in a closed 'See every reason' fold", async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const fold = every()
    expect(fold.open).toBe(false)
    // <details>/<summary>: 키보드로 여는 기본 요소.
    expect(fold.querySelector(':scope > summary')!.textContent).toContain('See every reason')
    openEvery()
    // 근거 카드의 이름은 눈에 보이는 접힘 제목과 같다.
    const card = within(fold).getByRole('region', { name: 'See every reason' })
    const c = within(card)
    expect(c.getByText('More lifted the day than pulled it down.')).toBeTruthy()
    expect(c.getByText('From your saju')).toBeTruthy()
    expect(c.getByText('Big lift')).toBeTruthy()
    expect(c.getByText('Medium pull')).toBeTruthy()
    expect(c.getByRole('img', { name: /lift/i })).toBeTruthy()
    // Astrology counted on the 20th (fixture: even days).
    expect(c.getByText('Moon in harmony with your birth Venus')).toBeTruthy()
    expect(c.queryByText('Not in the mark')).toBeNull()
    // The share sentence is no longer on the card; the dots replace it.
    expect(card.textContent).not.toMatch(/parts saju/)
    // No Hangul or Hanja on the card.
    expect(card.textContent).not.toMatch(/[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff]/)
  })

  it("says 'Not in the mark' when nothing from astrology counted", async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-21'))
    await flushFrames()
    openEvery()
    const card = within(within(dialog()).getByRole('region', { name: 'See every reason' }))
    expect(card.getByText('Nothing from astrology counted')).toBeTruthy()
    expect(card.getByText('Not in the mark')).toBeTruthy()
    expect(within(dialog()).getByText('Nothing from astrology made the top 8.')).toBeTruthy()
    const dots = within(dialog()).getByRole('img', {
      name: 'What set this day: all Korean saju, none from the planets',
    })
    expect(dots.querySelectorAll(`.${styles.dotSaju}`)).toHaveLength(10)
    // 다 찬 날도 '10 · 0' 으로 몫임을 보인다(10점 만점 점수로 읽히지 않게).
    expect(dots.querySelector(`.${styles.wsBar}`)!.textContent).toBe('Korean saju100planets')
    expect(within(dialog()).getByText(/the planets add too little to count/)).toBeTruthy()
  })

  it('keeps the share sentence in the fold only, with the same number as the dots', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const hits = within(dialog()).getAllByText('About 9 of 10 parts saju, 1 part astrology.')
    expect(hits).toHaveLength(1)
    expect(hits[0].closest('details')!.textContent).toContain('How the mark was set')
    const filled = dialog().querySelectorAll(`[role="img"] .${styles.dotSaju}`)
    expect(filled).toHaveLength(9)
  })

  it('a reason chip opens the fold and the almanac fold, and highlights its row', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const why = within(dialog()).getByText('Why this day?').closest('details')!
    expect(why.open).toBe(false)
    openEvery()
    const chip = within(dialog()).getByRole('button', {
      name: /^Dragon day rubs against your birth-year Pig .*Medium pull\. Show where this comes from$/,
    })
    fireEvent.click(chip)
    await flushFrames()
    expect(why.open).toBe(true)
    const det = Array.from(why.querySelectorAll('details')).pop()!
    expect(det.open).toBe(true)
    // data-dkey 는 엔진 키를 인코딩한 값 — DOM 속성에 한자가 남지 않는다.
    const row = det.querySelector<HTMLElement>(`[data-dkey="${dkeyAttr('rel:辰|year|b')}"]`)!
    expect(row.getAttribute('data-dkey')).not.toMatch(/[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff]/)
    expect(row.className).toContain(styles.hl)
    expect(document.activeElement).toBe(row)
    // Only that row is highlighted.
    expect(det.querySelector('[data-dkey="stem"]')!.className).not.toContain(styles.hl)
    expect(row.nextElementSibling!.className).toContain(styles.hl)
    expect(row.nextElementSibling!.textContent).toContain(
      'Dragon day rubs against your birth-year Pig'
    )
  })

  it('no birth time: hours stay when the helpful element is stable, else say it depends', async () => {
    const { unmount } = render(<FortuneCalendar model={makeModel({ timeUnknown: true })} />)
    // Dec 21 has hours in the fixture (d % 3 === 0).
    fireEvent.click(cell('2026-12-21'))
    await flushFrames()
    expect(within(dialog()).getByText(/7:30 am – 11:30 am/)).toBeTruthy()
    expect(dialog().textContent).toContain('these hours hold without your birth time')
    unmount()
    const month = makeMonth('2026-12')
    for (const d of month.days) d.hours = null
    render(
      <FortuneCalendar
        model={makeModel({ timeUnknown: true, balanceStable: false, months: [month] })}
      />
    )
    fireEvent.click(cell('2026-12-21'))
    await flushFrames()
    expect(within(dialog()).getByText(/Depends on your birth hour/)).toBeTruthy()
    expect(within(dialog()).getByRole('link', { name: 'Add it' }).getAttribute('href')).toBe(
      '/profile'
    )
  })

  it('reports opening a day with the event name only', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    expect(trackFunnel).toHaveBeenCalledWith('calendar.day_open')
    for (const call of trackFunnel.mock.calls) expect(call).toHaveLength(1)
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
})

describe('ask and add to calendar', () => {
  it('links to the counselor with the question prefilled and honest credit copy', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const ask = within(dialog()).getByRole('link', { name: /Ask about this day/ })
    const href = ask.getAttribute('href')!
    expect(href.startsWith('/destiny-counselor?')).toBe(true)
    expect(href).toContain(`draft=${encodeURIComponent('What is Dec 20 good for, in my chart?')}`)
    expect(href).not.toContain('&q=')
    const caption = dialog().textContent ?? ''
    expect(caption).toContain('Each question uses 1 credit.')
    expect(caption).toContain('Your first 5 questions are free when you sign up.')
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
    fireEvent.click(within(dialog()).getByRole('button', { name: /Add to calendar/ }))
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
      expect(cell('2026-12-11').getAttribute('aria-label')).toContain('(passed)')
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

describe('month report and best days', () => {
  it('lists upcoming good days first and fills with passed ones only when short', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const sec = screen
      .getByRole('heading', { name: 'Your best days in December' })
      .closest('section')!
    const rows = Array.from(sec.querySelectorAll('ul button'))
    const m = makeModel().months[0]
    const upcoming = m.days.filter(
      (d) => (d.k === 'good' || d.k === 'best') && d.iso >= '2026-12-11'
    )
    expect(upcoming.length).toBeGreaterThanOrEqual(5)
    expect(rows).toHaveLength(5)
    // 지난 날은 하나도 없다 — 다가오는 좋은 날이 5개 이상이니까.
    expect(sec.textContent).not.toMatch(/already passed/)
  })

  it('titles the report by count, without a verdict word', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const m = makeModel().months[0]
    expect(
      screen.getByRole('heading', { name: `${m.counts.good} good days in December` })
    ).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/A (smooth|slower|mixed|even) month/)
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
    const unfolded = ics.replace(/\r\n /g, '')
    expect(unfolded.split('A reading is a tendency\\, not a promise.').length - 1).toBe(want.length)
    expect(ics).not.toMatch(/1995|06:40|Seoul/)
    expect(trackFunnel).toHaveBeenCalledWith('calendar.add_to_calendar')
  })

  it('disables Add good days when none are left', () => {
    const model = makeModel({ months: [makeMonth('2026-12', { allEasy: true })] })
    render(<FortuneCalendar model={model} />)
    const btn = screen.getByRole('button', { name: "Add December's good days to my calendar" })
    expect((btn as HTMLButtonElement).disabled).toBe(true)
  })

  it('dims days that do not suit the picked activity', () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(screen.getByRole('button', { name: 'People' }))
    // 지난 날 · 좋은 날이 아닌 날은 흐리게.
    expect(cell('2026-12-04').className).toContain(styles.dimmed)
    expect(cell('2026-12-01').className).toContain(styles.dimmed)
  })
})

describe('today first and best day left (phones)', () => {
  const mline = () =>
    document.querySelector<HTMLElement>(`section[aria-labelledby="fc-mtitle"] .${styles.mline}`)!
  const todayCard = () => screen.getByRole('region', { name: 'Today' })
  const monthCard = () =>
    document.querySelector<HTMLElement>('section[aria-labelledby="fc-mtitle"]')!

  it('puts the Today card above the month grid and the 7-day strip below it', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const card = todayCard()
    expect(
      card.compareDocumentPosition(monthCard()) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    const week = screen.getByRole('heading', { name: 'Next 7 days' }).closest('section')!
    expect(
      monthCard().compareDocumentPosition(week) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    // 짧은 오늘 카드: 등급 · 한 줄 · 'Why:' · 10점 막대 · 다음 좋은 날. Good for · Try not to 는 시트에.
    expect(within(card).queryByText('Good for')).toBeNull()
    expect(card.textContent).toMatch(/Why: In saju, /)
    expect(
      within(card)
        .getByRole('img', { name: /^What set today: / })
        .querySelectorAll('i')
    ).toHaveLength(10)
    expect(card.textContent).not.toMatch(/See every reason|Why this mark/)
    expect(within(card).queryByText('Next 7 days')).toBeNull()
    // 위 · 아래 래퍼는 넓은 화면에서 숨는 todayWrap.
    expect(card.parentElement!.className).toBe(styles.todayWrap)
  })

  it('opens the next good day from the Today card', async () => {
    // 12월 11일은 fixture 에서 좋은 날이 아니다 → 다음 좋은 날 줄이 있다.
    const model = makeModel()
    const today = model.months[0].days.find((d) => d.iso === model.todayIso)!
    expect(['good', 'best']).not.toContain(today.k)
    render(<FortuneCalendar model={model} />)
    const next = within(todayCard()).getByRole('button', { name: /^Next good day/ })
    const want = model.months[0].days.find(
      (d) => d.iso > model.todayIso && (d.k === 'good' || d.k === 'best')
    )!
    expect(next.textContent).toContain(`Dec ${want.d}`)
    fireEvent.click(next)
    await flushFrames()
    expect(dialog().textContent).toContain(`December ${want.d}`)
  })

  it('names the best day left in the header, never a passed day', () => {
    render(<FortuneCalendar model={makeModel()} />)
    // fixture: 최고의 날 20일(일요일), 오늘 11일.
    expect(mline().textContent).toBe('Best day left: Sun, Dec 20 · Seoul time')
    expect(mline().querySelector('b')!.textContent).toBe('Sun, Dec 20')
  })

  it('when the best day has passed, names the top good day still ahead', () => {
    const month = makeMonth('2026-12', { best: 5 })
    const model = makeModel({ months: [month] })
    render(<FortuneCalendar model={model} />)
    const ahead = month.days.filter(
      (d) => (d.k === 'good' || d.k === 'best') && d.iso >= model.todayIso
    )
    const top = [...ahead].sort((a, b) => b.score - a.score || a.d - b.d)[0]
    const txt = mline().textContent!
    expect(txt).toMatch(/^Best day left: /)
    expect(txt).toContain(`Dec ${top.d}`)
    expect(txt).not.toContain('Dec 5')
    // 달 리포트도 지난 최고의 날을 부르지 않는다.
    const lead = document.querySelector<HTMLElement>(`.${styles.report} .${styles.lead}`)!
    expect(lead.textContent).toContain(`Best day left: `)
    expect(lead.textContent).toContain(`Dec ${top.d}`)
    expect(lead.textContent).not.toContain('Dec 5')
  })

  it('says so plainly when no good day is left and points to next month', async () => {
    const fetchMock = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => ({
        data: { month: makeMonth(new URL(url, 'http://x').searchParams.get('ym')!) },
      }),
    }))
    vi.stubGlobal('fetch', fetchMock)
    const model = makeModel({ months: [makeMonth('2026-12', { allEasy: true })] })
    render(<FortuneCalendar model={model} />)
    expect(mline().textContent).toBe('No good days left in December. See January · Seoul time')
    expect(mline().textContent).not.toMatch(/best day/i)
    fireEvent.click(within(mline()).getByRole('button', { name: 'See January' }))
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('January 2027')
    )
    // 다른 달을 봐도 오늘 카드는 그 자리(격자 · 넘김 버튼이 위아래로 뛰지 않는다).
    expect(todayCard()).toBeTruthy()
    // 앞 달 머리줄은 개수 + 최고의 날(모두 오늘 뒤).
    expect(mline().textContent).toMatch(/^\d+ good days · best day Wed, Jan 20 · Seoul time$/)
  })
})

describe('footer', () => {
  it('links a sample visitor to their own calendar', () => {
    render(<FortuneCalendar model={makeModel({ sample: true })} />)
    expect(screen.getByRole('link', { name: 'See my calendar' }).getAttribute('href')).toBe(
      '/calendar'
    )
    expect(screen.queryByRole('link', { name: 'Your bigger picture' })).toBeNull()
  })

  it('links a signed-in person to the bigger picture', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(screen.getByRole('link', { name: 'Your bigger picture' }).getAttribute('href')).toBe(
      '/destiny'
    )
    expect(document.body.textContent).toContain(
      'Dates and hours follow Seoul time, where you were born.'
    )
  })
})

describe('date basis (where you are now)', () => {
  const clockDialog = () =>
    screen.getByRole('dialog', { name: 'Which clock should your calendar use?' })
  const changeBtn = () =>
    screen.getByRole('button', { name: 'Change which clock the calendar uses' })

  it('a viewer born where they are has nothing to switch and says "where you were born"', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(
      screen.queryByRole('button', { name: 'Change which clock the calendar uses' })
    ).toBeNull()
    expect(
      screen.queryByRole('dialog', { name: 'Which clock should your calendar use?' })
    ).toBeNull()
    expect(document.querySelector('footer')!.textContent).toContain(
      'Dates and hours follow Seoul time, where you were born.'
    )
  })

  it('a Seoul-born viewer in Los Angeles reads Los Angeles time, with the birth chart from Seoul', async () => {
    deviceTz = 'America/Los_Angeles'
    render(<FortuneCalendar model={makeLaViewerModel()} />)
    const foot = document.querySelector('footer')!.textContent ?? ''
    expect(foot).toContain(
      'Days and hours follow Los Angeles time, where you are now. Your birth chart uses Seoul, where you were born.'
    )
    expect(changeBtn().textContent).toBe('Change')
    // 오늘은 LA 날짜.
    expect(cell('2026-12-10').getAttribute('aria-current')).toBe('date')
    expect(document.body.textContent).toContain('Los Angeles time')

    // 시트: 기준 줄은 시계 고르기를 여는 버튼 · 수월한 시간은 LA 시계로.
    fireEvent.click(cell('2026-12-03'))
    await flushFrames()
    const basis = within(dialog()).getByRole('button', {
      name: /Los Angeles time · where you are now/,
    })
    expect(dialog().textContent).toContain('(Los Angeles time, where you are now)')
    expect(dialog().textContent).not.toContain('where you were born)')
    // 기기 존이 서버가 쓴 존과 같다 — 새로 받지 않는다.
    expect(refresh).not.toHaveBeenCalled()
    expect(cookieOf('dp_tz')).toBe('America%2FLos_Angeles')

    // 시트 위로 시계 고르기 — Escape 는 고르기만 닫고 시트는 남는다, 포커스는 연 버튼으로.
    fireEvent.click(basis)
    await flushFrames()
    expect(clockDialog()).toBeTruthy()
    const here = within(clockDialog()).getByRole('radio', { name: 'Where I am now (Los Angeles)' })
    expect((here as HTMLInputElement).checked).toBe(true)
    expect(document.activeElement).toBe(here)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(
      screen.queryByRole('dialog', { name: 'Which clock should your calendar use?' })
    ).toBeNull()
    expect(dialog().hidden).toBe(false)
    expect(document.activeElement).toBe(basis)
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
      within(box).getByRole('radio', { name: 'Where I am now (Los Angeles)' })
    )
    fireEvent.click(within(box).getByRole('radio', { name: 'Where I was born (Seoul)' }))
    expect(box.textContent).toContain('Your birth chart always uses Seoul, where you were born.')
    fireEvent.click(done)
    expect(cookieOf('dp_basis')).toBe('birth')
    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('keeps the open day open when the clock change remounts the calendar', async () => {
    deviceTz = 'America/Los_Angeles'
    const { unmount } = render(<FortuneCalendar model={makeLaViewerModel()} />)
    fireEvent.click(cell('2026-12-03'))
    await flushFrames()
    fireEvent.click(
      within(dialog()).getByRole('button', { name: /Los Angeles time · where you are now/ })
    )
    await flushFrames()
    const box = clockDialog()
    // 시계를 바꾸면 표시도 바뀔 수 있다고 미리 말한다.
    expect(box.textContent).toContain(
      "The marks can change too, because each day is read for that place's date."
    )
    fireEvent.click(within(box).getByRole('radio', { name: 'Where I was born (Seoul)' }))
    fireEvent.click(within(box).getByRole('button', { name: 'Done' }))
    expect(refresh).toHaveBeenCalledTimes(1)
    // 존이 바뀐 새 화면(page 의 key 가 바뀌어 새로 뜬다) — 같은 날의 시트가 다시 열린다.
    unmount()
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
    // 한 번만 — 같은 존으로 다시 떠도(새로 고침) 시트는 닫힌 채로 시작한다.
    again.unmount()
    render(<FortuneCalendar model={seoul} />)
    await flushFrames()
    expect(dialog().hidden).toBe(true)
  })

  it('does not reopen a day on a plain reload in the same clock', async () => {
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
    fireEvent.click(within(clockDialog()).getByRole('radio', { name: 'Where I was born (Seoul)' }))
    fireEvent.click(within(clockDialog()).getByRole('button', { name: 'Cancel' }))
    expect(cookieOf('dp_basis')).toBeNull()
    expect(document.activeElement).toBe(changeBtn())

    fireEvent.click(changeBtn())
    await flushFrames()
    // 다시 열면 지금 기준에서 시작한다.
    expect(
      (
        within(clockDialog()).getByRole('radio', {
          name: 'Where I am now (Los Angeles)',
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
    expect(document.querySelector('footer')!.textContent).toContain(
      'Dates and hours follow Seoul time, where you were born.'
    )
    // 태어난 곳을 골랐으면 기기 존이 달라도 새로 받지 않는다.
    expect(refresh).not.toHaveBeenCalled()
    fireEvent.click(changeBtn())
    await flushFrames()
    fireEvent.click(
      within(clockDialog()).getByRole('radio', { name: 'Where I am now (Los Angeles)' })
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

  it('footer and day sheet link to the free 2027 preview only when the server passes yearHref', async () => {
    const { unmount } = render(<FortuneCalendar model={makeModel()} yearHref="/2027" />)
    const footerLink = document.querySelector('footer a[data-cross="year"]')
    expect(footerLink?.getAttribute('href')).toBe('/2027')
    expect(footerLink?.textContent).toBe('When does your 2027 start? Free')
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const sheetLink = within(dialog()).getByRole('link', {
      name: 'When does your 2027 start? Free',
    })
    expect(sheetLink.getAttribute('href')).toBe('/2027')
    unmount()
    render(<FortuneCalendar model={makeModel()} />)
    expect(document.querySelector('a[data-cross="year"]')).toBeNull()
    expect(screen.queryByRole('link', { name: /When does your 2027 start/ })).toBeNull()
  })

  it('counts a click on the 2027 cross-link (name only, origin-only referrer), not on the sample month', async () => {
    const stop = (e: Event) => e.preventDefault()
    document.addEventListener('click', stop, true)
    try {
      const { unmount } = render(<FortuneCalendar model={makeModel()} yearHref="/2027" />)
      const footerLink = document.querySelector('footer a[data-cross="year"]') as HTMLElement
      // 출생 쿼리가 담긴 이 주소가 다음 페이지의 referrer 로 가지 않게.
      expect(footerLink.getAttribute('referrerpolicy')).toBe('origin')
      fireEvent.click(footerLink)
      expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.year_click')).toEqual([
        ['calendar.year_click'],
      ])
      fireEvent.click(cell('2026-12-20'))
      await flushFrames()
      const sheetLink = within(dialog()).getByRole('link', {
        name: 'When does your 2027 start? Free',
      })
      expect(sheetLink.getAttribute('referrerpolicy')).toBe('origin')
      fireEvent.click(sheetLink)
      expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.year_click')).toHaveLength(2)
      unmount()
      trackFunnel.mockClear()
      render(<FortuneCalendar model={makeModel({ sample: true })} yearHref="/2027" />)
      fireEvent.click(document.querySelector('footer a[data-cross="year"]') as HTMLElement)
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

  it("counts opening 'Why this day?' (name only), not on the sample month", async () => {
    const { unmount } = render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const why = within(dialog()).getByText('Why this day?').closest('details')!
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
    const sampleWhy = within(dialog()).getByText('Why this day?').closest('details')!
    sampleWhy.open = true
    fireEvent(sampleWhy, new Event('toggle'))
    expect(trackFunnel).not.toHaveBeenCalledWith('calendar.why_open')
  })
})
