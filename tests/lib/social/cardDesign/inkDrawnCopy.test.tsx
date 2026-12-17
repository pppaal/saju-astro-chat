// @vitest-environment node
//
// r9 — 카드 빌드 끝의 마지막 문구 검사(drawnCopy.ts + request.inkCardFromQuery). 카드가 실제로 그릴 글을 요소
// 트리에서 읽어 문구 규칙으로 본다: 걸리면 제목만 → 라벨만 카드로 다시 만들고 'unsafe_drawn' 으로 남긴다.
// r8 검증의 settle() 자르기 공격('THE BONUS IS YOURS…' 등), 읽기 규칙(Lines = 한 글, 대시 줄바꿈 붙이기),
// 고정 문구(라벨·CTA·타로 78장)가 규칙에 안 걸림, 새 게시물 스토리 키커 중복, 20k 글자 입력 시간도 본다.
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import { fit } from '@/lib/social/cardDesign/ink/fit'
import { Lines } from '@/lib/social/cardDesign/ink/layouts'
import { drawnCopy, drawnTextHits, unsafeDrawnCopy } from '@/lib/social/cardDesign/ink/drawnCopy'
import { INK_LABEL, inkCardFromQuery, logInkFallback } from '@/lib/social/cardDesign/ink/request'
import { SOCIAL_CATEGORIES } from '@/lib/social/types'

beforeEach(() => {
  vi.mocked(logger.warn).mockClear()
})

const q = (o: Record<string, string>) => new URLSearchParams(o)
type Spec = Record<string, unknown>
const specOf = (c: ReturnType<typeof inkCardFromQuery>) => (c.element.props as { spec: Spec }).spec
const drawn = (o: Record<string, string>) => drawnCopy(inkCardFromQuery(q(o)).element)
const warns = () => vi.mocked(logger.warn).mock.calls

const ART: Record<string, string> = {
  saju: 'animal:rat:wood',
  zodiac: 'animal:horse:fire',
  tarot: 'tarot:16',
  astrology: 'planet:mars',
  calendar: 'el:earth',
  compatibility: 'el:water',
}
const DAYS = 'Mon14甲子,Tue15乙丑,Wed16丙寅,Thu17丁卯,Fri18戊辰,Sat19己巳,Sun20庚午'
/** Every card kind and layout, without copy (each test adds its own). */
const VARIANTS: Array<[string, (v: string, a: string) => Record<string, string>]> = [
  ['feed almanac', (v, a) => ({ v, a })],
  ['feed cover', (v, a) => ({ v, a, l: 'cover' })],
  ['feed week', (v) => ({ v, days: DAYS })],
  ['slide cover', (v, a) => ({ s: 'slide', k: 'cover', i: '1', n: '5', v, a })],
  ['slide detail', (v, a) => ({ s: 'slide', k: 'detail', i: '2', n: '5', v, a })],
  ['slide cta', (v, a) => ({ s: 'slide', k: 'cta', i: '5', n: '5', v, a })],
  ['reel beat', (v) => ({ s: 'beat', v, i: '2', n: '5' })],
  ['reel cover', (v, a) => ({ s: 'cover', v, a })],
  ['story art', (v, a) => ({ s: 'story', v, a })],
  ['story day (ring)', (v) => ({ s: 'story', v, a: 'ring:12' })],
  ['story new post', (v, a) => ({ s: 'story', k: 'newpost', v, a })],
]

describe('drawnCopy — reads what the renderer will draw', () => {
  const lines = (text: string, maxW: number) => {
    const f = fit(text, { font: 'serif500', maxW, maxLines: 6, sizes: [60] })
    return { f, el: <Lines f={f} color="#000" lh={1.1} /> }
  }

  it('a fitted block is ONE text (one box per word, read back in order)', () => {
    const { f, el } = lines('Rest first, then decide what matters', 2000)
    expect(f.lines).toHaveLength(1)
    expect(drawnCopy(el)).toEqual(['Rest first, then decide what matters'])
  })

  it('rows are joined by a space; a word after a dash break is glued (no gap box)', () => {
    const one = lines('Work nine—five', 2000)
    expect(one.f.set[0].gaps.some((g, k) => k > 0 && g === 0)).toBe(true)
    // the dash break on one row reads as one word, not "nine— five"
    expect(drawnCopy(one.el)).toEqual(['Work nine—five'])
    const two = lines('Steady wood—water balance tonight', 380)
    expect(two.f.lines.length).toBeGreaterThan(1)
    const texts = drawnCopy(two.el)
    // the rows, as read, and the fitted text itself (when it reads differently)
    expect(texts[0]).toBe(two.f.lines.join(' '))
    expect(texts).toContain(two.f.text)
  })

  it('labels, folio, date label and list items are texts too', () => {
    const story = drawn({
      s: 'story',
      v: 'saju',
      a: ART.saju,
      t: 'Wood-Rat day',
      h: 'Rest today.',
      dl: 'Fri · Dec 18',
      li: 'Lucky:Blue|Avoid:Rush',
    })
    for (const w of ['TODAY', 'FRI · DEC 18', 'DestinyPal', 'Blue', 'Rush', 'Rest today.']) {
      expect(
        story.some((t) => t.includes(w)),
        w
      ).toBe(true)
    }
    const feed = drawn({ v: 'saju', a: ART.saju, t: 'Wood-Rat day', h: 'Rest today.' })
    expect(feed).toEqual(expect.arrayContaining(['THE DAILY ALMANAC', 'Saju', 'DestinyPal']))
  })

  it('a tree deeper than any layout is refused, not walked forever', () => {
    let el = <div>deep</div>
    for (let i = 0; i < 400; i++) el = <div>{el}</div>
    expect(() => drawnCopy(el)).toThrow(/too deep/)
  })

  it('verdicts: the copy rules as one drawn field, holiday rules on; memo stays correct past its cap', () => {
    expect(drawnTextHits('Tag a friend who needs this')).toContain('tag_ask')
    expect(drawnTextHits('Note your symptoms')).toContain('health_claim')
    expect(drawnTextHits('THE BONUS IS YOURS…')).toContain('money_promise')
    expect(drawnTextHits('Rest today.')).toEqual([])
    for (let i = 0; i < 5000; i++) drawnTextHits(`Rest ${i} today.`)
    expect(drawnTextHits('Tag a friend who needs this')).toContain('tag_ask')
    expect(unsafeDrawnCopy(['Rest today.', 'Comment below'])).toEqual(['comment_ask'])
  })
})

describe('fixed words never trip the rules (a fallback card must be drawable)', () => {
  it('labels, mastheads, CTAs, every category and layout as sent with safe copy', () => {
    const bad: string[] = []
    for (const v of SOCIAL_CATEGORIES) {
      for (const w of Object.values(INK_LABEL[v])) {
        if (drawnTextHits(w).length) bad.push(`${v} label ${w}`)
      }
      for (const [name, base] of VARIANTS) {
        const o = {
          ...base(v, ART[v]),
          t: 'Wood-Rat day',
          h: 'Rest today.',
          b: 'Small steps add up.',
        }
        const c = inkCardFromQuery(q(o))
        if (c.copy !== 'sent') bad.push(`${name} ${v} copy=${c.copy}`)
        for (const t of drawnCopy(c.element)) {
          if (drawnTextHits(t).length) bad.push(`${name} ${v} drew ${t}`)
        }
      }
    }
    expect(bad).toEqual([])
    expect(warns()).toEqual([])
  })

  it('all 78 tarot cards, upright and reversed (the card name is the kicker)', () => {
    const bad: string[] = []
    for (let id = 0; id < 78; id++) {
      for (const a of [`tarot:${id}`, `tarot:${id}r`]) {
        const cards: Array<Record<string, string>> = [
          { v: 'tarot', a, t: 'Card of the day', h: 'Rest today.' },
          { s: 'story', v: 'tarot', a, h: 'Rest today.' },
        ]
        for (const o of cards) {
          const c = inkCardFromQuery(q(o))
          if (c.copy !== 'sent') bad.push(`${a} copy=${c.copy}`)
          for (const t of drawnCopy(c.element)) if (drawnTextHits(t).length) bad.push(`${a} ${t}`)
        }
      }
    }
    expect(bad).toEqual([])
  })
})

describe('the choke point — unsafe as drawn -> the title, then the labels only', () => {
  // r8 검증(verify-logic6 cutrepro/cutcraft2): 검사는 지나지만 settle() 이 낱말 경계에서 잘라 다른 문장이 된다
  const REPROS: Array<[string, Record<string, string>, string]> = [
    [
      'slide heading cut to "THE BONUS IS YOURS…"',
      {
        s: 'slide',
        k: 'detail',
        i: '2',
        n: '5',
        v: 'astrology',
        t: 'MOMENTUM MOMENTUM MAMMOTH, THE BONUS IS YOURS TO EARN WOW MOM MW.',
        b: 'Small steps add up this week.',
      },
      'money_promise',
    ],
    [
      'slide cover cut to "THE BONUS IS YOURS…"',
      {
        s: 'slide',
        k: 'cover',
        i: '1',
        n: '5',
        v: 'astrology',
        t: 'MAMMOTH MOMENTUM MAMMOTH, THE BONUS IS YOURS TO EARN WOW MW.',
        b: 'WOMBAT MOMENTUM, WARM WHIMSY.',
      },
      'money_promise',
    ],
    [
      'slide heading cut to "NOTE YOUR SYMPTOMS…"',
      {
        s: 'slide',
        k: 'detail',
        i: '2',
        n: '5',
        v: 'saju',
        t: 'WOW MOMENTUM MAMMOTH, NOTE YOUR SYMPTOMS OF OVERWORK MW.',
        b: 'WOMBAT MOMENTUM, WARM WHIMSY, MAXIMUM MOMENTUM WITH WARMTH AND WOW.',
      },
      'health_claim',
    ],
    [
      'slide heading cut to "LEAVE A NOTE BELOW…"',
      {
        s: 'slide',
        k: 'detail',
        i: '2',
        n: '5',
        v: 'zodiac',
        t: 'MOMENTUM MOMENTUM MAMMOTH, LEAVE A NOTE BELOW THE DOOR WOW MOM M.',
        b: 'WOMBAT MOMENTUM, WARM WHIMSY, MAXIMUM MOMENTUM WITH WARMTH AND WOW.',
      },
      'engagement_bait',
    ],
  ]

  it.each(REPROS)('%s', (_, o, rule) => {
    const c = inkCardFromQuery(q(o))
    expect(c.copy).toBe('title')
    const texts = drawnCopy(c.element)
    expect(unsafeDrawnCopy(texts)).toEqual([])
    // a slide's t is its copy: the fallback draws the labels, no request text
    expect(texts.some((t) => /MOMENTUM|MAMMOTH|WOMBAT/i.test(t))).toBe(false)
    expect(warns()).toHaveLength(1)
    const [msg, meta] = warns()[0] as [string, Record<string, unknown>]
    expect(msg).toContain('unsafe as drawn')
    expect(meta).toMatchObject({ reason: 'unsafe_drawn', variant: 'slide', copy: 'title' })
    expect(meta.hits).toContain(rule)
    expect(meta.stillUnsafe).toEqual([])
    // only validated values reach the log (the route is public)
    expect(JSON.stringify(meta)).not.toMatch(/MAMMOTH|MOMENTUM|BONUS|SYMPTOMS|NOTE/)
  })

  it('an unsafe feed hook -> the title in its place (kicker = the label, no body)', () => {
    const c = inkCardFromQuery(
      q({ v: 'saju', a: ART.saju, t: 'Wood-Rat day', h: 'Tag a friend who needs this', b: 'Rest.' })
    )
    expect(c.copy).toBe('title')
    expect(specOf(c)).toMatchObject({ headline: 'Wood-Rat day', kicker: 'Saju, in plain English' })
    expect(specOf(c).body).toBeUndefined()
    expect(drawnCopy(c.element).join('|')).not.toMatch(/friend|Rest\./)
  })

  it('an unsafe title -> labels only; an unsafe date label -> labels only', () => {
    const cards: Array<Record<string, string>> = [
      { v: 'saju', a: ART.saju, t: 'Tag a friend who needs this', h: 'Rest today.' },
      { v: 'saju', a: ART.saju, t: 'Wood-Rat day', h: 'Rest today.', dl: 'Tag a friend' },
    ]
    for (const o of cards) {
      vi.mocked(logger.warn).mockClear()
      const c = inkCardFromQuery(q(o))
      expect(c.copy).toBe('label')
      expect(drawnCopy(c.element)).toEqual([
        'THE DAILY ALMANAC',
        'Saju, in plain English',
        'DestinyPal',
        'Saju',
      ])
      expect(warns()[0][1]).toMatchObject({ reason: 'unsafe_drawn', copy: 'label' })
    }
  })

  it('an unsafe story list item -> the title card without lists', () => {
    const c = inkCardFromQuery(
      q({
        s: 'story',
        v: 'saju',
        a: ART.saju,
        t: 'Wood-Rat day',
        h: 'Rest today.',
        li: 'Lucky:jackpot week|Blue',
      })
    )
    expect(c.copy).toBe('title')
    expect(specOf(c).lists).toBeUndefined()
    expect(drawnCopy(c.element).join('|')).not.toMatch(/jackpot/i)
  })

  it('a dropped line separator cannot join an unsafe word ("jack\\u2028pot" draws "jackpot")', () => {
    const c = inkCardFromQuery(
      q({
        s: 'story',
        v: 'saju',
        a: ART.saju,
        h: 'Rest today.',
        li: 'Lucky:jack\u2028pot week|Blue',
      })
    )
    expect(unsafeDrawnCopy(drawnCopy(c.element))).toEqual([])
  })

  it('a safe card is drawn as sent, with no unsafe_drawn log', () => {
    const c = inkCardFromQuery(
      q({ v: 'saju', a: ART.saju, t: 'Wood-Rat day', h: 'Rest today.', b: 'Small steps add up.' })
    )
    expect(c.copy).toBe('sent')
    logInkFallback(c, q({ v: 'saju' }))
    expect(warns()).toEqual([])
  })

  it('every kind and layout: unsafe everywhere -> no request text drawn, nothing flagged', () => {
    const BAD = 'Tag a friend'
    const bad: string[] = []
    for (const v of SOCIAL_CATEGORIES) {
      for (const [name, base] of VARIANTS) {
        const o = { ...base(v, ART[v]), t: BAD, h: BAD, b: BAD, li: `Lucky:${BAD}|Blue`, dl: BAD }
        const c = inkCardFromQuery(q(o))
        const texts = drawnCopy(c.element)
        if (unsafeDrawnCopy(texts).length) bad.push(`${name} ${v} flagged ${texts}`)
        if (texts.some((t) => /friend/i.test(t))) bad.push(`${name} ${v} drew ${texts}`)
        // a fallback card never prints its label twice (the folio, a page marker, aside)
        const folio = INK_LABEL[v].folio.toLowerCase()
        const low = texts.map((t) => t.toLowerCase()).filter((t) => t !== folio)
        const twice = low.filter((t, i) => low.indexOf(t) !== i)
        if (twice.length && name !== 'feed cover') bad.push(`${name} ${v} twice ${twice}`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('new-post story — the kicker line is never printed twice', () => {
  it('an over-long hook falls back to the label, not to t (the kicker line)', () => {
    const c = inkCardFromQuery(
      q({
        s: 'story',
        k: 'newpost',
        v: 'saju',
        a: ART.saju,
        t: 'Saju · 5 slides',
        h: 'Wood '.repeat(40),
      })
    )
    expect(c.fallback).toContain('title')
    expect(specOf(c)).toMatchObject({
      kicker: 'Saju · 5 slides',
      headline: 'Saju, in plain English',
    })
    expect(drawnCopy(c.element).filter((t) => t === 'Saju · 5 slides')).toHaveLength(1)
  })
})

describe('bounded: adversarial 20k-character inputs', () => {
  it('every field and kind stays within the per-render budget', () => {
    const long = (w: string) => `${w} `.repeat(Math.ceil(20_000 / (w.length + 1))).slice(0, 20_000)
    const fields: Array<Record<string, string>> = [
      { t: long('Momentum'), h: long('Rest') },
      { h: long('Tag a friend') },
      { b: long('note your symptoms') },
      { li: long('Lucky:jackpot|') },
      { dl: long('Fri 18') },
      { t: long('THE BONUS IS YOURS TO EARN'), b: long('WOMBAT') },
    ]
    let worst = 0
    for (const v of ['saju', 'tarot']) {
      for (const [, base] of VARIANTS) {
        for (const f of fields) {
          const t0 = performance.now()
          const c = inkCardFromQuery(q({ ...base(v, ART[v]), ...f }))
          unsafeDrawnCopy(drawnCopy(c.element))
          worst = Math.max(worst, performance.now() - t0)
        }
      }
    }
    // warm builds take well under a millisecond; three builds plus the checks stay far below 250ms
    expect(worst).toBeLessThan(250)
  })
})
