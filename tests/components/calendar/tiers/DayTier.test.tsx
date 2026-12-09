import React from 'react'
import fs from 'node:fs'
import { render } from '@testing-library/react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

// useI18n 모킹 — MonthTier.test 와 동일 패턴(locale 토글).
let mockLocale: 'ko' | 'en' = 'ko'
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale: mockLocale }),
}))

import { DayTier } from '@/components/calendar/tiers/DayTier'
import { dayShareHook } from '@/lib/share/shareHook'
import type { DestinyDay } from '@/types/calendar'

// 실 덤프 — tests/fixtures/calendar/audit-day.json 을 런타임에 읽어 캐스팅.
const AUDIT_PATH = process.cwd() + '/tests/fixtures/calendar/audit-day.json'
const day = JSON.parse(fs.readFileSync(AUDIT_PATH, 'utf-8')) as unknown as DestinyDay

const noop = () => {}

beforeEach(() => {
  mockLocale = 'ko'
})

describe('DayTier (오늘의 일진 · LIGHT)', () => {
  it('renders real dump data without throwing', () => {
    expect(() => render(<DayTier day={day} onRise={noop} sex="남" />)).not.toThrow()
  })

  it('surfaces the iljin ganzhi hanja 庚申 and sibsin 겁재', () => {
    const { container } = render(<DayTier day={day} onRise={noop} sex="남" />)
    expect(container.textContent).toContain('庚申')
    expect(container.textContent).toContain('겁재')
  })

  it('surfaces the punchy in-app hook headline (same source as the share card)', () => {
    const { container } = render(<DayTier day={day} onRise={noop} sex="남" />)
    // 후크는 dayTone.tone/score/seed 에서 결정적으로 뽑힌다(fixture: mixed·33).
    const hook = dayShareHook({
      tone: day.dayTone?.tone ?? 'mixed',
      score: day.score,
      seed: day.seed ?? 0,
      daySalt: Number(day.date?.slice(8, 10)) || 0,
      ko: true,
    })
    expect(hook.headline.length).toBeGreaterThan(0)
    expect(container.textContent).toContain(hook.headline)
  })

  it('가장 센 교차가 흉(−)이면 조심 목록으로 — "받쳐주는 흐름" 헤더 금지 (감사 #8)', () => {
    const d = {
      ...day,
      topReasons: [],
      topReasonsEn: [],
      cautions: [],
      cautionsEn: [],
      crossActivations: [
        {
          id: 'x',
          sajuSide: '겁재',
          astroSide: '화성',
          sajuKo: '겁재',
          astroKo: '화성',
          meaning: '경쟁과 충동의 결이 두 배로 강해져요. 큰 돈과 관계 결정은 한 박자 늦추세요.',
          meaningEn: 'Rivalry and impulse double up — slow big money and relationship calls.',
          polarity: -2,
          weight: 0.5,
          layer: 'daily',
        },
      ],
    } as DestinyDay
    const { container } = render(<DayTier day={d} onRise={noop} sex="남" />)
    // 흉 교차만 있는 날 — "받쳐주는 흐름" 문구가 떠서는 안 된다(부호 무시 버그).
    expect(container.textContent).not.toContain('받쳐주는 흐름이 같이 와요')
    // 교차 경고문은 조심 목록으로 합류.
    expect(container.textContent).toContain('경쟁과 충동의 결이 두 배로')
  })

  // 리뷰 UI-2 — 실제 시계 창 라벨(O-2, '05:32–07:32')을 하루 리듬 축에 다 쓰면 11–13칸이 겹친다.
  // 축에는 시작 시각만, 절정 문장은 전체 창. 옛 명목 라벨('1-3am')은 그대로.
  it.each(['ko', 'en'] as const)('하루 리듬 축은 실제 창의 시작 시각만 (%s)', (lc) => {
    mockLocale = lc
    const win = (a: string, b: string) => `${a}–${b}`
    const rows: Array<[string, string, 'good' | 'caution']> = [
      ['00:00', '01:32', 'caution'],
      ['01:32', '03:32', 'good'],
      ['05:32', '07:32', 'good'],
      ['11:32', '13:32', 'good'],
      ['17:32', '19:32', 'caution'],
      ['23:32', '24:00', 'caution'],
    ]
    const d = {
      ...day,
      hourCrossings: rows.map(([a, b, tone], i) => ({
        ...day.hourCrossings![0],
        when: `${win(a, b)} (자시)`,
        whenEn: `${win(a, b)} (Rat hour)`,
        tone,
        strength: i === 3 ? 2 : 1,
      })),
    } as DestinyDay
    const { container } = render(<DayTier day={d} onRise={noop} sex="남" />)
    const graph = container.querySelector(
      'svg[role="img"][aria-label*="rhythm"], svg[role="img"][aria-label*="리듬"]'
    )
    expect(graph).not.toBeNull()
    const axis = Array.from(graph!.querySelectorAll('text')).map((t) => t.textContent)
    expect(axis).toEqual(rows.map(([a]) => a))
    // 절정 문장은 전체 창 그대로(O-2).
    expect(container.textContent).toContain(win('11:32', '13:32'))
  })

  it('옛 명목 라벨(하이픈)은 축에서도 그대로', () => {
    const { container } = render(<DayTier day={day} onRise={noop} sex="남" />)
    const graph = container.querySelector('svg[role="img"][aria-label*="리듬"]')
    const axis = Array.from(graph?.querySelectorAll('text') ?? []).map((t) => t.textContent)
    expect(axis).toContain('1-3시')
  })

  it('fires onRise from the top zoom-out button', () => {
    const onRise = vi.fn()
    const { getAllByRole } = render(<DayTier day={day} onRise={onRise} sex="남" />)
    const riseButtons = getAllByRole('button').filter((b) =>
      /줌아웃|줌|위로/.test(b.textContent ?? '')
    )
    expect(riseButtons.length).toBeGreaterThan(0)
    riseButtons[0].click()
    expect(onRise).toHaveBeenCalled()
  })
})
