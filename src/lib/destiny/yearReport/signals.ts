/**
 * 신년 리포트 — 달마다 신호 세기, "기댈 창 / 천천히 갈 창", 두 체계가 모두 조용한 달, 하늘의
 * 주요 접촉 [top] 고르기. 판정은 엔진이 한다(모델이 고르지 않게) — 표의 관계 종류와 날짜가 찍힌
 * 하늘 사건을 세는 결정론 규칙. 순수 함수, 시계 없음.
 *
 *  - 사주 마찰 = 충·형·파·해·원진·반음, 협력 = 합·육합·반합·삼합(공망·같은 글자는 세지 않음).
 *  - 하늘 사건(그 달 날짜 안) = 느린 행성 정확각, 개인·사회 행성 정지(수·금·화·목·토),
 *    일·월식. 사인 진입·세대 행성 정지는 세지 않는다(느낌이 아니라 배경).
 *    딱딱함 = 사각·대립 정확, 본명 접촉이 있는 일·월식. 부드러움 = 삼분·육분 정확.
 *  - 점수 = 협력 − 마찰 + 부드러운 하늘 − 딱딱한 하늘. 기댈 창 3 = 점수 높은 순, 천천히 갈 창
 *    2 = 낮은 순(기댈 창과 겹치지 않게). 동점은 마찰 적은(많은) 달, 그다음 이른 달.
 *  - 조용한 달 = 사주 마찰 0 이고 하늘 사건 ≤1. 사주는 조용한데 하늘이 바쁜 달 = 마찰 0, 하늘 ≥2.
 *  - [top] 접촉 = 느린 행성 × 본명 점 가중치(천체 · 대상 · 각) 상위 6 — 창 안에 정확이 있어야
 *    하고, 정확이 모두 기준일 전이면 절반으로 친다.
 */
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import type { YearReportFacts, YearTransit } from './facts'

const FRICTION: ReadonlySet<LuckRelationKind> = new Set<LuckRelationKind>([
  '천간충',
  '지지충',
  '지지형',
  '지지파',
  '지지해',
  '원진',
  '반음',
])
const COOPERATIVE: ReadonlySet<LuckRelationKind> = new Set<LuckRelationKind>([
  '천간합',
  '지지육합',
  '반합',
  '지지삼합',
])
/** 달의 "바쁨"에 세는 정지 — 세대 행성(천왕·해왕·명왕) 정지는 배경이라 뺀다. */
const BUSY_STATIONS = new Set(['Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'])
/** 정확 날짜를 "무렵"으로만 말할 천체 — 하루 움직임이 작아 날짜가 며칠 번진다. */
export const OUTER_BODIES: ReadonlySet<string> = new Set(['Uranus', 'Neptune', 'Pluto'])

export type SkyTone = 'hard' | 'soft' | 'neutral'

export interface MonthSkyEvent {
  date: string
  kind: 'exact' | 'station' | 'eclipse'
  tone: SkyTone
  /** 상위 접촉([top])이면 true. */
  top: boolean
  /** 같은 사건을 사실표의 다른 줄과 잇는 키. */
  key: string
}

export interface MonthSignal {
  n: number
  friction: number
  cooperative: number
  sky: MonthSkyEvent[]
  score: number
}

export interface YearSignals {
  months: MonthSignal[]
  leanIn: number[]
  goSlow: number[]
  quietBoth: number[]
  sajuCalmSkyBusy: number[]
  /** [top] 접촉 키 'body|aspect|target'. */
  top: Set<string>
}

const BODY_W: Record<string, number> = {
  Saturn: 3,
  Jupiter: 2.5,
  Pluto: 2,
  Uranus: 2,
  Neptune: 2,
}
const TARGET_W: Record<string, number> = {
  Sun: 3,
  Moon: 3,
  Ascendant: 3,
  MC: 2.5,
  Venus: 2,
  Mars: 2,
  Mercury: 1.5,
  Jupiter: 1,
  Saturn: 1,
}
const ASPECT_W: Record<string, number> = {
  conjunction: 3,
  opposition: 2.5,
  square: 2.5,
  trine: 2,
  sextile: 1.5,
}

/** 느린 행성 접촉 가중치 = 천체 × 대상 × 각(표에 없으면 천체 1.5 · 대상 1 · 각 1). */
export function transitWeight(body: string, target: string, aspect: string): number {
  return (BODY_W[body] ?? 1.5) * targetWeight(target) * (ASPECT_W[aspect] ?? 1)
}

/** 본명 점 가중치(식 접촉 가중치에도 쓴다). */
export function targetWeight(target: string): number {
  return TARGET_W[target] ?? 1
}

export const transitKey = (t: Pick<YearTransit, 'body' | 'aspect' | 'target'>) =>
  `${t.body}|${t.aspect}|${t.target}`

function toneOf(aspect: string): SkyTone {
  if (aspect === 'square' || aspect === 'opposition') return 'hard'
  if (aspect === 'trine' || aspect === 'sextile') return 'soft'
  return 'neutral'
}

/** 느린 행성 접촉 상위 N(기본 6). moonArc(시간 미상 달 범위)는 근사라 0.8배. */
export function topTransits(f: YearReportFacts, n = 6): Set<string> {
  const a = f.astro
  if (!a) return new Set()
  const rows = [
    ...a.transits.map((t) => ({ t, approx: 1 })),
    ...a.moonArc.map((t) => ({ t, approx: 0.8 })),
  ]
  const scored = rows
    .map(({ t, approx }, i) => {
      const exacts = t.events.filter((e) => e.kind === 'exact')
      if (!exacts.length) return null
      const future = exacts.some((e) => e.date >= f.asOf)
      const w = transitWeight(t.body, t.target, t.aspect) * approx * (future ? 1 : 0.5)
      return { key: transitKey(t), w, i }
    })
    .filter((x): x is { key: string; w: number; i: number } => x !== null)
    .sort((x, y) => y.w - x.w || x.i - y.i)
  return new Set(scored.slice(0, n).map((x) => x.key))
}

function skyEventsIn(f: YearReportFacts, from: string, to: string, top: Set<string>) {
  const a = f.astro
  if (!a) return []
  const inside = (d: string) => d >= from && d <= to
  const out: MonthSkyEvent[] = []
  for (const t of [...a.transits, ...a.moonArc]) {
    const key = transitKey(t)
    for (const e of t.events)
      if (e.kind === 'exact' && inside(e.date))
        out.push({ date: e.date, kind: 'exact', tone: toneOf(t.aspect), top: top.has(key), key })
  }
  for (const s of a.stations)
    if (BUSY_STATIONS.has(s.body) && inside(s.date))
      out.push({
        date: s.date,
        kind: 'station',
        tone: 'neutral',
        top: false,
        key: `${s.body}|${s.kind}`,
      })
  for (const e of a.eclipses)
    if (inside(e.date))
      out.push({
        date: e.date,
        kind: 'eclipse',
        tone: e.contacts.length ? 'hard' : 'neutral',
        top: false,
        key: `eclipse|${e.date}`,
      })
  return out.sort((x, y) => x.date.localeCompare(y.date))
}

export function yearSignals(f: YearReportFacts): YearSignals {
  const top = topTransits(f)
  const months: MonthSignal[] = f.months.map((m) => {
    const friction = m.relations.filter((r) => FRICTION.has(r.kind)).length
    const cooperative = m.relations.filter((r) => COOPERATIVE.has(r.kind)).length
    const sky = skyEventsIn(f, m.startDate, m.lastDay, top)
    const hard = sky.filter((e) => e.tone === 'hard').length
    const soft = sky.filter((e) => e.tone === 'soft').length
    return { n: m.n, friction, cooperative, sky, score: cooperative - friction + soft - hard }
  })
  const leanIn = [...months]
    .sort((x, y) => y.score - x.score || x.friction - y.friction || x.n - y.n)
    .slice(0, 3)
    .map((m) => m.n)
  const goSlow = [...months]
    .filter((m) => !leanIn.includes(m.n))
    .sort((x, y) => x.score - y.score || y.friction - x.friction || x.n - y.n)
    .slice(0, 2)
    .map((m) => m.n)
  const byN = (a: number, b: number) => a - b
  return {
    months,
    leanIn: leanIn.sort(byN),
    goSlow: goSlow.sort(byN),
    quietBoth: months.filter((m) => m.friction === 0 && m.sky.length <= 1).map((m) => m.n),
    sajuCalmSkyBusy: months.filter((m) => m.friction === 0 && m.sky.length >= 2).map((m) => m.n),
    top,
  }
}
