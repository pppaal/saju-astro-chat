// ink 카드 r3 수정 회귀 — 타로 표지 카드 비율·역방향(V1), 60일 고리 라벨(V2), 이모지·태그 제거(V3),
// 줄바꿈 품질(V4), 띠운세 이미지 한 마리(L4, 모든 띠 글은 예외), 폴백 로그의 v 값(S1).
import type { ReactElement } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { logger } from '@/lib/logger'
import { fit, fontSafe, measure, steps } from '@/lib/social/cardDesign/ink/fit'
import { ringLabelSize } from '@/lib/social/cardDesign/ink/layouts'
import { inkCardFromQuery, logInkFallback, requestText } from '@/lib/social/cardDesign/ink/request'
import { CARD_NAME_INDEX } from '@/lib/tarot/cardNameIndex'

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

  it('r5: 보이지 않는 서식 문자(소프트 하이픈·방향 표시·폭 없는 공백)·첫머리 대시·문장 속 #태그', () => {
    // 소프트 하이픈이 줄 중간에 "and-" 로 찍혔다.
    expect(requestText('Rest today and\u00ad plan the week', 140)).toBe(
      'Rest today and plan the week'
    )
    expect(requestText('\u202eRest\u202c today\u200b, then\u2066 act\u2069', 140)).toBe(
      'Rest today, then act'
    )
    // 첫머리 대시·글머리표는 목록 표시로 읽힌다.
    expect(requestText('— Hold the big talk', 140)).toBe('Hold the big talk')
    expect(requestText('• - Rest today', 140)).toBe('Rest today')
    expect(requestText('Rest now — the push comes later', 140)).toBe(
      'Rest now — the push comes later'
    )
    // 문장 속 태그 하나는 낱말로 남기고, 끝·묶음 태그는 뺀다.
    expect(requestText('Your #1 rule today: #saju says rest, then act', 140)).toBe(
      'Your #1 rule today: saju says rest, then act'
    )
    expect(requestText('Rest today #selfcare #sunday then act', 140)).toBe('Rest today then act')
    expect(requestText('Rest today, then act #blessed.', 140)).toBe('Rest today, then act.')
    expect(requestText('#MondayMotivation Rest today', 140)).toBe('Rest today')
  })

  it('r6: 숫자 앞 마이너스는 남기고, 폭 없는 공백은 낱말 사이 공백이 된다', () => {
    // 숫자 바로 앞의 하이픈·엔대시는 목록 표시가 아니라 마이너스다.
    expect(requestText('-5° outside, so plan indoors', 140)).toBe('-5° outside, so plan indoors')
    expect(requestText('–3 hours of sleep is not a plan', 140)).toBe(
      '–3 hours of sleep is not a plan'
    )
    expect(requestText('- 5 small moves for today', 140)).toBe('5 small moves for today')
    expect(requestText('— -5° outside', 140)).toBe('-5° outside')
    // 폭 없는 공백(U+200B)은 낱말을 가른다 — 지우면 "Resttoday" 가 된다.
    expect(requestText('Rest\u200btoday', 140)).toBe('Rest today')
    expect(requestText('Rest today\u200b, then\u200b\u200bact', 140)).toBe('Rest today, then act')
    expect(fontSafe('Prepping\u200bconversations', 'serif500')).toBe('Prepping conversations')
    // 다른 보이지 않는 표시(소프트 하이픈·ZWJ·방향 표시)는 그대로 지운다.
    expect(requestText('Re\u00adst to\u200dday', 140)).toBe('Rest today')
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

describe('r5 — 타로 카드 이름("Two of Cups", "The Three of Cups")은 줄이 갈라지지 않는다', () => {
  const NAME =
    /\b(?:Ace|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Page|Knight|Queen|King) of (?:Cups|Wands|Swords|Pentacles)\b/
  it.each([
    'Pulled the Two of Cups?',
    'Seven of Pentacles: patience pays',
    'Knight of Swords: say it once, kindly',
    'Queen of Pentacles (reversed)',
    'The Three of Cups toasts everyone.',
    'Why the Five of Swords is not a loss',
  ])('%s', (text) => {
    for (const shape of [
      `s=beat&i=1&n=4&t=${ENC(text)}`,
      `s=cover&v=tarot&a=tarot%3A1&h=${ENC(text)}`,
      `v=tarot&t=x&h=${ENC(text)}`,
      `s=story&v=tarot&h=${ENC(text)}`,
    ]) {
      const c = inkCardFromQuery(q(shape))
      const f = c.plan.fits.h ?? c.plan.fits.head ?? c.plan.fits.text
      const name = NAME.exec(text)![0]
      expect(
        f.lines.some((l) => l.includes(name)),
        `${shape.slice(0, 10)} ${f.lines.join(' | ')}`
      ).toBe(true)
      expect(f.lines.join(' | '), shape).not.toMatch(/\bThe \|/)
    }
  })
})

// r6 — 이름을 절대 가르지 않는 규칙(28ccea712)은 릴스 비트처럼 가장 작은 크기에서도 "The Seven of
// Pentacles" 가 한 줄에 안 들어가는 상자에서 쪼갤 곳이 없어 "The Seven of…" 로 잘랐다(624개 중 35개).
// 이제 이름이 들어가는 크기가 하나라도 있으면 그대로 한 줄, 없을 때만 "The Seven | of Pentacles" 로 나눈다.
describe('r6 — 타로 카드 이름: 들어가면 한 줄, 안 들어가면 "of" 앞에서만 나누고, 말줄임은 없다', () => {
  const BEAT = (t: string) => `s=beat&v=tarot&i=2&n=5&a=tarot%3A70&t=${ENC(t)}`
  const RANK =
    /^(?:Ace|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Page|Knight|Queen|King) of (?:Cups|Wands|Swords|Pentacles)$/
  // 비트 헤드라인의 가장 작은 크기(84px, 폭 834)에서 한 줄로 들어가는가
  const oneLineAtMin = (t: string) =>
    !fit(t, {
      font: 'serif500',
      maxW: 834,
      maxLines: 1,
      sizes: [84],
      trackingEm: -0.018,
      mode: 'balance',
    }).over
  const headLines = (c: ReturnType<typeof inkCardFromQuery>) =>
    (c.plan.fits.h ?? c.plan.fits.head ?? c.plan.fits.text).lines

  it.each(CARD_NAME_INDEX.map((c) => [c.id, c.name] as const))(
    '%i: 비트 "The %s asks for patience"',
    (_, name) => {
      const text = `${/^The /.test(name) ? '' : 'The '}${name} asks for patience`
      const c = inkCardFromQuery(q(BEAT(text)))
      const lines = headLines(c)
      const where = lines.join(' | ')
      expect(c.fallback, where).toBe('')
      expect(c.plan.over).toBe(false)
      expect(where).not.toContain('…')
      expect(lines.join(' ')).toBe(text)
      if (!RANK.test(name)) return
      if (oneLineAtMin(`The ${name}`)) {
        // 들어가면 갈라지지 않는다(관사까지 한 줄)
        expect(
          lines.some((l) => l.includes(`The ${name}`)),
          where
        ).toBe(true)
      } else {
        // 가장 긴 이름만: "The Seven | of Pentacles" — "of" 앞에서만
        const [rank, suit] = name.split(' of ')
        const i = lines.findIndex((l) => l.endsWith(`The ${rank}`))
        expect(i, where).toBeGreaterThanOrEqual(0)
        expect(lines[i + 1], where).toMatch(new RegExp(`^of ${suit}\\b`))
      }
    }
  )

  it('78장 × 8가지 문장 × 8가지 카드 모양: 말줄임 0, 이름이 들어가는 모양에서는 갈라짐 0', () => {
    const phrasings = (n: string) => [
      `The ${n} asks for patience`,
      `${n} asks for patience`,
      `The ${n}: slow down today`,
      `Pulled the ${n}? Breathe first.`,
      `${n} (reversed)`,
      `${n}, reversed: wait`,
      `Today's card: the ${n}`,
      `The ${n} says rest`,
    ]
    const shapes: [string, (t: string, id: number) => string][] = [
      ['beat', (t) => BEAT(t)],
      ['reel', (t, id) => `s=cover&v=tarot&t=x&a=tarot%3A${id}&h=${ENC(t)}`],
      ['story', (t, id) => `s=story&v=tarot&t=${ENC('The Star')}&a=tarot%3A${id}&h=${ENC(t)}`],
      ['feed', (t, id) => `v=tarot&t=${ENC('Card of the day')}&a=tarot%3A${id}&h=${ENC(t)}`],
      [
        'fcover',
        (t, id) => `v=tarot&l=cover&t=${ENC('Card of the day')}&a=tarot%3A${id}&h=${ENC(t)}`,
      ],
      [
        'slide',
        (t, id) =>
          `s=slide&k=cover&i=1&n=5&v=tarot&a=tarot%3A${id}&t=${ENC(t)}&b=${ENC('Three small notes to keep.')}`,
      ],
      [
        'slide2',
        (t, id) =>
          `s=slide&k=detail&i=2&n=5&v=tarot&a=tarot%3A${id}&t=${ENC(t)}&b=${ENC('Keep it small and practical today.')}`,
      ],
      [
        'newpost',
        (t, id) =>
          `s=story&k=newpost&v=tarot&t=${ENC('Tarot · New reel')}&a=tarot%3A${id}&h=${ENC(t)}`,
      ],
    ]
    const RANK_W = '(?:Ace|Two|Three|Four|Five|Six|Seven|Eight|Nine|Ten|Page|Knight|Queen|King)'
    const split = new RegExp(
      `(?:\\b${RANK_W} \\| of (?:Cups|Wands|Swords|Pentacles)|\\b${RANK_W} of \\| (?:Cups|Wands|Swords|Pentacles)|\\bthe \\| ${RANK_W} of\\b)`,
      'i'
    )
    const worse = new RegExp(
      `(?:\\b${RANK_W} of \\| (?:Cups|Wands|Swords|Pentacles)|\\bthe \\| ${RANK_W} of\\b)`,
      'i'
    )
    const splits: Record<string, number> = {}
    for (const card of CARD_NAME_INDEX) {
      for (const t of phrasings(card.name)) {
        for (const [shape, make] of shapes) {
          const c = inkCardFromQuery(q(make(t, card.id)))
          const joined = headLines(c).join(' | ')
          expect(joined, `${shape} ${t}`).not.toContain('…')
          expect(c.fallback, `${shape} ${t}`).toBe('')
          if (split.test(joined)) splits[shape] = (splits[shape] ?? 0) + 1
          // 나눌 때도 "of" 앞에서만: "Seven of | Pentacles", "the | Seven of Pentacles" 는 없다
          expect(joined, `${shape} ${t}`).not.toMatch(worse)
        }
      }
    }
    // 이름이 언제나 들어가는 모양은 한 번도 가르지 않는다. 비트만 가장 긴 이름을 "of" 앞에서 나눈다.
    expect(Object.keys(splits).filter((k) => k !== 'beat')).toEqual([])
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

describe('V4 — 숫자 범위("9–5", "21–27")는 대시 뒤에서 끊지 않는다', () => {
  it.each([400, 520, 640, 760])('폭 %i', (maxW) => {
    for (const text of ['Office hours run 9–5 this week', 'Your best days: Dec 21–27 for Rats']) {
      const f = fit(text, { font: 'serif500', maxW, maxLines: 4, sizes: [96, 80, 64] })
      expect(f.lines.join(' | '), text).not.toMatch(/\d– \| \d/)
    }
    // 글자 사이 대시("nine—five", "Wood–Fire")는 여전히 끊을 수 있다
    const w = fit('Wood–Fire–Earth–Metal–Water', {
      font: 'serif500',
      maxW: 400,
      maxLines: 4,
      sizes: [96],
    })
    expect(w.lines.length).toBeGreaterThan(1)
  })
})

describe('키커가 헤드라인과 같으면(후크가 제목으로 돌아감) 분류 라벨로', () => {
  it('피드·스토리', () => {
    const t = 'Ox rising (Fire day)'
    const feed = specOf(
      inkCardFromQuery(q(`v=zodiac&a=animal%3Aox%3Afire&t=${ENC(t)}&h=${ENC(t)}`))
    )
    expect(feed.headline).toBe(t)
    expect(feed.kicker).not.toBe(t)
    const story = specOf(
      inkCardFromQuery(q(`s=story&v=zodiac&a=animal%3Aox%3Afire&t=${ENC(t)}&h=${ENC(t)}`))
    )
    expect(story.kicker).not.toBe(story.headline)
    // 다르면 그대로
    const other = specOf(
      inkCardFromQuery(q(`v=zodiac&a=animal%3Aox%3Afire&t=${ENC(t)}&h=${ENC('Oxen, ask today.')}`))
    )
    expect(other.kicker).toBe(t)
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

// r4 — 모든 띠 글(월요일 12띠 한눈에·입춘·설)은 띠를 나열하는 것이 내용이다. 한 마리 규칙이 상세 장의
// 제목("Rat, Ox, Tiger")을 지우고 본문을 첫 띠만 남기던 회귀.
describe('L4 — 모든 띠 글(za=all · 주간 띠)은 이미지 문구를 그대로 둔다', () => {
  const detail = (extra: string) =>
    specOf(
      inkCardFromQuery(
        q(
          `s=slide&k=detail&i=2&n=6&v=zodiac&a=${extra}&t=${ENC('Rat, Ox, Tiger')}&b=${ENC('Rat: Thu Dec 24. Ox: Sat Dec 26. Tiger: Tue Dec 22.')}`
        )
      )
    )
  it('월요일 상세 장(za=all) — 세 띠 제목과 본문 그대로', () => {
    const s = detail('el%3Aearth&za=all')
    expect(s.headline).toBe('Rat, Ox, Tiger')
    expect(s.body).toBe('Rat: Thu Dec 24. Ox: Sat Dec 26. Tiger: Tue Dec 22.')
  })
  it('za 가 없으면(한 마리 글) 여전히 한 마리 — 표시가 규칙을 끄는 유일한 길', () => {
    const s = detail('el%3Aearth')
    expect(s.headline).not.toBe('Rat, Ox, Tiger')
    expect(String(s.body)).not.toContain('Ox')
  })
  it('입춘(양 그림 + za=all) — 함께 가는 띠 목록 그대로', () => {
    const s = specOf(
      inkCardFromQuery(
        q(
          `s=slide&k=detail&i=2&n=4&v=zodiac&a=animal%3Agoat%3Afire&za=all&t=${ENC('The year works with')}&b=${ENC('Rabbit, Horse and Pig: a year that works with you.')}`
        )
      )
    )
    expect(s.body).toBe('Rabbit, Horse and Pig: a year that works with you.')
  })
  it('주간 띠(days=)가 있는 피드 카드는 za 이전에 저장된 URL 이어도 그대로', () => {
    const days = ENC('Mon21己巳,Tue22庚午,Wed23辛未,Thu24壬申,Fri25癸酉,Sat26甲戌,Sun27乙亥')
    const hook = 'Rats, Oxen, Tigers: your best day this week is here.'
    const s = specOf(
      inkCardFromQuery(q(`v=zodiac&a=el%3Aearth&days=${days}&t=${ENC('Week')}&h=${ENC(hook)}`))
    )
    expect(s.headline).toBe(hook)
  })
  it('비트·릴스 커버·스토리도 za=all 이면 그대로', () => {
    const two = 'Rat: Thursday. Ox: Saturday.'
    for (const query of [
      `s=beat&v=zodiac&a=el%3Aearth&za=all&t=${ENC(two)}`,
      `s=cover&v=zodiac&a=animal%3Agoat%3Afire&za=all&h=${ENC(two)}`,
      `s=story&k=newpost&v=zodiac&a=el%3Aearth&za=all&h=${ENC(two)}`,
    ]) {
      const s = specOf(inkCardFromQuery(q(query)))
      expect(s.text ?? s.headline).toBe(two)
    }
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
