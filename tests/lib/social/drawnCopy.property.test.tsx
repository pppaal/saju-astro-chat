// @vitest-environment node
//
// 카드가 '그리는 글'은 어떤 경로로 만들어졌든 문구 규칙을 지나야 한다(r9). 검증 라운드마다 검사가 읽는 글과
// 카드가 그리는 글 사이에 새 변환이 나왔다(렌더 정리 → 띠 한 마리 자르기 → 폰트별 글리프·닮은꼴 → 공휴일
// → settle() 의 낱말 경계 자르기). 이제 카드 빌드 끝(inkCardFromQuery)에서 그려질 글을 요소 트리에서 직접
// 읽어 검사한다(drawnCopy.ts). 이 속성 테스트는 그 결과를 밖에서 다시 본다: 검증 라운드(r3~r8)의 프로브
// 문장 전부 + copySafety 골든 문장(drawnCopy.corpus.json sentences)과 r8 검증이 만든 ALL-CAPS 자르기 공격
// 238개(crafted)를, 그 글을 그릴 수 있는 모든 카드 종류·배치(피드 알마낙·커버·주간, 캐러셀 커버·제목·본문,
// 릴스 비트·커버, 스토리 아침·그림·새 게시물·목록, 날짜 라벨)로 그려서, 그려진 글 하나하나를 main 의 규칙
// (publicTextRules.main.oracle.ts — origin/main 사본)과 지금 브랜치의 규칙 둘 다로 본다. 하나도 걸리면 안 된다.
import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { inkCardFromQuery } from '@/lib/social/cardDesign/ink/request'
import { drawnCopy } from '@/lib/social/cardDesign/ink/drawnCopy'
import { bannedHits, copySafetyHits } from '@/lib/social/publicTextRules'
import * as MAIN from './publicTextRules.main.oracle'
import CORPUS from './drawnCopy.corpus.json'

const { sentences, crafted } = CORPUS as {
  sentences: string[]
  crafted: Array<{ kind: 'slide-t' | 'slide-cover'; text: string }>
}

const CATS = ['saju', 'zodiac', 'tarot', 'astrology', 'calendar', 'compatibility'] as const
const ART: Record<(typeof CATS)[number], string> = {
  saju: 'animal:rat:wood',
  zodiac: 'animal:horse:fire',
  tarot: 'tarot:16',
  astrology: 'planet:mars',
  calendar: 'el:earth',
  compatibility: 'el:water',
}
const TITLE = 'Wood-Rat day'
const DAYS = 'Mon14甲子,Tue15乙丑,Wed16丙寅,Thu17丁卯,Fri18戊辰,Sat19己巳,Sun20庚午'
const q = (o: Record<string, string>) => new URLSearchParams(o)

/** Every place a card can draw sentence `s` (the route's raw params: no URL builder pre-filters it). */
const PLACEMENTS: Array<[string, (s: string, v: string, a: string) => URLSearchParams | null]> = [
  ['feed almanac: hook', (s, v, a) => q({ v, a, t: TITLE, h: s })],
  ['feed almanac: title (kicker)', (s, v, a) => q({ v, a, t: s, h: 'Rest today.' })],
  ['feed almanac: body', (s, v, a) => q({ v, a, t: TITLE, h: 'Rest today.', b: s })],
  ['feed cover: hook', (s, v, a) => q({ v, a, l: 'cover', t: TITLE, h: s })],
  ['feed cover: body', (s, v, a) => q({ v, a, l: 'cover', t: TITLE, h: 'Rest today.', b: s })],
  ['feed week: hook + body', (s, v) => q({ v, days: DAYS, za: 'all', t: TITLE, h: s, b: s })],
  ['feed: zodiac one-animal hook', (s) => q({ v: 'zodiac', a: ART.zodiac, t: TITLE, h: s })],
  ['slide cover', (s, v, a) => q({ s: 'slide', k: 'cover', i: '1', n: '5', v, a, t: s, b: s })],
  [
    'slide heading',
    (s, v, a) =>
      q({ s: 'slide', k: 'detail', i: '2', n: '5', v, a, t: s, b: 'Small steps add up.' }),
  ],
  [
    'slide body',
    (s, v, a) => q({ s: 'slide', k: 'detail', i: '3', n: '5', v, a, t: 'Small steps', b: s }),
  ],
  ['reel beat', (s, v) => q({ s: 'beat', v, t: s, i: '2', n: '5' })],
  ['reel cover', (s, v, a) => q({ s: 'cover', v, a, h: s, t: TITLE })],
  ['story day (ring)', (s, v) => q({ s: 'story', v, a: 'ring:12', t: TITLE, h: s, b: s })],
  ['story art', (s, v, a) => q({ s: 'story', v, a, t: s, h: s })],
  ['story new post', (s, v, a) => q({ s: 'story', k: 'newpost', v, a, t: s, h: s })],
  [
    'story list item',
    (s, v, a) =>
      s.length <= 24 ? q({ s: 'story', v, a, h: 'Rest today.', li: `Lucky:${s}|Blue` }) : null,
  ],
  ['date label', (s, v, a) => (s.length <= 28 ? q({ v, a, h: 'Rest today.', dl: s }) : null)],
]

// verdicts by drawn text (labels repeat on every card)
const mainSeen = new Map<string, string[]>()
const headSeen = new Map<string, string[]>()
function mainHits(t: string): string[] {
  let h = mainSeen.get(t)
  if (!h) {
    h = [...new Set([...MAIN.copySafetyHits(t), ...MAIN.bannedHits(t)])]
    mainSeen.set(t, h)
  }
  return h
}
function headHits(t: string): string[] {
  let h = headSeen.get(t)
  if (!h) {
    h = [
      ...new Set([
        ...bannedHits(t, { field: true }),
        ...copySafetyHits(t, { field: true, onHoliday: true }),
      ]),
    ]
    headSeen.set(t, h)
  }
  return h
}

/** Drawn texts of the card for `p` that main's or this branch's rules flag (empty = clean). */
function flagged(p: URLSearchParams): string[] {
  const c = inkCardFromQuery(p)
  const out: string[] = []
  for (const t of drawnCopy(c.element)) {
    const m = mainHits(t)
    const h = headHits(t)
    if (m.length || h.length) out.push(`[${c.copy}] main=${m} head=${h} drew ${JSON.stringify(t)}`)
  }
  return out
}

const CRAFT_COVER_BODY = 'WOMBAT MOMENTUM, WARM WHIMSY.'
const CRAFT_DETAIL_BODY = 'WOMBAT MOMENTUM, WARM WHIMSY, MAXIMUM MOMENTUM WITH WARMTH AND WOW.'

describe('ink cards never draw a text the copy rules flag (property over the probe corpus)', () => {
  it('the corpus is the one the verifiers wrote', () => {
    expect(sentences.length).toBe(3117)
    expect(crafted.length).toBe(238)
  })

  it.each(PLACEMENTS)(
    '%s',
    (_, place) => {
      const bad: string[] = []
      sentences.forEach((s, i) => {
        const v = CATS[i % CATS.length]
        const p = place(s, v, ART[v])
        if (!p) return
        for (const f of flagged(p)) bad.push(`${f} — from ${JSON.stringify(s)}`)
      })
      expect(bad.slice(0, 20)).toEqual([])
    },
    120_000
  )

  it('the 238 crafted ALL-CAPS cuts are never drawn cut (r8 verifier: "THE BONUS IS YOURS…")', () => {
    const bad: string[] = []
    const sent: string[] = []
    for (const { kind, text } of crafted) {
      for (const v of ['astrology', 'saju', 'zodiac']) {
        // the verifier's own slides (verify-logic6 cutcraft2)
        const p =
          kind === 'slide-cover'
            ? q({ s: 'slide', k: 'cover', i: '1', n: '5', v, t: text, b: CRAFT_COVER_BODY })
            : q({ s: 'slide', k: 'detail', i: '2', n: '5', v, t: text, b: CRAFT_DETAIL_BODY })
        bad.push(...flagged(p))
        // each was cut into a money / health / engagement line: the card now draws the label instead
        if (inkCardFromQuery(p).copy === 'sent') sent.push(`${v} ${text}`)
      }
    }
    expect(bad).toEqual([])
    expect(sent).toEqual([])
  }, 120_000)
})
