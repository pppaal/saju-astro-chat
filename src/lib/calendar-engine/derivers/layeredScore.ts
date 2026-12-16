/**
 * 층별 점수 — "각 시간대를 자기 층 신호로만" 판단한다.
 *
 * 월은 월운(monthly), 일/시는 일진(daily)+시진(hourly) 신호로. 전층을 섞어
 * 평균내면(옛 derivedScore) 일 신호가 수적으로 지배해 월 점수가 사실상 일
 * 평균이 됐다 — 시간대 고유 에너지가 묻힘.
 *
 * 점수 함수는 하나: signed-surprise = 지배 top-k 신호의 (희소도×중요도)에 *부호*를
 * 실어 합산. 큰(드문·강한) 길신호는 +로, 흉신호는 −로 크게 기여하고, 늘 켜진 배경은
 * 희소도 0 으로 자동 제외. 이 한 함수를 층 슬라이스마다 적용.
 *
 * 표시:
 *  - 다(多)기간 층(일 365·월 12): 그 층 분포로 0~100 정규화 + grade (분포를 *맞추지*
 *    않음 — 평균/표준편차 선형 매핑이라 모양은 신호가 정함).
 */
import type { CalendarCell, ActiveSignal, SignalLayer } from '../types'
import { computeBaseRates, signalImportance, type BaseRateTable } from './surprise'
import { scoreToGrade, type CalendarGrade } from './grade'

interface LayerCellScore {
  score: number // 0~100
  grade: CalendarGrade
  signed: number // 원 signed-surprise (디버그)
}

export interface LayeredScores {
  /** 일진+시진 신호 → 날짜별. key: YYYY-MM-DD */
  daily: Map<string, LayerCellScore>
  /** 월운 신호 → 월별. key: 1~12 */
  monthly: Map<number, LayerCellScore>
  /** 점수에 쓴 희소도 표(같은 cells) — topDayContributors 가 같은 모집단으로 상위 기여를 고르게. */
  rates: BaseRateTable
}

const DAY_LAYERS: ReadonlySet<SignalLayer> = new Set(['daily', 'hourly', 'instant'])

/**
 * 일 점수 top-k 안의 신살 상한(v21). 신살은 고정 부호의 상징이라, 하루에 넷이 겹치면
 * 그것만으로 '최고의 날'이 됐다(cal3 correctness §5.7). 가장 센 하나만 세고 나머지 자리는
 * 다음 신호에 준다.
 */
const DAY_SHINSAL_CAP = 1

/** 지배 top-k 신호 — 희소×중요 내림차순(동점은 셀 안 순서). 점수와 '상위 기여' 노출이 같은 목록을 본다. */
function rankTopK(
  signals: ActiveSignal[],
  rates: BaseRateTable,
  topK: number,
  shinsalCap = Infinity
): Array<{ s: ActiveSignal; imp: number }> {
  const ranked = signals
    .map((s) => ({ s, imp: signalImportance(s, rates) }))
    .filter((x) => x.imp > 0)
    .sort((a, b) => b.imp - a.imp)
  if (!Number.isFinite(shinsalCap)) return ranked.slice(0, topK)
  const out: Array<{ s: ActiveSignal; imp: number }> = []
  let stars = 0
  for (const x of ranked) {
    if (x.s.kind === 'shinsal') {
      if (stars >= shinsalCap) continue
      stars++
    }
    out.push(x)
    if (out.length === topK) break
  }
  return out
}

/** 지배 top-k 신호의 부호 실은 희소×중요 합. (도메인 deriver 등 재사용) */
function signedSurprise(
  signals: ActiveSignal[],
  rates: BaseRateTable,
  topK = 8,
  shinsalCap = Infinity
): number {
  return rankTopK(signals, rates, topK, shinsalCap).reduce(
    (acc, x) => acc + Math.sign(x.s.polarity) * x.imp,
    0
  )
}

export interface DayContributor {
  id: string
  name: string
  kind: ActiveSignal['kind']
  source: ActiveSignal['source']
  polarity: number
  /** 희소×중요(−logP × |polarity| × weight) — 점수에 들어간 크기. */
  importance: number
}

/**
 * 그날 일 점수를 만든 상위 k 신호(점수 순서 그대로) — 순수 추가 노출, 점수는 바꾸지 않는다.
 * deriveLayeredScores 의 일 점수와 같은 규칙: 일진·시진·정점 층 신호만, 같은 정렬·같은 상한
 * (신살은 하나까지).
 * rates 는 그 점수와 같은 모집단(보통 그 달 셀)의 computeBaseRates.
 */
export function topDayContributors(
  signals: ActiveSignal[],
  rates: BaseRateTable,
  k = 8
): DayContributor[] {
  return rankTopK(
    signals.filter((s) => DAY_LAYERS.has(s.layer)),
    rates,
    k,
    DAY_SHINSAL_CAP
  ).map(({ s, imp }) => ({
    id: s.id,
    name: s.name,
    kind: s.kind,
    source: s.source,
    polarity: s.polarity,
    importance: imp,
  }))
}

/** signed 배열 → (v) => 0~100 점수. 평균 중심 + 표준편차 스케일(분포 강제 아님). */
function linearMapper(values: number[]): (v: number) => number {
  const n = values.length
  if (n === 0) return () => 50
  const mean = values.reduce((a, b) => a + b, 0) / n
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / n) || 1
  // 기본 scale 16 (표준편차 ~1.5 가 점수 74=grade0 에 닿음 — 자연 분포에서 등급이
  // 골고루 발화). 분포를 *맞추는* 게 아니라 선형. 단 폭이 좁은 구간이라도 그 안의
  // 최고/최저 날은 최고/지킴 으로 또렷이 — 양 극단 z 가 등급 경계(±24점)에 닿도록
  // scale 을 하한 보정(중간은 그대로 z-형, 극단만 앵커).
  const zs = values.map((v) => (v - mean) / sd)
  const zMax = Math.max(0.5, ...zs)
  const zMin = Math.min(-0.5, ...zs)
  const K = Math.min(40, Math.max(16, 24 / zMax, 24 / -zMin))
  return (v) => Math.max(0, Math.min(100, Math.round(50 + ((v - mean) / sd) * K)))
}

/** 같은 id 신호 dedup (연중 같은 배경이 매일 반복 등장하므로).
 *
 * cross-activation 만 예외 — id 가 `cross.<십신>-x-<행성>.<layer>:<창 시작일>~<끝일>`
 * 이라 같은 *페어* 가 한 달 안에서도 창마다 다른 id 로 살아남아 월 signedSurprise 에
 * 중복 합산됐다 (topK=8 로 상한은 있으나 실재 중복). 그래서 cross 는 마지막 '.' 뒤
 * (layer·창) 접미사를 뗀 페어 키로 묶고, 충돌 시 더 강한(|polarity|×weight) 인스턴스를
 * 남긴다(동률은 id 사전순 — 결정성 유지). 그 외 신호는 기존대로 id 우선(first-wins). */
function crossPairKey(id: string): string {
  const i = id.lastIndexOf('.')
  return i > 0 ? id.slice(0, i) : id
}
function dedupById(signals: ActiveSignal[]): ActiveSignal[] {
  const seen = new Map<string, ActiveSignal>()
  for (const s of signals) {
    if (s.kind === 'cross-activation') {
      const k = crossPairKey(s.id)
      const prev = seen.get(k)
      if (!prev) {
        seen.set(k, s)
      } else {
        const impS = Math.abs(s.polarity) * s.weight
        const impP = Math.abs(prev.polarity) * prev.weight
        if (impS > impP || (impS === impP && s.id < prev.id)) seen.set(k, s)
      }
    } else if (!seen.has(s.id)) {
      seen.set(s.id, s)
    }
  }
  return [...seen.values()]
}

export function deriveLayeredScores(cells: CalendarCell[]): LayeredScores {
  const rates = computeBaseRates(cells)

  // ── 일진+시진: 날짜별 signed → 분포 정규화 ──
  const dailySigned: Array<{ date: string; signed: number }> = []
  for (const c of cells) {
    const date = c.datetime.slice(0, 10)
    // 일 점수는 일진·시진(+정점) 층 — 시진 부모의 교차('hourly', 좁은 부모 층)도 시진처럼
    // 점수에 든다. 톤(TONE_LAYERS)과 달리 점수는 그날 12시진 합을 원래 포함한다.
    const sigs = c.signals.filter((s) => DAY_LAYERS.has(s.layer))
    dailySigned.push({ date, signed: signedSurprise(sigs, rates, 8, DAY_SHINSAL_CAP) })
  }
  const dayMap = linearMapper(dailySigned.map((d) => d.signed))
  const daily = new Map<string, LayerCellScore>()
  for (const d of dailySigned) {
    const score = dayMap(d.signed)
    daily.set(d.date, { score, grade: scoreToGrade(score), signed: d.signed })
  }

  // ── 월운: 월별 dedup 신호 signed → 12개 분포 정규화 ──
  const monthSigned: Array<{ month: number; signed: number }> = []
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0')
    const sigs = dedupById(
      cells
        .filter((c) => c.datetime.slice(5, 7) === mm)
        .flatMap((c) => c.signals.filter((s) => s.layer === 'monthly'))
    )
    monthSigned.push({ month: m, signed: signedSurprise(sigs, rates) })
  }
  const monMap = linearMapper(monthSigned.map((m) => m.signed))
  const monthly = new Map<number, LayerCellScore>()
  for (const m of monthSigned) {
    const score = monMap(m.signed)
    monthly.set(m.month, { score, grade: scoreToGrade(score), signed: m.signed })
  }

  return {
    daily,
    monthly,
    rates,
  }
}
