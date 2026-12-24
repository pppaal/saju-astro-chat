/**
 * 쉬운 달력 'Share my month' · 'Share this day'(성장 계획 #5).
 *
 *  - 기존 공유 라우트(/api/calendar/share · /api/calendar/day/share)로 보내는 본문은 PlainMonth 의 표시 ·
 *    짧은 글뿐 — 주소창의 출생 쿼리(?date=…)는 보내지도 공유하지도 않는다. 공유되는 URL 은 /r/{token}.
 *  - calendar.share 는 공유 시트로 보냈거나 링크를 복사했을 때, 만든 링크(토큰) 하나에 이 화면에서 한 번 —
 *    두 번 눌러도 링크 · 이벤트는 하나, 시트를 닫으면 0 번, 같은 달을 다시 공유하면 만든 링크를 다시 쓰고
 *    (행 하나) 이벤트도 다시 세지 않는다(리뷰 F6).
 *  - 링크는 만들었는데 공유 · 복사가 막히면(iOS Safari: 기다린 뒤라 사용자 동작이 끝남 → NotAllowedError)
 *    'Couldn't make a link' 대신 링크와 'Copy link' 버튼을 보여 준다 — 새로 누르면 복사(리뷰 F5).
 *  - 예시 달(sample)에는 공유 버튼이 없다(남의 달을 내 것처럼 공유하지 않게).
 *  - 자리(압축 달력 K1r2r3): 'Share my month' 는 달 카드 바로 아래 달 줄(.monthActions), 'Share this day' 는
 *    하루 읽기에서 Good for · Try not to 다음, 'More about this day' 접힘 앞.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, fireEvent, act, waitFor, cleanup } from '@testing-library/react'
import { useSession } from 'next-auth/react'
import FortuneCalendar from '@/components/calendar/fortune/FortuneCalendar'
import styles from '@/components/calendar/fortune/FortuneCalendar.module.css'
import { makeModel } from './fixture'

const trackFunnel = vi.fn()
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    refresh: vi.fn(),
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn(),
    prefetch: vi.fn(),
  }),
}))
vi.mock('@/lib/datetime/dayBasisShared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/datetime/dayBasisShared')>()),
  deviceTimeZone: () => 'Asia/Seoul',
}))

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

type Call = { url: string; body: Record<string, unknown> }
let calls: Call[] = []
let tokenN = 0
const share = vi.fn(async (_d: ShareData) => undefined)
const writeText = vi.fn(async (_t: string) => undefined)

beforeEach(() => {
  calls = []
  tokenN = 0
  trackFunnel.mockClear()
  share.mockReset()
  share.mockImplementation(async () => undefined)
  writeText.mockReset()
  setDesktop(true)
  // 주소창에 출생 쿼리가 있는 개인 달력 — 공유 본문 · 공유 URL 어디에도 새면 안 된다.
  window.history.replaceState(
    null,
    '',
    '/calendar?date=1992-03-14&time=08:30&lat=30.27&lng=-97.74&place=Austin&name=Sam'
  )
  ;(useSession as ReturnType<typeof vi.fn>).mockReturnValue({
    status: 'unauthenticated',
    data: null,
    update: vi.fn(),
  })
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body ?? '{}')) })
      tokenN += 1
      return new Response(
        JSON.stringify({ success: true, data: { url: `https://destinypal.com/r/tok${tokenN}` } }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      )
    })
  )
  Object.defineProperty(navigator, 'share', { configurable: true, value: share })
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

const btn = (kind: 'month' | 'day') =>
  document.querySelector<HTMLButtonElement>(`[data-share="${kind}"]`)!

const BIRTH = [/1992|08:30|30\.27|97\.74|Austin|Sam\b/, /date=|lat=|lng=|place=|name=/]

describe('placement (compact calendar)', () => {
  it('puts Share my month in the month action row and Share this day before the fold', () => {
    render(<FortuneCalendar model={makeModel()} />)
    const row = btn('month').closest(`.${styles.monthActions}`)
    expect(row).not.toBeNull()
    expect(document.querySelector('section[aria-labelledby="fc-mtitle"]')!.nextElementSibling).toBe(
      row
    )
    // 달 줄의 이웃: 남은 좋은 날 넣기.
    expect(row!.querySelector('[data-add="month"]')).not.toBeNull()
    const day = btn('day')
    expect(day.closest('details')).toBeNull()
    const read = day.closest('aside')!
    const fold = read.querySelector(`details.${styles.more}`)!
    expect(day.compareDocumentPosition(fold) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const list = read.querySelector(`dl.${styles.dolist}`)!
    expect(list.compareDocumentPosition(day) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })
})

describe('Share my month', () => {
  it('posts the marks and short lines to /api/calendar/share and hands the /r link to the share sheet', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(btn('month').textContent).toContain('Share my month')
    await act(async () => {
      fireEvent.click(btn('month'))
    })
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('/api/calendar/share')
    expect(Object.keys(calls[0].body).sort()).toEqual(
      ['firstDow', 'headline', 'highlights', 'isKo', 'marks', 'periodLabel'].sort()
    )
    const sent = share.mock.calls[0][0]
    // The message is the sender's own words and asks back; the chart never goes along.
    expect(sent.text).toMatch(
      /^My best day in December (is|was) Sunday the 20th\. When is yours\?$/
    )
    expect(sent.url).toBe('https://destinypal.com/r/tok1')
    const all = JSON.stringify([calls, sent])
    for (const re of BIRTH) expect(all, `matched ${re}`).not.toMatch(re)
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(1)
  })

  it('a double tap makes one link and one event; sharing again reuses the link and does not count again', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    await act(async () => {
      fireEvent.click(btn('month'))
      fireEvent.click(btn('month'))
    })
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(calls).toHaveLength(1)
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(1)
    await act(async () => {
      fireEvent.click(btn('month'))
    })
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2))
    expect(calls).toHaveLength(1)
    expect(share.mock.calls[1][0].url).toBe('https://destinypal.com/r/tok1')
    // 같은 토큰 — 이 화면에서 이미 셌다.
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(1)
  })

  it('a new link (another day) counts once more', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    await act(async () => {
      fireEvent.click(btn('month'))
    })
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    await act(async () => {
      fireEvent.click(btn('day'))
    })
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2))
    expect(calls).toHaveLength(2)
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(2)
  })

  it('closing the share sheet does not count', async () => {
    share.mockImplementation(async () => {
      throw Object.assign(new Error('x'), { name: 'AbortError' })
    })
    render(<FortuneCalendar model={makeModel()} />)
    await act(async () => {
      fireEvent.click(btn('month'))
    })
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(0)
  })

  it('without a share sheet it copies the /r link and counts once', async () => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    render(<FortuneCalendar model={makeModel()} />)
    await act(async () => {
      fireEvent.click(btn('month'))
    })
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('https://destinypal.com/r/tok1'))
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(1)
  })

  it('iOS: share and copy refused after the link fetch → the link and a Copy link button, not a failure', async () => {
    const notAllowed = () => Object.assign(new Error('not allowed'), { name: 'NotAllowedError' })
    share.mockImplementation(async () => {
      throw notAllowed()
    })
    writeText.mockImplementationOnce(async () => {
      throw notAllowed()
    })
    render(<FortuneCalendar model={makeModel()} />)
    await act(async () => {
      fireEvent.click(btn('month'))
    })
    await waitFor(() =>
      expect(document.querySelector('[data-testid="share-copy-link"]')).not.toBeNull()
    )
    const status = document.querySelector<HTMLElement>('[role="status"]')!
    expect(status.textContent).toContain('Your link is ready:')
    expect(status.textContent).not.toContain("Couldn't make a link")
    expect(document.querySelector('[data-testid="share-link-url"]')!.textContent).toBe(
      'https://destinypal.com/r/tok1'
    )
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(0)
    // 새로 누른 탭 — 이번엔 복사가 된다.
    await act(async () => {
      fireEvent.click(document.querySelector<HTMLButtonElement>('[data-testid="share-copy-link"]')!)
    })
    await waitFor(() => expect(status.textContent).toBe('Link copied.'))
    expect(writeText).toHaveBeenLastCalledWith('https://destinypal.com/r/tok1')
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(1)
    expect(calls).toHaveLength(1)
  })

  it('if the fresh tap is refused too, the link stays on screen and nothing is counted', async () => {
    const notAllowed = () => Object.assign(new Error('not allowed'), { name: 'NotAllowedError' })
    share.mockImplementation(async () => {
      throw notAllowed()
    })
    writeText.mockImplementation(async () => {
      throw notAllowed()
    })
    render(<FortuneCalendar model={makeModel()} />)
    await act(async () => {
      fireEvent.click(btn('day'))
    })
    await waitFor(() =>
      expect(document.querySelector('[data-testid="share-copy-link"]')).not.toBeNull()
    )
    await act(async () => {
      fireEvent.click(document.querySelector<HTMLButtonElement>('[data-testid="share-copy-link"]')!)
    })
    expect(document.querySelector('[data-testid="share-link-url"]')!.textContent).toBe(
      'https://destinypal.com/r/tok1'
    )
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(0)
    // 닫기
    await act(async () => {
      fireEvent.click(
        document.querySelector<HTMLButtonElement>('[role="status"] button[aria-label="Close"]')!
      )
    })
    expect(document.querySelector('[data-testid="share-copy-link"]')).toBeNull()
  })

  it('a failed link makes no event', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{}', { status: 500 }))
    )
    render(<FortuneCalendar model={makeModel()} />)
    await act(async () => {
      fireEvent.click(btn('month'))
    })
    await waitFor(() => expect(btn('month').disabled).toBe(false))
    expect(share).not.toHaveBeenCalled()
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(0)
    // 링크가 없을 때만 실패라고 한다.
    expect(document.querySelector('[role="status"]')!.textContent).toBe(
      "Couldn't make a link. Try again."
    )
    expect(document.querySelector('[data-testid="share-copy-link"]')).toBeNull()
  })
})

describe('Share this day', () => {
  it('posts the mark and short lines to /api/calendar/day/share', async () => {
    render(<FortuneCalendar model={makeModel()} />)
    expect(btn('day').textContent).toContain('Share this day')
    await act(async () => {
      fireEvent.click(btn('day'))
    })
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(calls[0].url).toBe('/api/calendar/day/share')
    expect(Object.keys(calls[0].body).sort()).toEqual(
      ['dateLabel', 'headline', 'isKo', 'mark', 'score', 'subline', 'tone'].sort()
    )
    expect(share.mock.calls[0][0].text).toMatch(
      /^My calendar for \w{3}, Dec \d+: “.+” What does yours say\?$/
    )
    const all = JSON.stringify([calls, share.mock.calls])
    for (const re of BIRTH) expect(all, `matched ${re}`).not.toMatch(re)
    expect(all).not.toMatch(/birth[- ](?:year|month|Venus)|Pig\b/)
    expect(trackFunnel.mock.calls.filter((c) => c[0] === 'calendar.share')).toHaveLength(1)
  })
})

describe('the example month', () => {
  it('has no share buttons', () => {
    render(<FortuneCalendar model={makeModel({ sample: true })} />)
    expect(document.querySelector('[data-share]')).toBeNull()
  })
})
