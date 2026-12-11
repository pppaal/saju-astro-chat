/**
 * 쉬운 달력 화면(FortuneCalendar) — 프로토타입의 모양 · 동작을 잠근다.
 *
 *  - 그리드: 일요일부터, 1일 앞 빈칸 = firstDow, 오늘 aria-current, 지난 날 표시, 범례 개수 = 표시 개수.
 *  - 제목은 달 이름 · 연도 두 덩이(긴 달 이름이 'January 2…' 로 잘리지 않게 CSS 가 감싼다).
 *  - 모바일: 날짜 → 바텀 시트(dialog), 닫기 버튼에 포커스, Escape · 배경으로 닫고 누른 칸으로 포커스.
 *  - 데스크톱: 시트 없이 오른쪽 패널이 그 날을 보인다.
 *  - 오늘이 아닌 날의 'today' → 'that day'.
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
import { makeModel, makeMonth } from './fixture'

const trackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))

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
  trackFunnel.mockClear()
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

  it('hides the Today button on the current month', () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(screen.queryByRole('button', { name: 'Today' })).toBeNull()
  })

  it('shows the time-unknown note only when the birth time is unknown', () => {
    const { unmount } = render(<FortuneCalendar model={makeModel()} />)
    expect(screen.queryByText('No birth time.')).toBeNull()
    unmount()
    render(<FortuneCalendar model={makeModel({ timeUnknown: true })} />)
    expect(screen.getByText('No birth time.')).toBeTruthy()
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
    expect(document.querySelector('main')!.inert).toBe(true)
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
    expect(document.querySelector('main')!.inert).toBe(false)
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
    // Why 제목도 그날 시제로.
    expect(within(dialog()).getByText('Saju and astrology that day')).toBeTruthy()
    fireEvent.click(cell('2026-12-11'))
    await flushFrames()
    expect(within(dialog()).getByText(/both bring up work today/)).toBeTruthy()
    // 11일은 하늘 접점이 없는 날(fixture crossSky=false) — '내 사주' 제목.
    expect(within(dialog()).getByText('Your saju today')).toBeTruthy()
    expect(within(dialog()).queryByText('Saju and astrology today')).toBeNull()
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

  it('opens Why this day? with the cross line first and Chart details last', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    fireEvent.click(cell('2026-12-20'))
    await flushFrames()
    const why = within(dialog()).getByText('Why this day?').closest('details')!
    const text = why.textContent ?? ''
    expect(text.indexOf('Saju and astrology')).toBeGreaterThan(-1)
    expect(text.indexOf('Saju and astrology')).toBeLessThan(text.indexOf('How this day was graded'))
    expect(text.indexOf('Chart details')).toBeGreaterThan(text.indexOf('How the marks work'))
    const nested = why.querySelectorAll('details')
    expect(nested[nested.length - 1].textContent).toContain('Chart details')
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
    expect(details.split('\n').at(-1)).toBe('A reading is a tendency, not a promise.')
    fireEvent.click(within(dialog()).getByRole('button', { name: /Apple or Outlook/ }))
    expect(createObjectURL).toHaveBeenCalledTimes(1)
    const blob = (createObjectURL.mock.calls[0] as unknown as [Blob])[0]
    expect(blob.type).toBe('text/calendar;charset=utf-8')
    const ics = await readBlob(blob)
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220')
    expect(ics).toContain('DTEND;VALUE=DATE:20261221')
    expect(ics.replace(/\r\n /g, '')).toContain('A reading is a tendency\\, not a promise.')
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
    expect([...url.searchParams.keys()]).toEqual(['ym'])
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
