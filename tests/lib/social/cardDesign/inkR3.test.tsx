// ink 카드 r3 수정 회귀 — 타로 표지 카드 비율·역방향(V1), 60일 고리 라벨(V2), 이모지·태그 제거(V3),
// 줄바꿈 품질(V4), 띠운세 이미지 한 마리(L4), 폴백 로그의 v 값(S1).
import type { ReactElement } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import { fit, measure, steps } from '@/lib/social/cardDesign/ink/fit'
import { ringLabelSize } from '@/lib/social/cardDesign/ink/layouts'
import { inkCardFromQuery, logInkFallback, requestText } from '@/lib/social/cardDesign/ink/request'

beforeEach(() => {
  vi.mocked(logger.warn).mockClear()
})

const q = (s: string) => new URLSearchParams(s)
const ENC = encodeURIComponent
type AnySpec = Record<string, unknown>
const specOf = (c: ReturnType<typeof inkCardFromQuery>) =>
  (c.element.props as { spec: AnySpec }).spec

type Host = { type: string; props: Record<string, unknown> }
/** 함수 컴포넌트를 펼쳐 호스트 요소(div·img·svg …)만 모은다(satori 컴포넌트는 순수 함수). */
function hosts(node: unknown, out: Host[] = []): Host[] {
  if (node == null || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const n of node) hosts(n, out)
    return out
  }
  const el = node as ReactElement<Record<string, unknown>>
  if (typeof el.type === 'function') {
    return hosts((el.type as (p: unknown) => unknown)(el.props), out)
  }
  if (typeof el.type === 'string') out.push({ type: el.type, props: el.props ?? {} })
  hosts(el.props?.children, out)
  return out
}

const tarotImgs = (c: ReturnType<typeof inkCardFromQuery>) =>
  hosts(c.element).filter(
    // the paper texture is the full canvas (1080 wide); the card face is the only other big image
    (h) =>
      h.type === 'img' &&
      Number(h.props.height) >= 200 &&
      Number(h.props.width) >= 100 &&
      Number(h.props.width) < 1000
  )
const rotations = (c: ReturnType<typeof inkCardFromQuery>) =>
  hosts(c.element)
    .map((h) => String((h.props.style as { transform?: string } | undefined)?.transform ?? ''))
    .filter((t) => t.startsWith('rotate('))
    .map((t) => parseFloat(t.slice(7)))

describe('V1 — 타로 표지: 5:8 카드 그대로, 역방향은 180° 돌린다', () => {
  const variants = [
    ['피드 l=cover', 'v=tarot&l=cover&h=x&t=Strength'],
    ['캐러셀 1장(slide k=cover)', 's=slide&k=cover&i=1&n=5&v=tarot&t=x'],
    ['릴스 커버', 's=cover&v=tarot&h=x'],
    ['스토리', 's=story&v=tarot&h=x'],
  ] as const
  it.each(variants)('%s', (_, base) => {
    for (const id of [8, 34, 37]) {
      const up = inkCardFromQuery(q(`${base}&a=tarot%3A${id}`))
      const rev = inkCardFromQuery(q(`${base}&a=tarot%3A${id}r`))
      for (const c of [up, rev]) {
        const imgs = tarotImgs(c)
        expect(imgs.length).toBeGreaterThan(0)
        // 정사각형으로 눌린 카드가 없다 — 카드 그림은 세로 5:8.
        for (const im of imgs) {
          const ratio = Number(im.props.height) / Number(im.props.width)
          expect(ratio, `${base} ${id}`).toBeGreaterThan(1.55)
          expect(ratio).toBeLessThan(1.65)
        }
      }
      expect(rotations(up).every((d) => Math.abs(d) < 20)).toBe(true)
      expect(rotations(rev).some((d) => d > 160 && d < 200)).toBe(true)
    }
  })

  it('달은 가로 띠(880×211)로, 정사각형 아님', () => {
    const c = inkCardFromQuery(q('v=astrology&l=cover&h=x&a=moon'))
    const moon = hosts(c.element).find((h) => h.type === 'img' && Number(h.props.width) === 880)
    expect(moon?.props.height).toBe(211)
  })
})

describe('V2 — 60일 고리 라벨은 안쪽 빈 원 안에(오늘 점을 덮지 않는다)', () => {
  // ring.ts: 600 그림, 점 반지름 250, 오늘 점 r 19 + 테두리 3 → 반지름 228 안쪽이 비어 있다.
  const clear = (artH: number) => (artH * 228) / 600
  it('모든 고리 크기 × 60일 — 라벨 상자 모서리가 빈 원 안', () => {
    for (let artH = 340; artH <= 760; artH += 20) {
      const smallH = Math.max(26, Math.round(artH * 0.055)) * 1.1
      for (let d = 1; d <= 60; d++) {
        const label = `Day ${d}`
        const size = ringLabelSize(artH, label)
        const w = measure(label, 'serif500', size, -2)
        const halfH = (size * 0.9 + smallH) / 2
        expect(Math.hypot(w / 2, halfH), `${artH} ${label}`).toBeLessThanOrEqual(clear(artH))
        expect(size).toBeLessThanOrEqual(Math.round(artH * 0.22))
      }
      // 같은 고리 크기면 1일이든 48일이든 같은 크기(아침 스토리마다 크기가 튀지 않게).
      expect(ringLabelSize(artH, 'Day 1')).toBe(ringLabelSize(artH, 'Day 48'))
    }
  })

  it('아침 스토리 실제 고리 — 라벨 크기가 고리 크기에서 나온다', () => {
    for (const k of [0, 15, 47, 59]) {
      const c = inkCardFromQuery(q(`s=story&v=saju&a=ring%3A${k}&h=${ENC('A day for starting.')}`))
      const artH = c.plan.n.artH
      const big = hosts(c.element).find(
        (h) => h.type === 'div' && h.props.children === `Day ${k + 1}`
      )
      const size = Number((big?.props.style as { fontSize?: number } | undefined)?.fontSize)
      expect(size).toBe(ringLabelSize(artH, `Day ${k + 1}`))
      expect(size).toBeLessThan(artH * 0.22)
    }
  })
})

describe('V3 — 폰트가 못 그리는 이모지·태그는 맞추기 전에 뺀다', () => {
  it('requestText: 이모지·ZWJ·변이 선택자·피부색·태그 문자·국기·#태그 제거, 공백 정리', () => {
    expect(requestText('Rest today 😴 then plan the week ahead', 140)).toBe(
      'Rest today then plan the week ahead'
    )
    expect(requestText('🔥 Work smart, not hard 💪🏽', 140)).toBe('Work smart, not hard')
    expect(requestText('Family 👨‍👩‍👧 time ❤️ tonight', 140)).toBe('Family time tonight')
    expect(requestText('Go 🇰🇷 team 🏴󠁧󠁢󠁳󠁣󠁴󠁿 now', 140)).toBe('Go team now')
    expect(requestText('Slow down ✨ .', 140)).toBe('Slow down.')
    expect(requestText('New moon #tarot #DailyTarot energy', 140)).toBe('New moon energy')
    // 숫자만인 "#1" 은 태그가 아니다.
    expect(requestText('Your #1 rule today', 140)).toBe('Your #1 rule today')
    expect(requestText('  ', 140)).toBe('')
  })

  it('렌더 문구: 이모지가 남긴 이중 공백·들여쓴 줄이 없다', () => {
    const c = inkCardFromQuery(
      q(`v=saju&t=x&h=${ENC('🌙 Rest today 😴 then plan the week ahead 🙌')}`)
    )
    expect(c.plan.missing).toEqual([])
    const lines = c.plan.fits.h?.lines ?? c.plan.fits.head?.lines ?? []
    expect(lines.join(' ')).toBe('Rest today then plan the week ahead')
    for (const l of lines) expect(l).toBe(l.trim())
  })

  it('fit: 폰트에 없는 글자는 빼고 맞춘다(이중 공백 없이)', () => {
    const f = fit('Calm ☯ wins', { font: 'serif500', maxW: 900, maxLines: 2, sizes: [80] })
    expect(f.missing.length).toBeGreaterThan(0)
    expect(f.text).toBe('Calm wins')
    expect(f.lines.join(' ')).not.toMatch(/ {2}/)
  })
})

describe('V4 — 줄바꿈: 대시로 줄을 열지 않고, 이름·인용구를 붙여 둔다', () => {
  const allLines = (c: ReturnType<typeof inkCardFromQuery>) =>
    Object.entries(c.plan.fits).map(([k, f]) => [k, f.lines] as const)
  it('릴스 비트 CTA "free reading — link in bio" — 대시는 앞 줄 끝에', () => {
    const c = inkCardFromQuery(q(`s=beat&i=5&n=5&t=${ENC('free reading — link in bio')}`))
    for (const [, lines] of allLines(c)) {
      for (const l of lines.slice(1)) expect(l).not.toMatch(/^[—–-]/)
    }
    expect(specOf(c).text).toBe('free reading — link in bio')
  })
  const TEXTS = [
    'The Hanged Man asks you to pause before you choose',
    'Ace of Swords cuts through the noise today',
    'It’s a “slow yes” day for the Dragon-year crowd',
    'Your best day this week, by birth-year animal — free reading',
    'Rest now — the push comes later',
  ]
  const SHAPES = [
    (t: string) => `v=saju&t=x&h=${ENC(t)}`,
    (t: string) => `s=story&v=saju&h=${ENC(t)}`,
    (t: string) => `s=cover&v=tarot&a=tarot%3A1&h=${ENC(t)}`,
    (t: string) => `s=beat&i=1&n=4&t=${ENC(t)}`,
  ]
  it.each(TEXTS)('%s', (text) => {
    for (const shape of SHAPES) {
      const c = inkCardFromQuery(q(shape(text)))
      const where = shape(text).slice(0, 12)
      for (const [k, lines] of allLines(c)) {
        if (k !== 'h' && k !== 'head' && k !== 'text') continue
        for (const l of lines.slice(1)) expect(l, where).not.toMatch(/^[—–-]/)
        for (const l of lines.slice(0, -1)) {
          expect(l, `${where} ${lines.join(' | ')}`).not.toMatch(/\b(?:The|Ace of|a)$/)
          expect(l, `${where} ${lines.join(' | ')}`).not.toMatch(/\bDragon-$/)
        }
        const quoted = /“[^”]*”/.exec(text)?.[0]
        if (quoted) {
          expect(
            lines.some((l) => l.includes(quoted)),
            `${where} ${lines.join(' | ')}`
          ).toBe(true)
        }
      }
    }
  })
})

describe('V4 — 날짜("Dec 23")는 한 줄에', () => {
  it.each([
    'Rabbit: Wed Dec 23 (three harmony)',
    'Horse: Wed Dec 23 (six harmony)',
    'Rat: Thu Dec 24 (three harmony)',
  ])('%s', (text) => {
    const shapes = [
      `s=slide&v=zodiac&i=3&n=5&k=detail&a=animal%3Arabbit%3Aearth&t=${ENC(text)}&b=${ENC(text)}`,
      `v=zodiac&a=animal%3Arabbit%3Aearth&t=x&h=${ENC(text)}`,
      `s=beat&i=2&n=4&t=${ENC(text)}`,
    ]
    for (const shape of shapes) {
      for (const [, f] of Object.entries(inkCardFromQuery(q(shape)).plan.fits)) {
        const joined = f.lines.join(' | ')
        expect(joined, shape.slice(0, 20)).not.toMatch(/\bDec \| \d/)
      }
    }
  })
})

describe('V4 — 관사("a", "the")로 줄을 끝내지 않는다', () => {
  it.each(['Born in a Dragon year?', 'Born in a Rooster year?', 'Born in a Monkey year?'])(
    '%s',
    (text) => {
      const shapes = [
        `s=slide&v=zodiac&i=1&n=5&k=cover&a=animal%3Adragon%3Aearth&t=${ENC(text)}&b=${ENC('Three small notes to keep.')}`,
        `s=story&k=newpost&v=zodiac&a=animal%3Adragon%3Aearth&h=${ENC(text)}&b=${ENC('Three small notes to keep.')}`,
      ]
      for (const shape of shapes) {
        for (const [, f] of Object.entries(inkCardFromQuery(q(shape)).plan.fits)) {
          for (const l of f.lines.slice(0, -1))
            expect(l, f.lines.join(' | ')).not.toMatch(/\b(?:a|an|the)$/i)
        }
      }
    }
  )
})

describe('V4 — 더 나은 줄바꿈을 찾아 글자를 줄이는 폭은 처음 맞는 크기의 78%까지', () => {
  const opts = {
    font: 'serif500' as const,
    maxW: 834,
    maxLines: 5,
    trackingEm: -0.018,
    mode: 'balance' as const,
    maxH: 572,
    lh: 1.02,
    sizes: steps(140, 64),
  }
  it.each([
    'Today is an Earth day in Korean astrology',
    'Charts of on-again off-again couples',
    'How Metal partners show love',
    'Dragon-year people: the day is yours.',
  ])('%s', (text) => {
    const first = opts.sizes.find((s) => !fit(text, { ...opts, sizes: [s] }).over)!
    const f = fit(text, opts)
    expect(f.over).toBe(false)
    expect(f.size).toBeGreaterThanOrEqual(first * 0.78)
  })
})

describe('L4 — 띠운세 이미지(렌더)는 그림의 띠 한 마리만', () => {
  const two =
    'Tigers, pause before you sign. Ox-years, today is for asking that favor; Tigers rest.'
  const art = 'animal%3Aox%3Awood'
  it.each([
    ['피드', `v=zodiac&a=${art}&t=${ENC('Ox rising · Tiger caution (Wood day)')}&h=${ENC(two)}`],
    ['릴스 커버', `s=cover&v=zodiac&a=${art}&h=${ENC(two)}`],
    [
      '스토리 newpost',
      `s=story&k=newpost&v=zodiac&a=${art}&h=${ENC(two)}&b=${ENC('Tigers: rest.')}`,
    ],
  ])('%s', (_, query) => {
    const s = specOf(inkCardFromQuery(q(query)))
    const words = [s.headline, s.kicker, s.body].filter(Boolean).join(' ')
    expect(words).toContain('Ox')
    expect(words).not.toContain('Tiger')
  })
  it('슬라이드 표지 제목도, 다른 카테고리는 그대로', () => {
    const s = specOf(
      inkCardFromQuery(
        q(`s=slide&k=cover&i=1&n=3&v=zodiac&a=${art}&t=${ENC('Ox-years lead today, Tigers wait')}`)
      )
    )
    expect(s.headline).toBe('Ox-years lead today')
    const saju = specOf(
      inkCardFromQuery(q(`v=saju&t=x&h=${ENC('Rats shine today, Horses rest.')}`))
    )
    expect(saju.headline).toBe('Rats shine today, Horses rest.')
  })
})

describe('S1 — 폴백 로그엔 검증된 카테고리만(원본 v 를 싣지 않는다)', () => {
  it('긴/이상한 v 는 기본 카테고리로 기록', () => {
    const longHook = 'This is a deliberately long hook that keeps going '.repeat(8)
    for (const v of ['x'.repeat(5000), '<script>', 'zodiac']) {
      vi.mocked(logger.warn).mockClear()
      const query = q(`v=${ENC(v)}&t=Wood%20Rat%20day&h=${ENC(longHook)}`)
      const c = inkCardFromQuery(query)
      logInkFallback(c, query)
      expect(logger.warn).toHaveBeenCalledTimes(1)
      const meta = vi.mocked(logger.warn).mock.calls[0][1] as { v: string }
      expect(meta.v).toBe(v === 'zodiac' ? 'zodiac' : 'saju')
      expect(JSON.stringify(vi.mocked(logger.warn).mock.calls[0]).length).toBeLessThan(600)
    }
  })
})
