/**
 * EN 방문자에게 /2027 미리보기 · 보관된 리포트 화면에 한글 · 한자가 한 글자도 보이지 않는다(작은 태그 ·
 * 인장 · 범례 · 사주 달 줄 · 공유 카드 그림까지). KO 는 한국어 표기(정미년 · 입춘 · 설날 · 인장)를 그대로 쓴다.
 * 고정 엔진 출력(tests/fixtures/yearReport/{A,B,C}.json) — A 는 손으로 쓴 글, B · C 는 템플릿 글.
 */

import React from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import YearCalendarReport from '@/components/yearReport/YearCalendarReport'
import YearPreview from '@/components/yearReport/YearPreview'
import { enTagText, sealFor, tagsFor } from '@/components/yearReport/ui'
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
const FX = { A: fx('A.json'), B: fx('B.json'), C: fx('C.json') }
const TEXT_A = fx('A.writer.en.json') as YearCalendarText
const cal = (p: 'A' | 'B' | 'C') =>
  buildYearCalendar(FX[p].cross, FX[p].facts, FX[p].cross.datesTz, NOW)

// 한글 음절 · 자모 · 호환 자모 + CJK 한자(확장 A 포함) + 호환 한자.
const CJK = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/

/** 화면에 보이거나 읽히는 모든 글 — 글 노드 + aria-label · title · alt · placeholder. */
function cjkLeaks(root: HTMLElement): string[] {
  const out: string[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n.textContent ?? ''
    if (CJK.test(t)) out.push(`text: ${t.trim()}`)
  }
  for (const el of Array.from(root.querySelectorAll('*'))) {
    for (const a of ['aria-label', 'title', 'alt', 'placeholder']) {
      const v = el.getAttribute(a)
      if (v && CJK.test(v)) out.push(`${a}: ${v}`)
    }
  }
  return out
}

/** 캔버스에 그려지는 글을 모으는 가짜 2D 컨텍스트. */
function recordingCtx(): { ctx: CanvasRenderingContext2D; texts: string[] } {
  const texts: string[] = []
  const grad = { addColorStop: () => {} }
  const ctx = new Proxy(
    {},
    {
      get(_t, key) {
        if (key === 'fillText' || key === 'strokeText') return (s: string) => texts.push(String(s))
        if (key === 'measureText') return (s: string) => ({ width: String(s).length * 20 })
        if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => grad
        return () => {}
      },
      set() {
        return true
      },
    }
  ) as unknown as CanvasRenderingContext2D
  return { ctx, texts }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('year report — no Hangul or hanja for EN visitors', () => {
  for (const p of ['A', 'B', 'C'] as const) {
    it(`free preview (/2027) ${p}: nothing CJK in text or labels`, () => {
      const c = cal(p)
      const { container } = render(
        <YearPreview
          view={buildYearPreviewView(c, 'en')}
          tz={c.tz}
          serverToday="2027-01-20"
          pay={<div data-testid="pay-slot">pay</div>}
        />
      )
      expect(cjkLeaks(container)).toEqual([])
      // 입춘 · 설날은 영어 이름으로.
      expect(container.textContent).toContain('Ipchun')
    })

    it(`paid report view ${p}: nothing CJK in text or labels`, () => {
      const c = cal(p)
      const view = buildYearCalendarView({
        calendar: c,
        text: p === 'A' ? TEXT_A : null,
        lang: 'en',
        uidBase: 'ckrep0001',
      })
      const { container } = render(
        <YearCalendarReport view={view} tz={c.tz} serverToday="2027-07-15" now={NOW} />
      )
      expect(cjkLeaks(container)).toEqual([])
    })

    it(`share card image ${p} (EN, as the report draws it) has no CJK`, () => {
      const c = cal(p)
      const view = buildYearCalendarView({
        calendar: c,
        text: p === 'A' ? TEXT_A : null,
        lang: 'en',
        uidBase: 'ckrep0001',
      })
      const { ctx, texts } = recordingCtx()
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
        ctx as unknown as ReturnType<HTMLCanvasElement['getContext']>
      )
      render(<YearCalendarReport view={view} tz={c.tz} serverToday="2027-07-15" now={NOW} />)
      expect(texts.length).toBeGreaterThan(0)
      expect(texts.filter((t) => CJK.test(t))).toEqual([])
      // 인장은 해 숫자 두 줄.
      expect(texts).toEqual(expect.arrayContaining(['20', '27']))
    })
  }

  it('engine tags read as plain English (names kept, nothing dropped that carries meaning)', () => {
    const cases: Array<[string, string]> = [
      ['壬寅 Water Tiger month', 'Water Tiger month'],
      ['丁未 Fire Goat year begins', 'Fire Goat year begins'],
      ['壬丁 combine · day stem', 'Water–Fire combine · day stem'],
      ['辰酉 union · day branch', 'Dragon–Rooster union · day branch'],
      ['辰辰 punishment · hour pillar', 'Dragon–Dragon punishment · hour pillar'],
      ['甲庚 clash · hour pillar', 'Wood–Metal clash · hour pillar'],
      ['day master 丁 yin Fire', 'day master yin Fire'],
      ['day master 庚 yang Metal', 'day master yang Metal'],
      ['丁未 = your birth hour pair', 'Fire Goat = your birth hour pair'],
      ['壬戌', 'Water Dog'],
      ['입춘 立春 Ipchun', 'Ipchun'],
      ['설날 Seollal Feb 7', 'Seollal Feb 7'],
      [
        'Wood 2 · Fire 3 · Earth 1 · Metal 1 · Water 1',
        'Wood 2 · Fire 3 · Earth 1 · Metal 1 · Water 1',
      ],
    ]
    for (const [raw, en] of cases) expect(enTagText(raw), raw).toBe(en)
    // 한글 · 한자만 있던 태그는 EN 목록에서 빠진다. KO 는 그대로.
    expect(tagsFor('en', ['입춘 立春', 'Mars trine Venus'])).toEqual(['Mars trine Venus'])
    expect(tagsFor('ko', ['입춘 立春'])).toEqual(['입춘 立春'])
    expect(sealFor('en', ['丁', '未'], 2027)).toEqual(['20', '27'])
    expect(sealFor('ko', ['丁', '未'], 2027)).toEqual(['丁', '未'])
  })

  it('KO keeps the Korean names (정미년 · 입춘 · 인장)', () => {
    const c = cal('A')
    const pv = buildYearPreviewView(c, 'ko')
    const { container } = render(
      <YearPreview view={pv} tz={c.tz} serverToday="2027-01-20" pay={null} />
    )
    const text = container.textContent ?? ''
    expect(text).toContain(pv.yearKo)
    expect(text).toContain('입춘')
    expect(text).toContain(pv.seal[0])
  })
})
