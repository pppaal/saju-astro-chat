/**
 * 무료 'My 2027' 카드(성장 계획 #5) — 카드 데이터 · 캔버스 글 · 저장 버튼.
 *
 *  - 데이터: 엔진 값(입춘 날짜 · 시각 · 존 약자, 첫 중요한 몇 주의 날짜 · 영역)과 템플릿 한 줄뿐. 잠긴
 *    몇 주의 날짜 · 영역 · 톤은 없다(막대 위치만 — 무료 띠가 이미 보이는 것). 이름 · 생년월일 · 출생
 *    시각 · 출생지 · 가격 필드가 없다. 바닥글 'Find yours free · destinypal.com/2027', 공유 링크는
 *    /2027?utm_source=share&utm_medium=y27_card(출생 쿼리 없음).
 *  - 그림(스토리 1080×1920 · 피드 1080×1350): 가짜 2D 컨텍스트가 모은 글에 새해 · 첫 몇 주 · 바닥글이
 *    있고, 날짜 꼴의 출생 값 · 가격 · 'agree' · 'proof' 같은 말이 없다.
 *  - 버튼: 'Save my 2027 card' — 공유 시트로 보냈거나 내려받았을 때 year.card_saved 한 번(두 번 눌러도
 *    한 번), 시트를 닫으면 0 번.
 */
import React from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react'

const trackFunnel = vi.hoisted(() => vi.fn())
vi.mock('@/lib/metrics/trackFunnel', () => ({ trackFunnel: (e: string) => trackFunnel(e) }))

import Year2027Card, { y27CardUrl } from '@/components/yearReport/Year2027Card'
import { drawYear2027Card, Y27_CARD_SIZE } from '@/components/yearReport/shareCardDraw'
import { buildYearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { buildYearCalendarView, buildYearPreviewView } from '@/lib/destiny/yearReport/calendarView'
import { Y27_CARD_PATH } from '@/lib/destiny/yearReport/calendarViewTypes'
import { newYearClockIn } from '@/lib/destiny/yearReport/newYearClock'
import { sealFor } from '@/components/yearReport/ui'

const NOW = new Date('2027-01-20T17:00:00Z')
const fx = (n: string) =>
  JSON.parse(readFileSync(join(__dirname, '../../fixtures/yearReport', n), 'utf-8'))

function fakeCtx() {
  const texts: string[] = []
  const grad = { addColorStop: () => {} }
  const target: Record<string, unknown> = {
    fillText: (t: string) => texts.push(t),
    measureText: (t: string) => ({ width: t.length * 20 }),
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
  }
  const ctx = new Proxy(target, {
    get: (o, k: string) => (k in o ? o[k] : () => {}),
    set: (o, k: string, v) => {
      o[k] = v
      return true
    },
  })
  return { ctx: ctx as unknown as CanvasRenderingContext2D, texts }
}

const BANNED = [
  /\d{4}-\d{2}-\d{2}/,
  /\$|credits?\b|USD/i,
  /\bagree/i,
  /\bproof\b|\baccurate\b|\bconfirmed\b/i,
  /share this|tag a friend|save this/i,
  /[\u3131-\u318e\uac00-\ud7a3\u4e00-\u9fff]/,
]

const CARD_KEYS = [
  'bars',
  'caption',
  'date',
  'fileBase',
  'first',
  'footer',
  'header',
  'ipchun',
  'kicker',
  'line',
  'sub',
  'ticks',
  'time',
  'week',
].sort()

describe('My 2027 card data', () => {
  for (const p of ['A', 'B', 'C']) {
    const f = fx(`${p}.json`)
    const cal = buildYearCalendar(f.cross, f.facts, f.cross.datesTz, NOW)
    const pv = buildYearPreviewView(cal, 'en')
    const card = pv.card

    it(`${p}: leads with the Korean new year in the viewer's zone, from the engine`, () => {
      expect(Object.keys(card).sort()).toEqual(CARD_KEYS)
      expect(card.kicker).toBe('My Korean new year')
      // 엔진의 입춘 순간을 보는 사람 존의 시계로 읽은 값과 같다(/2027 첫 화면의 한 줄과 같은 꼴).
      const clock = newYearClockIn(cal.clocks.ipchun.utc, cal.tz, 'en')!
      expect(card.time).toBe(`${clock.time} ${cal.tzLabel.abbr}`)
      expect(card.date).toBe(`${clock.date.replace(', ', ' ')},`)
      expect(`${card.date} ${card.time}`).toMatch(
        /^[A-Z][a-z]{2} [A-Z][a-z]{2} \d{1,2}, \d{1,2}:\d{2}\u00a0[AP]M [A-Z]+$/
      )
      const ny = card.week.filter((d) => d.kind === 'ny')
      expect(ny).toHaveLength(1)
      expect(ny[0].note).toBe(`new year ${clock.time}`)
    })

    it(`${p}: the first key weeks are the free first weeks (dates + area), nothing locked`, () => {
      const full = buildYearCalendarView({ calendar: cal, text: null, lang: 'en', uidBase: 'r' })
      if (!card.first) {
        expect(cal.stretches).toHaveLength(0)
        return
      }
      expect(card.first.range).toBe(full.stretches[0].rangeLabel)
      expect(card.first.line).toMatch(/point at the same part of my life/)
      // 잠긴 몇 주 — 날짜 라벨 · 제목 · 한 줄이 카드 어디에도 없다.
      const s = JSON.stringify(card)
      for (const st of full.stretches.slice(1)) {
        if (st.rangeLabel !== card.first.range) expect(s).not.toContain(st.rangeLabel)
        expect(s).not.toContain(st.title)
      }
      // 막대는 위치뿐 — 톤 없음, 불 켜진 막대는 첫 몇 주 하나.
      expect(card.bars.filter((b) => b.lit)).toHaveLength(1)
      expect(card.bars[0].lit).toBe(true)
      for (const b of card.bars) expect(Object.keys(b).sort()).toEqual(['a', 'b', 'lit'])
    })

    it(`${p}: footer and link carry the share tags only, no price`, () => {
      expect(card.footer).toEqual({ left: 'Find yours free', right: 'destinypal.com/2027' })
      expect(card.line).toBe('Saju and my stars, on one calendar.')
      for (const re of BANNED) expect(JSON.stringify(card), `matched ${re}`).not.toMatch(re)
    })

    for (const format of ['story', 'feed'] as const) {
      it(`${p}: draws the ${format} card text`, () => {
        const { ctx, texts } = fakeCtx()
        drawYear2027Card(ctx, card, sealFor('en', pv.seal, pv.year), format)
        const all = texts.join('\n')
        for (const t of [card.header, card.kicker, card.date, card.time, card.footer.left])
          expect(all).toContain(t)
        expect(all).toContain(card.footer.right)
        if (card.first) {
          expect(all).toContain(card.first.range)
          expect(all).toContain(card.first.area)
        }
        if (format === 'story') expect(all).toContain(card.line)
        for (const re of BANNED) expect(all, `matched ${re}`).not.toMatch(re)
      })
    }
  }

  it('the time and "Not Jan 1." never split across lines (non-breaking spaces, review F4)', () => {
    const x = fx('A.json')
    const card = buildYearPreviewView(
      buildYearCalendar(x.cross, x.facts, x.cross.datesTz, NOW),
      'en'
    ).card
    expect(card.time).toMatch(/^\d{1,2}:\d{2}\u00a0[AP]M [A-Z]+$/)
    expect(card.ipchun.endsWith(' Not\u00a0Jan\u00a01.')).toBe(true)
    for (const format of ['story', 'feed'] as const) {
      const { ctx, texts } = fakeCtx()
      drawYear2027Card(ctx, card, ['丁', '未'], format)
      expect(texts.some((t) => /\bNot$/.test(t))).toBe(false)
      expect(texts.some((t) => t.includes('Not\u00a0Jan\u00a01.'))).toBe(true)
    }
  })

  it('sizes: story 1080x1920, feed 1080x1350', () => {
    expect(Y27_CARD_SIZE).toEqual({ story: { w: 1080, h: 1920 }, feed: { w: 1080, h: 1350 } })
  })

  it('the shared link is the plain /2027 page with the card tags', () => {
    expect(Y27_CARD_PATH).toBe('/2027?utm_source=share&utm_medium=y27_card')
    const u = new URL(y27CardUrl('https://destinypal.com/'))
    expect(u.pathname).toBe('/2027')
    expect([...u.searchParams.keys()].sort()).toEqual(['utm_medium', 'utm_source'])
  })
})

// ── 출생 시각 없이 달에 걸린 첫 몇 주(리뷰 F1) ──
// 합성 D(실존 인물 아님): 1970-07-10, 출생 시각 모름, LA, 여 — 출생 시각 미상 합성 출생을 차례로 찾아
// 첫 2027 구간이 대강인 달(Pluto → Moon~, Mar 5 – Apr 3, home)에 걸린 첫 사람(tests/fixtures/yearReport/D.json).
describe('My 2027 card: first key weeks that rest on a rough Moon (no birth time)', () => {
  const FIRM = 'In these weeks, Korean saju and my birth chart point at the same part of my life.'
  const MAYBE_PAGE = /only a maybe/
  const d = fx('D.json')
  const calD = buildYearCalendar(d.cross, d.facts, d.cross.datesTz, NOW)
  const pvD = buildYearPreviewView(calD, 'en')

  it('D is an unknown-time chart whose first window rests on the Moon', () => {
    expect(calD.unknown).not.toBeNull()
    expect(calD.stretches[0]).toMatchObject({ from: '2027-03-05', to: '2027-04-03', area: 'home' })
    expect(calD.stretches[0].sky).toMatchObject({ target: 'Moon', approx: true })
    expect(pvD.first!.moonGuess).toBe(true)
  })

  it('the card says "only a maybe" exactly when the page does (same flag), never firm dates', () => {
    for (const p of ['A', 'B', 'C', 'D']) {
      const x = fx(`${p}.json`)
      const v = buildYearPreviewView(
        buildYearCalendar(x.cross, x.facts, x.cross.datesTz, NOW),
        'en'
      )
      if (!v.first || !v.card.first) continue
      const pageMaybe = MAYBE_PAGE.test(v.first.whyTone)
      expect(v.first.moonGuess, p).toBe(pageMaybe)
      expect(/only a maybe/i.test(v.card.first.line), p).toBe(pageMaybe)
      if (!pageMaybe) expect(v.card.first.line, p).toBe(FIRM)
    }
    const line = pvD.card.first!.line
    expect(line).toBe(
      'Only a maybe: with no birth time, my Moon is a rough guess, so dates could move.'
    )
    expect(line).not.toMatch(/point at the same part/)
    // 공개 이미지에서 'rough Moon' 은 "힘든 배치"라는 판정으로 읽힌다 — 대강인 것은 달의 자리(추정)다.
    expect(line).not.toMatch(/\bMoon is rough\b|\brough Moon\b/i)
    expect(line).toContain('rough guess')
    // 두 줄 상자 — 단정하는 줄보다 길지 않다(스토리 · 게시물 같은 자리).
    expect(line.length).toBeLessThanOrEqual(FIRM.length)
    for (const re of BANNED) expect(JSON.stringify(pvD.card), `matched ${re}`).not.toMatch(re)
    const ko = buildYearPreviewView(calD, 'ko')
    expect(ko.card.first!.line).toContain('아마도')
  })

  for (const format of ['story', 'feed'] as const)
    it(`draws the maybe line on the ${format} card`, () => {
      const { ctx, texts } = fakeCtx()
      drawYear2027Card(ctx, pvD.card, sealFor('en', pvD.seal, pvD.year), format)
      const all = texts.join(' ')
      expect(all).toContain('Only a maybe:')
      expect(all).toContain('dates could move.')
      // 막대 설명(caption)은 그대로 — 첫 몇 주 줄만 단정하지 않는다.
      expect(all).not.toContain('In these weeks')
    })
})

// ── 저장 버튼 ──
const f = fx('A.json')
const cal = buildYearCalendar(f.cross, f.facts, f.cross.datesTz, NOW)
const pv = buildYearPreviewView(cal, 'en')

let drawn: string[] = []
const share = vi.fn(async (_d: ShareData) => undefined)
const canShare = vi.fn((_d?: ShareData) => true)

beforeEach(() => {
  trackFunnel.mockReset()
  drawn = []
  share.mockReset()
  share.mockImplementation(async () => undefined)
  canShare.mockReset()
  canShare.mockImplementation(() => true)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function () {
    const { ctx, texts } = fakeCtx()
    drawn = texts
    return ctx as never
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (cb) {
    cb(new Blob(['png'], { type: 'image/png' }))
  })
  Object.defineProperty(navigator, 'share', { configurable: true, value: share })
  Object.defineProperty(navigator, 'canShare', { configurable: true, value: canShare })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const show = () =>
  render(<Year2027Card card={pv.card} seal={sealFor('en', pv.seal, pv.year)} lang="en" />)

describe('Save my 2027 card', () => {
  it('says what it is: free, no name or birth date', () => {
    show()
    expect(screen.getByTestId('y27-card-save').textContent).toContain('Save my 2027 card')
    expect(screen.getByTestId('y27-card-note').textContent).toBe(
      'Free. No name or birth date on the card.'
    )
  })

  it('sends the PNG and the /2027 link to the share sheet; year.card_saved once even on a double tap', async () => {
    show()
    const btn = screen.getByTestId('y27-card-save')
    await act(async () => {
      fireEvent.click(btn)
      fireEvent.click(btn)
    })
    await waitFor(() => expect(trackFunnel).toHaveBeenCalledTimes(1))
    expect(trackFunnel).toHaveBeenCalledWith('year.card_saved')
    expect(share).toHaveBeenCalledTimes(1)
    const data = share.mock.calls[0][0]
    expect(data.files?.[0].name).toBe('my-2027-card-story.png')
    expect(data.text).toBe(pv.card.line)
    expect(data.url).toBe(`${window.location.origin}/2027?utm_source=share&utm_medium=y27_card`)
    expect(drawn.join(' ')).toContain(pv.card.kicker)
  })

  it('the Post size draws the feed card', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Post' }))
    await act(async () => {
      fireEvent.click(screen.getByTestId('y27-card-save'))
    })
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(share.mock.calls[0][0].files?.[0].name).toBe('my-2027-card-feed.png')
  })

  it('closing the share sheet does not count', async () => {
    share.mockImplementation(async () => {
      throw Object.assign(new Error('x'), { name: 'AbortError' })
    })
    show()
    await act(async () => {
      fireEvent.click(screen.getByTestId('y27-card-save'))
    })
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    expect(trackFunnel).not.toHaveBeenCalled()
  })

  it('without a file share sheet it downloads the PNG and counts once', async () => {
    canShare.mockImplementation(() => false)
    const created = vi.fn((_b: Blob) => 'blob:card')
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: created })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
    const clicks: string[] = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      clicks.push(this.download)
    })
    show()
    await act(async () => {
      fireEvent.click(screen.getByTestId('y27-card-save'))
    })
    await waitFor(() => expect(trackFunnel).toHaveBeenCalledTimes(1))
    expect(clicks).toEqual(['my-2027-card-story.png'])
    expect(share).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('Card saved.')
  })
})

describe('what is free and what is paid (copy only)', () => {
  it('the card is in the free list, not in the paid lists', async () => {
    const { yearLandingCopy, yearInsideList } = await import('@/app/2027/yearLandingCopy')
    for (const lang of ['en', 'ko'] as const) {
      const c = yearLandingCopy(lang, 2027, 25)
      const paid = [...c.full, ...yearInsideList(lang, { more: 4, calls: 2, days: 12 })].join('\n')
      expect(paid).not.toMatch(/card|카드/i)
    }
    expect(yearLandingCopy('en', 2027, 25).free).toContain(
      'A card with your new year and first key weeks, with no name or birth date on it'
    )
  })
})
