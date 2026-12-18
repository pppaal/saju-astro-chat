/**
 * 신년 리포트 "우연 검사"(성장 계획 #6) — 사주와 출생 차트가 같은 삶의 쪽을 가리키는 창(수렴)이
 * 우연으로도 얼마나 생기는지 잰다. 엔진 판단은 바꾸지 않는다: 같은 엔진(buildYearReportFacts →
 * buildCrossTimeline)을 그대로 돌리고, 비교군에서만 하늘 사건의 날짜를 무작위 달로 옮긴다.
 *
 *   진짜:   합성 차트 N개(기본 200)의 엔진 출력 그대로.
 *   우연:   같은 차트에서 트랜짓 · 달 범위 줄마다 하나의 무작위 이동(창을 원으로 보고 돌린다 — 통과
 *           모양 · 정확 횟수 · 영역은 그대로, 달만 바뀐다)을, 식 날짜도 하나씩 무작위로. 사주 쪽
 *           (세운 · 12달의 닿음)은 그대로다. 차트마다 K번(기본 20).
 *
 * 재는 것:
 *   - 창 수(같은 달 · 같은 영역, 상한 없이)와 화면의 상한 5 를 씌운 수
 *   - 창이 하나 이상 / 상한(5)에 닿는 차트 비율
 *   - 하늘 사건 하나가 사주의 같은 영역 달에 떨어지는 비율(사건 적중률)
 *   - 차트마다 우연 K번 중 진짜 이상인 비율(작을수록 진짜가 우연보다 많다)
 *
 * 결정론: 출생 · 이동 모두 시드 난수(mulberry32), now 고정(2026-12-18). 출생은 합성이다(실존 인물 없음).
 *
 * 실행(저장소 루트):
 *   npx tsx --conditions react-server scripts/year-chance-test.mts \
 *     [--charts 200] [--shuffles 20] [--seed 2027] [--out <dir>]
 * 결과: <out>/chance.json(차트별 줄 + 요약), <out>/chance.md(요약 표). 기본 out = tmp/year-chance.
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { normalizeYearReportInput } from '@/lib/destiny/yearReport/input'
import {
  buildYearReportFacts,
  type YearReportFacts,
  type YearTransit,
} from '@/lib/destiny/yearReport/facts'
import { buildCrossTimeline, type CrossTimeline } from '@/lib/destiny/yearReport/crossTimeline'

// ── 인자 ──

function arg(name: string, dflt: string): string {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : dflt
}
const CHARTS = Number(arg('charts', '200'))
const SHUFFLES = Number(arg('shuffles', '20'))
const SEED = Number(arg('seed', '2027'))
const OUT = resolve(arg('out', 'tmp/year-chance'))
const NOW = new Date('2026-12-18T18:00:00Z')
const TARGET_YEAR = 2027
const CAP = 5

const say = (s: string) => process.stdout.write(`${s}\n`)

// ── 시드 난수 ──

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
type Rand = () => number
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]
const int = (r: Rand, n: number) => Math.floor(r() * n)

// ── 날짜 ──

const DAY = 86_400_000
const dayNum = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / DAY
const ymd = (n: number) => new Date(n * DAY).toISOString().slice(0, 10)
const pad2 = (n: number) => String(n).padStart(2, '0')

// ── 합성 출생 ──

const CITIES = [
  { lat: 40.71, lng: -74.01, tz: 'America/New_York' },
  { lat: 41.88, lng: -87.63, tz: 'America/Chicago' },
  { lat: 34.05, lng: -118.24, tz: 'America/Los_Angeles' },
  { lat: 29.76, lng: -95.37, tz: 'America/Chicago' },
  { lat: 33.45, lng: -112.07, tz: 'America/Phoenix' },
  { lat: 39.74, lng: -104.99, tz: 'America/Denver' },
  { lat: 47.61, lng: -122.33, tz: 'America/Los_Angeles' },
  { lat: 33.75, lng: -84.39, tz: 'America/New_York' },
  { lat: 25.76, lng: -80.19, tz: 'America/New_York' },
  { lat: 30.27, lng: -97.74, tz: 'America/Chicago' },
  { lat: 43.65, lng: -79.38, tz: 'America/Toronto' },
  { lat: 21.31, lng: -157.86, tz: 'Pacific/Honolulu' },
  { lat: 51.51, lng: -0.13, tz: 'Europe/London' },
  { lat: 37.57, lng: 126.98, tz: 'Asia/Seoul' },
] as const

interface Birth {
  birthDate: string
  birthTime?: string
  birthTimeUnknown: boolean
  gender: 'female' | 'male'
  latitude: number
  longitude: number
  timezone: string
  birthCityUnknown: false
}

function births(n: number, r: Rand): Birth[] {
  const lo = dayNum('1950-01-01')
  const hi = dayNum('2005-12-31')
  const out: Birth[] = []
  for (let i = 0; i < n; i++) {
    const c = pick(r, CITIES)
    const unknown = r() < 0.2
    out.push({
      birthDate: ymd(lo + int(r, hi - lo + 1)),
      ...(unknown ? {} : { birthTime: `${pad2(int(r, 24))}:${pad2(int(r, 60))}` }),
      birthTimeUnknown: unknown,
      gender: i % 2 ? 'male' : 'female',
      latitude: c.lat,
      longitude: c.lng,
      timezone: c.tz,
      birthCityUnknown: false,
    })
  }
  return out
}

// ── 하늘 사건 옮기기(비교군만) ──

interface Seg {
  a: number
  b: number
  exacts: Array<{ i: number; retro?: boolean }>
}

/** crossTimeline.passesOf 와 같은 읽기 — 줄의 사건을 오브 통과(창 안 날짜 번호)로. */
function segsOf(t: YearTransit, from: number, W: number): Seg[] {
  const out: Seg[] = []
  let cur: number | null = t.inOrbAtStart ? 0 : null
  let ex: Seg['exacts'] = []
  for (const e of t.events) {
    const i = Math.min(W - 1, Math.max(0, dayNum(e.date) - from))
    if (e.kind === 'enter') {
      cur = i
      ex = []
    } else if (e.kind === 'exact') ex.push({ i, retro: e.retro })
    else {
      out.push({ a: cur ?? 0, b: i, exacts: ex })
      cur = null
      ex = []
    }
  }
  if (cur !== null || ex.length) out.push({ a: cur ?? 0, b: W - 1, exacts: ex })
  return out
}

/** 줄 하나를 off 날만큼 원으로 돌린다 — 창 끝을 넘는 통과는 둘로 나뉘고, 맞닿은 조각은 다시 붙는다. */
function rotateRow(t: YearTransit, from: number, W: number, off: number): YearTransit {
  const segs: Seg[] = []
  for (const s of segsOf(t, from, W)) {
    const a = s.a + off
    const b = s.b + off
    const ex = s.exacts.map((x) => ({ ...x, i: x.i + off }))
    if (b < W) segs.push({ a, b, exacts: ex })
    else if (a >= W)
      segs.push({ a: a - W, b: b - W, exacts: ex.map((x) => ({ ...x, i: x.i - W })) })
    else {
      segs.push({ a, b: W - 1, exacts: ex.filter((x) => x.i < W) })
      segs.push({
        a: 0,
        b: b - W,
        exacts: ex.filter((x) => x.i >= W).map((x) => ({ ...x, i: x.i - W })),
      })
    }
  }
  segs.sort((x, y) => x.a - y.a)
  const merged: Seg[] = []
  for (const s of segs) {
    const prev = merged[merged.length - 1]
    if (prev && s.a <= prev.b + 1) {
      prev.b = Math.max(prev.b, s.b)
      prev.exacts.push(...s.exacts)
    } else merged.push({ ...s, exacts: [...s.exacts] })
  }
  const events: YearTransit['events'] = []
  for (const s of merged) {
    if (s.a !== 0) events.push({ kind: 'enter', date: ymd(from + s.a) })
    for (const x of s.exacts.sort((p, q) => p.i - q.i))
      events.push({ kind: 'exact', date: ymd(from + x.i), ...(x.retro ? { retro: true } : {}) })
    if (s.b !== W - 1) events.push({ kind: 'leave', date: ymd(from + s.b) })
  }
  return { ...t, inOrbAtStart: merged.length > 0 && merged[0].a === 0, events }
}

/** r 가 null 이면 0 날 돌리기(자기 검사 — 진짜와 같은 결과가 나와야 한다). */
function shuffledFacts(f: YearReportFacts, r: Rand | null): YearReportFacts {
  const a = f.astro
  if (!a) return f
  const from = dayNum(a.window.from)
  const W = dayNum(a.window.toExclusive) - from
  const rot = (t: YearTransit) => rotateRow(t, from, W, r ? int(r, W) : 0)
  return {
    ...f,
    astro: {
      ...a,
      transits: a.transits.map(rot),
      moonArc: a.moonArc.map(rot),
      eclipses: r ? a.eclipses.map((e) => ({ ...e, date: ymd(from + int(r, W)) })) : a.eclipses,
    },
  }
}

// ── 재기 ──

interface Measure {
  windows: number
  capped: number
  events: number
  hits: number
}

function measure(cross: CrossTimeline): Measure {
  const windows = cross.meetings.convergences.length
  let events = 0
  let hits = 0
  for (const e of cross.sky.events) {
    const ex = e.exacts.filter((x) => !x.past)
    if (!ex.length) continue
    events += 1
    const hit = cross.saju.months.some(
      (m) =>
        ex.some((x) => x.date >= m.from && x.date <= m.to) &&
        m.touches.some((t) => t.texture !== 'lighter' && t.area === e.area)
    )
    if (hit) hits += 1
  }
  return { windows, capped: Math.min(CAP, windows), events, hits }
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0)
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 1000) / 10 : 0)
const r2 = (n: number) => Math.round(n * 100) / 100

async function main() {
  const r = mulberry32(SEED)
  const list = births(CHARTS, r)
  const rows: Array<{
    i: number
    timeUnknown: boolean
    tz: string
    real: Measure
    chance: { windowsMean: number; cappedMean: number; hitRate: number; atLeastReal: number }
  }> = []
  const chanceAll: Measure[] = []
  let identityMismatch = 0
  const t0 = Date.now()
  for (let i = 0; i < list.length; i++) {
    const b = list[i]
    const n = normalizeYearReportInput(b, b.timezone, TARGET_YEAR)
    const facts = await buildYearReportFacts(n.factsInput, { now: NOW, targetYear: TARGET_YEAR })
    if (facts.degraded || !facts.astro) {
      say(`chart ${i}: skipped (no sky)`)
      continue
    }
    const real = measure(buildCrossTimeline(facts, { maxConvergences: 999 }))
    const same = measure(buildCrossTimeline(shuffledFacts(facts, null), { maxConvergences: 999 }))
    if (JSON.stringify(same) !== JSON.stringify(real)) identityMismatch += 1
    const sims: Measure[] = []
    for (let k = 0; k < SHUFFLES; k++)
      sims.push(measure(buildCrossTimeline(shuffledFacts(facts, r), { maxConvergences: 999 })))
    chanceAll.push(...sims)
    rows.push({
      i,
      timeUnknown: b.birthTimeUnknown,
      tz: b.timezone,
      real,
      chance: {
        windowsMean: r2(mean(sims.map((s) => s.windows))),
        cappedMean: r2(mean(sims.map((s) => s.capped))),
        hitRate: pct(
          sims.reduce((s, x) => s + x.hits, 0),
          sims.reduce((s, x) => s + x.events, 0)
        ),
        atLeastReal: r2(sims.filter((s) => s.windows >= real.windows).length / sims.length),
      },
    })
    if ((i + 1) % 20 === 0)
      say(`${i + 1}/${list.length} charts (${Math.round((Date.now() - t0) / 1000)}s)`)
  }

  const realM = rows.map((x) => x.real)
  const side = (ms: Measure[]) => ({
    charts: ms.length,
    windowsMean: r2(mean(ms.map((m) => m.windows))),
    cappedMean: r2(mean(ms.map((m) => m.capped))),
    atLeastOnePct: pct(ms.filter((m) => m.windows >= 1).length, ms.length),
    atCapPct: pct(ms.filter((m) => m.windows >= CAP).length, ms.length),
    eventHitRatePct: pct(
      ms.reduce((s, m) => s + m.hits, 0),
      ms.reduce((s, m) => s + m.events, 0)
    ),
    skyEventsMean: r2(mean(ms.map((m) => m.events))),
  })
  const summary = {
    seed: SEED,
    charts: rows.length,
    shufflesPerChart: SHUFFLES,
    now: NOW.toISOString(),
    targetYear: TARGET_YEAR,
    cap: CAP,
    /** 0 날 돌리기가 진짜와 다른 차트 수 — 0 이어야 옮기기가 사건을 망가뜨리지 않는다. */
    identityMismatch,
    real: side(realM),
    chance: side(chanceAll),
    perChart: {
      realAboveChanceMeanPct: pct(
        rows.filter((x) => x.real.windows > x.chance.windowsMean).length,
        rows.length
      ),
      realBelowChanceMeanPct: pct(
        rows.filter((x) => x.real.windows < x.chance.windowsMean).length,
        rows.length
      ),
      medianAtLeastReal: r2(
        [...rows.map((x) => x.chance.atLeastReal)].sort((a, b) => a - b)[
          Math.floor(rows.length / 2)
        ] ?? 0
      ),
      pLt05Pct: pct(rows.filter((x) => x.chance.atLeastReal < 0.05).length, rows.length),
    },
    knownTime: side(rows.filter((x) => !x.timeUnknown).map((x) => x.real)),
    unknownTime: side(rows.filter((x) => x.timeUnknown).map((x) => x.real)),
  }

  mkdirSync(OUT, { recursive: true })
  writeFileSync(join(OUT, 'chance.json'), JSON.stringify({ summary, rows }, null, 1))
  const s = summary
  const md = [
    `# Year report chance test (${s.targetYear})`,
    '',
    `${s.charts} synthetic charts, ${s.shufflesPerChart} shuffles each, seed ${s.seed}, now ${s.now}.`,
    'Chance = the same engine with each sky row (transit / Moon-range pass, eclipse) moved to a random point',
    'of the sky window (rotated on a circle, so pass shape, exact count and area stay); saju is untouched.',
    '',
    '| | real | chance |',
    '|---|---|---|',
    `| windows per chart (no cap) | ${s.real.windowsMean} | ${s.chance.windowsMean} |`,
    `| windows per chart (cap ${s.cap}, as shown) | ${s.real.cappedMean} | ${s.chance.cappedMean} |`,
    `| charts with at least 1 window | ${s.real.atLeastOnePct}% | ${s.chance.atLeastOnePct}% |`,
    `| charts at the cap (${s.cap}+) | ${s.real.atCapPct}% | ${s.chance.atCapPct}% |`,
    `| sky events landing in a saju month on the same area | ${s.real.eventHitRatePct}% | ${s.chance.eventHitRatePct}% |`,
    `| sky events per chart | ${s.real.skyEventsMean} | ${s.chance.skyEventsMean} |`,
    '',
    `Per chart: real above its own chance mean ${s.perChart.realAboveChanceMeanPct}%, below ${s.perChart.realBelowChanceMeanPct}%;`,
    `median share of shuffles with at least the real count ${s.perChart.medianAtLeastReal};`,
    `charts where fewer than 5% of shuffles reach the real count: ${s.perChart.pLt05Pct}%.`,
    '',
    `Known birth time: windows ${s.knownTime.windowsMean} (${s.knownTime.charts} charts); unknown: ${s.unknownTime.windowsMean} (${s.unknownTime.charts} charts).`,
    `Self-check (0-day rotation equals real): ${s.identityMismatch} mismatching charts.`,
    'A pass cut by the window edge can come back as two passes after a rotation, so the chance side can have a few more sky events.',
    '',
  ].join('\n')
  writeFileSync(join(OUT, 'chance.md'), md)
  say(md)
}

main().then(
  () => process.exit(0),
  (e) => {
    process.stderr.write(`${e instanceof Error ? (e.stack ?? e.message) : String(e)}\n`)
    process.exit(1)
  }
)
