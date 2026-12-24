/**
 * 연애·결혼의 해 순위(상담 데이터 ## LOVE YEARS) — 해마다 표에 이미 있는 신호로 코드가 고른다(순수·
 * 결정론, 시계 없음 — 오늘 날짜는 호출자가 넘긴다).
 *
 * 왜: 사실만 준 상담사에게 '언제 결혼하나요?'를 두 번 물으니 한 번은 2029년, 한 번은 2032·2034년을
 * 말했고 그 가운데 하나는 표에 연애 신호가 없는 해였다. 같은 사람은 질문이 달라도 같은 해를 들어야
 * 한다 — 해를 고르는 일만 코드가 하고, 그 해가 어떤 해인지는 상담사가 읽는다.
 *
 * 규칙
 *   1) 후보: 그해에 만 18세 이상이 되고, 오늘부터 90일 넘게 남은 해부터 12년. 12년이면 열두 지지와
 *      목성의 열두 하우스가 꼭 한 바퀴라, 더 길게 보면 같은 신호가 되풀이될 뿐이다. 90일은 '한눈에'가
 *      끝나 가는 해를 빼는 기준과 같다.
 *   2) 무게(더한다): 배우자 별 3 · 일지 합(배우자 자리의 육합·삼합) 3 · 목성 7하우스 2 · 토성 7하우스 2 ·
 *      도화 1 · 목성 5하우스 1. 짝과 바로 이어지는 신호가 크고, 끌림·만남의 신호는 보탬이다. 일지 충은
 *      0 — 자리가 흔들린다는 사실이라 적기만 하고 올리지도 내리지도 않는다.
 *   3) 무게 2 미만(도화나 5하우스뿐)인 해는 순위에 넣지 않는다.
 *   4) 무게가 같은 해는 같은 순위(가까운 해부터 적는다). 위에서부터 세 해가 찰 때까지 순위째로 넣고,
 *      동점은 자르지 않는다.
 *   5) 오늘 만 18세 미만인 사람에게는 이 절을 싣지 않는다 — 어른이 된 뒤의 해라도 결혼·만남의 해를 말하지 않는다.
 * 신호가 없는 소스는 저절로 빠진다: 사주만이면 하우스 신호가, 점성만이면 사주 신호가, 출생 시각 미상
 * 이면 하우스 신호가 없다(점성만 + 시각 미상이면 매길 해가 없다고 적는다).
 *
 * 후보 고르기·무게·순위 묶기(loveYearPool · LOVE_YEAR_WEIGHT · rankByScore)는 궁합의 커플 연애의 해
 * (coupleTimeline)도 같은 것을 쓴다 — 같은 사람이 두 상담사에게 다른 잣대로 읽히지 않게.
 */
import { isUnder18 } from '@/lib/compatibility/minors'
import type { LifeMap, LifeYear } from '@/lib/destiny/lifeMap'
import { LOVE_SIGN_FACT, type LoveSign } from '@/lib/destiny/periodFacts'

type Locale = 'ko' | 'en'

/** 순위가 읽는 신호 — 사주 연애 신호 넷 + 목성·토성이 지나는 본명 하우스. */
export type LoveYearSign = LoveSign | 'jupiter7' | 'saturn7' | 'jupiter5'

export const LOVE_YEAR_WEIGHT: Readonly<Record<LoveYearSign, number>> = {
  partner: 3,
  tie: 3,
  jupiter7: 2,
  saturn7: 2,
  charm: 1,
  jupiter5: 1,
  shake: 0,
}

export const LOVE_YEAR_MIN_AGE = 18
/** 열두 지지·목성의 열두 하우스가 한 바퀴 도는 길이. */
export const LOVE_YEAR_WINDOW = 12
/** 이만큼도 안 남은 해는 다음 해부터 센다('한눈에'의 지난 해 규칙과 같다). */
export const LOVE_YEAR_MIN_DAYS_LEFT = 90
/** 이만큼은 있어야 순위에 넣는다 — 도화나 5하우스 하나로는 모자란다(규칙 3). */
export const LOVE_YEAR_MIN_SCORE = 2
const TOP_YEARS = 3

export interface RankedLoveYear {
  year: LifeYear
  signs: LoveYearSign[]
  score: number
}

export interface LoveYearRanking {
  /** 살펴본 해 — 첫 해와 마지막 해(후보가 없으면 null). */
  window: { from: number; to: number } | null
  /** 순위마다 한 묶음(동점이면 여러 해, 가까운 해부터). */
  ranks: RankedLoveYear[][]
}

const SIGN_ORDER: readonly LoveYearSign[] = [
  'partner',
  'tie',
  'jupiter7',
  'saturn7',
  'charm',
  'jupiter5',
  'shake',
]

/** 해 한 줄의 신호 — 표에 적힌 것 그대로. */
export function loveYearSigns(y: LifeYear): LoveYearSign[] {
  const has = new Set<LoveYearSign>(y.love ?? [])
  if (y.jupiter?.includes(7)) has.add('jupiter7')
  if (y.saturn?.includes(7)) has.add('saturn7')
  if (y.jupiter?.includes(5)) has.add('jupiter5')
  return SIGN_ORDER.filter((s) => has.has(s))
}

const daysBetween = (from: string, to: string) =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000

/** 신호 무게의 합. */
export const loveYearScore = (signs: readonly LoveYearSign[]): number =>
  signs.reduce((sum, s) => sum + LOVE_YEAR_WEIGHT[s], 0)

/** 후보 해(규칙 1) — 성인이 된 해, 오늘부터 90일 넘게 남은 해부터 span 년. 가까운 해부터. */
export function loveYearPool<T extends { year: number; age: number; through: string }>(
  years: readonly T[],
  today: string,
  span: number = LOVE_YEAR_WINDOW
): T[] {
  const eligible = years
    .filter(
      (y) => y.age >= LOVE_YEAR_MIN_AGE && daysBetween(today, y.through) > LOVE_YEAR_MIN_DAYS_LEFT
    )
    .sort((a, b) => a.year - b.year)
  return eligible.filter((y) => y.year < eligible[0].year + span)
}

/** 점수 순 묶음(규칙 4) — 동점은 한 묶음(들어온 순서대로), 세 해가 찰 때까지. */
export function rankByScore<T extends { score: number }>(scored: readonly T[]): T[][] {
  const byScore = new Map<number, T[]>()
  for (const it of scored) byScore.set(it.score, [...(byScore.get(it.score) ?? []), it])
  const ranks: T[][] = []
  let listed = 0
  for (const score of [...byScore.keys()].sort((a, b) => b - a)) {
    if (listed >= TOP_YEARS) break
    const group = byScore.get(score)!
    ranks.push(group)
    listed += group.length
  }
  return ranks
}

/** 해마다 표 → 순위(위 규칙). today 는 'YYYY-MM-DD'(출생 tz). */
export function rankLoveYears(years: readonly LifeYear[], today: string): LoveYearRanking {
  const pool = loveYearPool(years, today)
  if (!pool.length) return { window: null, ranks: [] }
  const scored = pool
    .map((year): RankedLoveYear => {
      const signs = loveYearSigns(year)
      return { year, signs, score: loveYearScore(signs) }
    })
    .filter((r) => r.score >= LOVE_YEAR_MIN_SCORE)
  return {
    window: { from: pool[0].year, to: pool[pool.length - 1].year },
    ranks: rankByScore(scored),
  }
}

export const LOVE_YEAR_SIGN_WORD: Readonly<Record<LoveYearSign, { en: string; ko: string }>> = {
  ...LOVE_SIGN_FACT,
  jupiter7: { en: 'Jupiter in the 7th house', ko: '목성 7하우스' },
  saturn7: { en: 'Saturn in the 7th house', ko: '토성 7하우스' },
  jupiter5: { en: 'Jupiter in the 5th house', ko: '목성 5하우스' },
}

/**
 * 순위 → 상담 데이터 텍스트. 신호를 그대로 적고 점수는 적지 않는다. 매길 재료가 아예 없으면(점성만 +
 * 하우스 없음) 그 까닭 한 줄, 신호가 있는 해가 없으면 없다고 적는다. 오늘 만 18세 미만이면 ''(규칙 5).
 */
export function formatLoveYears(
  map: Pick<LifeMap, 'sources' | 'years' | 'houses' | 'birthDate'>,
  today: string,
  locale: Locale
): string {
  if (isUnder18(map.birthDate, { now: new Date(`${today}T12:00:00Z`) })) return ''
  const ko = locale === 'ko'
  const name = ko ? '## 연애의 해' : '## LOVE YEARS'
  const houses = map.sources.astro && map.houses === 'ok'
  if (!map.sources.saju && !houses) {
    const why =
      map.houses === 'time-unknown'
        ? ko
          ? '출생 시각을 몰라 하우스가 없음'
          : 'the birth time is unknown, so there are no houses'
        : map.houses === 'place-unknown'
          ? ko
            ? '출생지를 몰라 하우스가 없음'
            : 'the birth place is unknown, so there are no houses'
          : ko
            ? '하우스가 없음'
            : 'there are no houses'
    return `${name}\n${ko ? `매길 수 있는 해가 없음: ${why}` : `no year can be ranked: ${why}`}`
  }
  const { window: w, ranks } = rankLoveYears(map.years, today)
  if (!w) return ''
  // 무게가 큰 신호부터 — 그 모드에 있는 신호만 적는다.
  const { saju } = map.sources
  const rule = [
    ...(saju ? [ko ? '배우자 십성·일지 합' : 'partner star and seat union'] : []),
    ...(houses ? [ko ? '목성·토성 7하우스' : 'Jupiter or Saturn in the 7th house'] : []),
    [
      ...(saju ? [ko ? '도화' : 'peach blossom'] : []),
      ...(houses ? [ko ? '목성 5하우스' : 'Jupiter in the 5th'] : []),
    ].join(ko ? '·' : ' and '),
  ].join(ko ? ', 다음 ' : ', then ')
  const clash = saju ? (ko ? '; 일지 충은 적기만 함' : '; a seat clash is shown, not counted') : ''
  const head = ko
    ? `${name} (결혼·만남 시기용: ${w.from}~${w.to}년을 연애 신호로 코드가 매긴 순위. ${rule} 순으로 무겁게 봄${clash}; 한 줄의 해들은 동점)`
    : `${name} (for when to marry or meet someone: ${w.from}~${w.to} ranked by code on love signs, ${rule}${clash}; years on one line tie)`
  if (!ranks.length)
    return `${head}\n${ko ? '순위에 넣을 만한 연애 신호가 든 해가 없음' : 'no year in that span carries enough love signs to rank'}`
  const lines = ranks.map((group, i) => {
    const items = group.map(({ year: y, signs }) => {
      const gz = y.stem && y.branch ? ` ${y.stem}${y.branch}` : ''
      const age = ko ? `만 ${y.age}세가 되는 해` : `turns ${y.age}`
      return `${y.year}${gz} ${age}, ${signs.map((s) => LOVE_YEAR_SIGN_WORD[s][locale]).join(', ')}`
    })
    const tie = group.length > 1
    return ko
      ? `${i + 1}위${tie ? ' (동점)' : ''}: ${items.join(' · ')}`
      : `rank ${i + 1}${tie ? ' (tie)' : ''}: ${items.join(' · ')}`
  })
  return [head, ...lines].join('\n')
}
