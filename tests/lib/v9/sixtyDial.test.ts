// tests/lib/v9/sixtyDial.test.ts
//
// 60갑자 다이얼 모델 — 지금의 세운은 보는 사람 시간대의 민용 날짜(오너 결정 17: 立春 이 든
// 그날부터 새 세운), 태어난 해·인생 전환 색인, gen9.py 배치와 같은 좌표, 결정성(시계 무관).

import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  dialModel,
  ganjiIndex60,
  ganjiIndexOf,
  labelBox,
  DIAL_LABELS,
  LABEL_GAP,
  LABEL_SPACING,
  type DialBox,
  type DialModel,
} from '@/lib/v9/sixtyDial'
import { cardBackRing, yearRingIndex, DIAL_LABELS as RING_LABELS } from '@/lib/v9/ring'
import { pillarsForLocalDateString } from '@/lib/calendar-engine/periodPillars'
import { yearPillarOfSajuYear } from '@/lib/saju/datePillars'
import { getDateComponentsInTimezone } from '@/lib/datetime/timezone'

const SEOUL = 'Asia/Seoul'
const atSeoulNoon = (d: string) => new Date(`${d}T12:00:00+09:00`)

afterEach(() => {
  vi.useRealTimers()
})

describe('ganjiIndex60', () => {
  it('1997 → 丁丑 idx 13 · 2026 → 丙午 idx 42 · 1984 → 甲子 idx 0', () => {
    expect(ganjiIndex60(1997)).toBe(13)
    expect(ganjiIndex60(2026)).toBe(42)
    expect(ganjiIndex60(1984)).toBe(0)
    expect(yearPillarOfSajuYear(1997)).toEqual({ stem: '丁', branch: '丑' })
  })

  it('엔진 세운 간지와 1900–2100 전 구간에서 같다', () => {
    for (let y = 1900; y <= 2100; y++) {
      const p = yearPillarOfSajuYear(y)
      const n = ganjiIndex60(y)
      expect(n).toBe(ganjiIndexOf(p.stem, p.branch))
      expect(n).toBeGreaterThanOrEqual(0)
      expect(n).toBeLessThan(60)
      expect(ganjiIndex60(y + 60)).toBe(n)
    }
  })

  it('음양이 안 맞는 짝은 -1', () => {
    expect(ganjiIndexOf('甲', '丑')).toBe(-1)
    expect(ganjiIndexOf('?', '子')).toBe(-1)
  })
})

describe('dialModel — 지금', () => {
  it('2026-11-19 → 丙午, idx 42, 가운데 "2026 · 43 / 60"', () => {
    const m = dialModel({ nowDate: atSeoulNoon('2026-11-19'), timeZone: SEOUL })
    expect(m.centre).toEqual({ ganji: '丙午', sub: '2026 · 43 / 60' })
    expect(m.now).toEqual({ stem: '丙', branch: '午', sajuYear: 2026, index: 42 })
  })

  it('立春 경계: 2027-02-03 은 아직 丙午, 2027-02-05 는 丁未 (서울)', () => {
    expect(dialModel({ nowDate: atSeoulNoon('2027-02-03'), timeZone: SEOUL }).centre.ganji).toBe(
      '丙午'
    )
    const after = dialModel({ nowDate: atSeoulNoon('2027-02-05'), timeZone: SEOUL })
    expect(after.centre).toEqual({ ganji: '丁未', sub: '2027 · 44 / 60' })
  })

  it('결정 17 — 立春 이 든 현지 날 그 자체가 새 세운 (pillarsForLocalDate 와 같다)', () => {
    // 2027-02-04 서울은 立春 일 → 丁未.
    expect(dialModel({ nowDate: '2027-02-04' }).centre.ganji).toBe(
      pillarsForLocalDateString('2027-02-04', SEOUL).year.stem +
        pillarsForLocalDateString('2027-02-04', SEOUL).year.branch
    )
    expect(dialModel({ nowDate: '2027-02-04', timeZone: SEOUL }).centre.ganji).toBe('丁未')
  })

  it('Date 입력은 보는 사람 시간대의 민용 날짜로 읽는다 (서울 · LA · 키리티마티)', () => {
    const instants = [
      '2027-02-03T10:00:00Z',
      '2027-02-03T16:00:00Z',
      '2027-02-03T22:00:00Z',
      '2027-02-04T04:00:00Z',
      '2026-12-31T20:00:00Z',
    ]
    for (const iso of instants) {
      for (const tz of [SEOUL, 'America/Los_Angeles', 'Pacific/Kiritimati']) {
        const at = new Date(iso)
        const c = getDateComponentsInTimezone(at, tz)
        const local = `${c.year}-${String(c.month).padStart(2, '0')}-${String(c.day).padStart(2, '0')}`
        const p = pillarsForLocalDateString(local, tz).year
        const m = dialModel({ nowDate: at, timeZone: tz })
        expect(m.now).toMatchObject({ stem: p.stem, branch: p.branch, sajuYear: p.sajuYear })
      }
    }
  })

  // G14 — 보는 사람 시간대가 없거나 깨졌으면 UTC(서울 아님). 2027 立春 = 2027-02-04T01:4xZ 라
  // 2027-02-03T20:00Z 는 서울(02-04 05:00)로는 立春 날이지만 UTC 로는 아직 02-03 — 丙午.
  it('시간대가 없거나 깨졌으면 UTC — 서울 기준 존으로 읽지 않는다', () => {
    const at = new Date('2027-02-03T20:00:00Z')
    expect(dialModel({ nowDate: at, timeZone: SEOUL }).centre.ganji).toBe('丁未')
    for (const tz of [undefined, null, '', 'Not/AZone']) {
      expect(dialModel({ nowDate: at, timeZone: tz }).now).toEqual(
        dialModel({ nowDate: at, timeZone: 'UTC' }).now
      )
      expect(dialModel({ nowDate: at, timeZone: tz }).centre.ganji).toBe('丙午')
    }
    // 'YYYY-MM-DD' 입력도 같은 시간대 규칙으로 節 경계 날짜를 본다.
    expect(dialModel({ nowDate: '2027-02-03', timeZone: 'Not/AZone' }).now).toEqual(
      dialModel({ nowDate: '2027-02-03', timeZone: 'UTC' }).now
    )
  })

  it('시계를 읽지 않는다 — 시스템 시각을 바꿔도 같은 모델', () => {
    const input = { nowDate: atSeoulNoon('2026-11-19'), timeZone: SEOUL, bornYear: 1997 }
    const a = dialModel(input)
    vi.useFakeTimers()
    vi.setSystemTime(new Date('1990-01-01T00:00:00Z'))
    const b = dialModel(input)
    expect(b).toEqual(a)
  })
})

describe('dialModel — 표시와 기하 (gen9.py dial)', () => {
  const sample = () =>
    dialModel({
      nowDate: atSeoulNoon('2026-11-19'),
      timeZone: SEOUL,
      bornYear: 1997,
      turn: { year: 2032 },
    })

  it('태어난 해 1997 = 丁丑 idx 13, 인생 전환 2032 = idx 48', () => {
    const m = sample()
    expect(m.born?.n).toBe(13)
    expect(m.turn?.n).toBe(48)
    expect(m.labels.map((l) => l.text)).toEqual(['NOW', '2032', 'LIFE TURN', 'BORN · 丁丑 1997'])
  })

  it('지금·인생 전환 자리는 눈금에서 빠지고 甲년만 긴 눈금 (58개, major 6개)', () => {
    const m = sample()
    expect(m.ticks).toHaveLength(58)
    expect(m.ticks.some((t) => t.n === 42 || t.n === 48)).toBe(false)
    expect(m.ticks.filter((t) => t.major).map((t) => t.n)).toEqual([0, 10, 20, 30, 40, 50])
  })

  it('좌표가 디자인 원본과 같다 — 바늘 12시, 표시·라벨 자리', () => {
    const m = sample()
    expect(m.viewBox).toBe('0 0 300 300')
    expect(m.needle.line).toEqual({ x1: '150.0', y1: '82.0', x2: '150.0', y2: '42.0' })
    expect(m.needle.led).toEqual({ cx: '150.0', cy: '31.0', r: 3.6 })
    expect(m.born).toEqual({ n: 13, cx: '137.7', cy: '267.4', r: 3.6 })
    expect(m.turn?.rect).toEqual({ x: '216.4', y: '51.5', size: 6 })
    // gen9: 인생 전환 라벨 = (xn + 9, yn − 8) start 두 줄(줄 간격 14), 태어난 해 = (xb, yb + 20) middle.
    expect(m.labels[1]).toMatchObject({ x: '228.4', y: '46.5', anchor: 'start' })
    expect(m.labels[2]).toMatchObject({ x: '228.4', y: '60.5', anchor: 'start' })
    expect(m.labels[3]).toMatchObject({ x: '137.7', y: '287.4', anchor: 'middle' })
  })

  it('라벨은 viewBox 안에 머문다 (어느 해에 태어나도)', () => {
    for (let born = 1940; born <= 2025; born += 3) {
      const m = dialModel({ nowDate: '2026-11-19', bornYear: born, turn: { year: 2030 } })
      for (const l of m.labels) {
        const x = Number(l.x)
        const y = Number(l.y)
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(300)
        expect(y).toBeGreaterThan(0)
        expect(y).toBeLessThanOrEqual(300)
      }
    }
  })

  it('bornYear·turn 이 없으면 표시도 라벨도 없다', () => {
    const m = dialModel({ nowDate: '2026-11-19' })
    expect(m.born).toBeNull()
    expect(m.turn).toBeNull()
    expect(m.ticks).toHaveLength(59)
    expect(m.labels.map((l) => l.text)).toEqual(['NOW'])
  })

  it('ko 라벨과 접근성 이름', () => {
    const m = dialModel({
      nowDate: '2026-11-19',
      bornYear: 1997,
      turn: { year: 2032 },
      locale: 'ko',
    })
    expect(m.labels.map((l) => l.text)).toEqual([
      '지금',
      '2032',
      '인생 전환',
      '태어난 해 · 丁丑 1997',
    ])
    expect(m.ariaLabel).toBe(
      '60년 주기: 지금 丙午 2026 (60 중 43번째) · 태어난 해 · 丁丑 1997 · 인생 전환 2032'
    )
    const en = dialModel({ nowDate: '2026-11-19', bornYear: 1997, turn: { year: 2032 } })
    expect(en.ariaLabel).toBe(
      '60-year cycle: NOW 丙午 2026 (43 of 60) · BORN · 丁丑 1997 · LIFE TURN 2032'
    )
  })

  // QA VH-4 — 홈 샘플(인생 전환 2033)에서 EN 'LIFE TURN' 이 오른쪽 끝 고정으로 x 238 → 230 에 밀려
  // 사각(226–232)의 'L' 을 덮었다. 이제 어느 언어 · 어느 전환 해든 라벨 상자는 표시와 LABEL_GAP 이상.
  it('인생 전환 라벨은 사각 표시에 닿지 않는다 (en · ko, 홈 샘플 2033 포함)', () => {
    const apart = (a: { x: number; y: number; w: number; h: number }, b: typeof a) =>
      a.x >= b.x + b.w + LABEL_GAP ||
      b.x >= a.x + a.w + LABEL_GAP ||
      a.y >= b.y + b.h + LABEL_GAP ||
      b.y >= a.y + a.h + LABEL_GAP
    for (const locale of ['en', 'ko'] as const) {
      for (let year = 2027; year <= 2085; year++) {
        const m = dialModel({
          nowDate: '2026-11-26',
          timeZone: SEOUL,
          bornYear: 1997,
          turn: { year },
          locale,
        })
        if (!m.turn) continue
        const rect = {
          x: Number(m.turn.rect.x),
          y: Number(m.turn.rect.y),
          w: m.turn.rect.size,
          h: m.turn.rect.size,
        }
        const turnLabels = m.labels.filter((l) => l.role === 'turn')
        expect(turnLabels[0].text).toBe(String(year))
        expect(turnLabels.length).toBeGreaterThanOrEqual(2)
        for (const l of turnLabels) expect(apart(labelBox(l), rect)).toBe(true)
      }
    }
    // 홈 샘플: EN 은 같은 정렬로 사각 위에 쌓인다(x 230 start, 사각 위쪽).
    const en = dialModel({
      nowDate: '2026-11-26',
      timeZone: SEOUL,
      bornYear: 1997,
      turn: { year: 2033 },
    })
    expect(en.turn?.rect).toEqual({ x: '226.0', y: '59.3', size: 6 })
    expect(en.labels[1]).toMatchObject({ text: '2033', x: '230.0', y: '36.3', anchor: 'start' })
    expect(en.labels[2]).toMatchObject({
      text: 'LIFE TURN',
      x: '230.0',
      y: '50.3',
      anchor: 'start',
    })
    // ko '인생 전환' 은 원래 자리(옆)에 들어간다.
    const ko = dialModel({
      nowDate: '2026-11-26',
      timeZone: SEOUL,
      bornYear: 1997,
      turn: { year: 2033 },
      locale: 'ko',
    })
    expect(ko.labels[2]).toMatchObject({
      text: '인생 전환',
      x: '238.0',
      y: '68.3',
      anchor: 'start',
    })
  })

  it('영어 라벨에 한글이 없다', () => {
    for (const bi of Object.values(DIAL_LABELS)) expect(bi.en).not.toMatch(/[가-힯]/)
  })
})

// D23 — 인생 전환 해가 3·6·9·12시 언저리면 대체 자리 라벨이 BORN · 눈금에 겹치고 'LIFE TURN' 이
// viewBox(300) 밖 y≈301 로 나갔다. 다이얼의 상대 배치는 (태어난 해 − 지금) mod 60 과 (전환 해 −
// 지금) mod 60 으로만 정해지므로, 지금 하나에 태어난 해 60개 × 전환 해 60개(birth+20 … birth+79)
// 면 모든 배치를 다 본다. 라벨 상자(labelBox — 모델과 같은 셈)는 그린 기하에서 직접 확인한다.
describe('dialModel — 라벨 기하 전수 (D23)', () => {
  const NOW_DATE = '2026-11-26' // 丙午 — 3시 = 2041, 6시 = 2056, 9시 = 2071, 12시 = 2086

  const touch = (a: DialBox, b: DialBox, gap: number) =>
    a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap

  /** 선분이 상자를 지나는가 — Liang–Barsky 자르기. */
  const segmentHitsBox = (x1: number, y1: number, x2: number, y2: number, b: DialBox) => {
    const dx = x2 - x1
    const dy = y2 - y1
    let t0 = 0
    let t1 = 1
    const edges: [number, number][] = [
      [-dx, x1 - b.x],
      [dx, b.x + b.w - x1],
      [-dy, y1 - b.y],
      [dy, b.y + b.h - y1],
    ]
    for (const [pp, q] of edges) {
      if (pp === 0) {
        if (q < 0) return false
        continue
      }
      const r = q / pp
      if (pp < 0) t0 = Math.max(t0, r)
      else t1 = Math.min(t1, r)
      if (t0 > t1) return false
    }
    return true
  }

  const centreDistance = (b: DialBox) =>
    Math.hypot(Math.max(b.x - 150, 0, 150 - (b.x + b.w)), Math.max(b.y - 150, 0, 150 - (b.y + b.h)))
  const pointDistance = (px: number, py: number, b: DialBox) =>
    Math.hypot(Math.max(b.x - px, 0, px - (b.x + b.w)), Math.max(b.y - py, 0, py - (b.y + b.h)))

  /** 모델 하나의 기하 위반 목록(없으면 빈 배열) + 표시에서 라벨 묶음까지의 거리. */
  function violations(m: DialModel) {
    const out: string[] = []
    const boxes = m.labels.map((l) => ({ l, b: labelBox(l) }))
    const segs = [...m.ticks, m.needle.line, ...(m.turn ? [m.turn.line] : [])].map((t) => [
      Number(t.x1),
      Number(t.y1),
      Number(t.x2),
      Number(t.y2),
    ])
    const led = m.needle.led
    const markers: [string, DialBox][] = [
      ['LED', { x: Number(led.cx) - led.r, y: Number(led.cy) - led.r, w: 2 * led.r, h: 2 * led.r }],
    ]
    if (m.turn) {
      const r = m.turn.rect
      markers.push(['turn', { x: Number(r.x), y: Number(r.y), w: r.size, h: r.size }])
    }
    if (m.born) {
      const c = m.born
      markers.push([
        'born',
        { x: Number(c.cx) - c.r, y: Number(c.cy) - c.r, w: 2 * c.r, h: 2 * c.r },
      ])
    }
    for (const [i, { l, b }] of boxes.entries()) {
      if (l.role === 'now') continue
      const tag = `${l.role} '${l.text}'`
      if (b.x < 0 || b.y < 0 || b.x + b.w > 300 || b.y + b.h > 300)
        out.push(`${tag} outside viewBox`)
      if (centreDistance(b) < m.ring.r) out.push(`${tag} crosses the ring`)
      if (segs.some(([x1, y1, x2, y2]) => segmentHitsBox(x1, y1, x2, y2, b)))
        out.push(`${tag} crosses a tick or needle`)
      for (const [name, mk] of markers)
        if (touch(b, mk, LABEL_GAP)) out.push(`${tag} touches the ${name} marker`)
      for (const o of boxes.slice(0, i))
        if (o.l.role !== l.role && touch(b, o.b, LABEL_SPACING))
          out.push(`${tag} touches ${o.l.role} '${o.l.text}'`)
    }
    const groupDistance = (role: 'turn' | 'born', px: number, py: number) => {
      const own = boxes.filter((x) => x.l.role === role).map((x) => x.b)
      return Math.min(...own.map((b) => pointDistance(px, py, b)))
    }
    const dist = {
      turn: m.turn
        ? groupDistance('turn', Number(m.turn.rect.x) + 3, Number(m.turn.rect.y) + 3)
        : 0,
      born: m.born ? groupDistance('born', Number(m.born.cx), Number(m.born.cy)) : 0,
    }
    return { out, dist }
  }

  for (const locale of ['en', 'ko'] as const) {
    it(`${locale}: 모든 상대 배치에서 라벨은 viewBox 안 · 고리 밖 · 표시와 서로에 닿지 않는다`, () => {
      const bad: string[] = []
      let far = 0
      for (let born = 1946; born <= 2005; born++) {
        for (let year = born + 20; year < born + 80; year++) {
          const m = dialModel({ nowDate: NOW_DATE, bornYear: born, turn: { year }, locale })
          const { out, dist } = violations(m)
          if (out.length) bad.push(`born ${born} turn ${year}: ${out.join('; ')}`)
          // EN 은 라벨 묶음이 제 표시 곁(60 단위 안)에 머문다 — 3·9시는 좁은 꼴로 표시 위아래.
          if (locale === 'en' && Math.max(dist.turn, dist.born) > 60) far++
        }
      }
      expect(bad.slice(0, 5)).toEqual([])
      expect(far).toBe(0)
    })
  }

  it('전환만 · 태어난 해만 있어도 3·6·9·12시 어디든 겹치지 않는다', () => {
    for (const locale of ['en', 'ko'] as const) {
      for (let k = 0; k < 60; k++) {
        const t = dialModel({ nowDate: NOW_DATE, turn: { year: 2026 + k }, locale })
        const b = dialModel({ nowDate: NOW_DATE, bornYear: 1966 + k, locale })
        expect(violations(t).out).toEqual([])
        expect(violations(b).out).toEqual([])
      }
    }
  })

  it("3·6·9·12시의 'LIFE TURN' (2041 · 2056 · 2071 · 2086) — 6시도 viewBox 안", () => {
    for (const year of [2041, 2056, 2071, 2086]) {
      const m = dialModel({ nowDate: NOW_DATE, bornYear: 1990, turn: { year } })
      const turn = m.labels.filter((l) => l.role === 'turn')
      expect(turn.map((l) => l.text).join(' ')).toBe(`${year} LIFE TURN`)
      for (const l of turn) {
        const b = labelBox(l)
        expect(b.y + b.h).toBeLessThanOrEqual(300)
        expect(b.y).toBeGreaterThanOrEqual(0)
      }
      expect(violations(m).out).toEqual([])
    }
  })

  it('라벨 자간은 그리는 값과 어림 값이 같다 (NOW 1.2 · 인생 전환 0.4 · 태어난 해 0.6)', () => {
    const m = dialModel({ nowDate: NOW_DATE, bornYear: 1997, turn: { year: 2033 } })
    expect(m.labels.map((l) => [l.role, l.letterSpacing])).toEqual([
      ['now', 1.2],
      ['turn', 0.4],
      ['turn', 0.4],
      ['born', 0.6],
    ])
  })
})

describe('lib/v9/ring — 가벼운 잎 모듈', () => {
  it('yearRingIndex 산술 = 엔진 간지 색인 (1900–2100)', () => {
    for (let y = 1900; y <= 2100; y++) expect(yearRingIndex(y)).toBe(ganjiIndex60(y))
  })

  it('DIAL_LABELS 는 한 출처 (sixtyDial 이 다시 내보낸다)', () => {
    expect(DIAL_LABELS).toBe(RING_LABELS)
  })

  it('카드 뒷면 고리 — 눈금 60(양간 30) · 子년 점 5 · 12시 = 지정 색인 · 결정적', () => {
    const r = cardBackRing(42)
    expect(r.viewBox).toBe('0 0 320 344')
    expect(r.ticks).toHaveLength(60)
    expect(r.ticks.filter((t) => t.yang)).toHaveLength(30)
    expect(r.dots).toHaveLength(5)
    const top = r.ticks.find((t) => t.n === 42)!
    expect(top.x2).toBe('160.0')
    expect(top.y2).toBe('50.0')
    expect(cardBackRing(42)).toEqual(r)
  })
})
