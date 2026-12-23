/**
 * 커플 시기표 — 두 사람의 세운·월운 판정을 코드가 맞대어 '둘 다 좋음 / 한 사람 눌림 / 둘 다 눌림'을
 * 정한다. 상담 LLM 이 험한 달·해를 스스로 고르지 않게(데모 점검에서 가장 예민한 두 달을 놓쳤다).
 *
 *   - COUPLE YEARS(stable): 10년 전 ~ 30년 뒤, 해마다 각자 판정(평생 지도 buildLifeMap 그대로) +
 *     커플 태그 + 그해 지지가 각자 배우자 자리(일지)에 하는 일(합·충·형·해) + 두 일지 사이 관계에
 *     생기는 일(삼합 완성·묶인 두 자리가 흔들림) + 연애 신호가 맞물리는 해(함께 자리 잡기 좋은 해).
 *   - COUPLE MONTHS(timing): 지금 달 + 다음 12개월, 같은 칸·같은 태그(lifeVerdictJudge = 평생 지도의
 *     판정).
 *   - COUPLE YEAR DETAIL(턴마다): 질문이 짚은 해의 달 12줄, 같은 칸.
 *
 * 요약 줄(가장 예민·둘 다 눌림·자리 흔들림·한 사람 눌림·아무도 안 눌림·자리 잡기 좋음)도 코드가 낸다.
 *
 * 새 판정 규칙은 없다 — 사람별 판정은 monthJudgment(대운·세운·월운 줄과 같은 무게), 커플 태그는 그
 * 두 판정의 조합, 배우자 자리 관계는 정본 지지 표(육합·충·형·해). 순수(시계 없음 — now 주입).
 */
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import {
  AREA_SHORT,
  LOVE_WORD,
  MARK_SIGN,
  buildLifeMap,
  lifeVerdictJudge,
  type LifeMapPerson,
  type LifeVerdict,
} from '@/lib/destiny/lifeMap'
import { TONE_WORD } from '@/lib/destiny/monthJudgment'
import { monthTimelineWindows } from '@/lib/destiny/monthTimeline'
import { monthWindows } from '@/lib/calendar-engine/periodPillars'
import { BRANCH_CHUNG, BRANCH_HAE, BRANCH_HAP, TRI_HAP } from './sajuSynastryData'
import { isHyeong } from '@/lib/saju/hyeong'

type Lang = 'ko' | 'en'

/**
 * 커플 태그 — good 둘 다 좋음(누구도 눌리지 않고 한쪽 이상 순함, 다른 쪽도 순함·잔잔함) · clear 아무도
 * 눌리지 않음 · pressedA/pressedB 그 사람만 눌림 · pressedBoth 둘 다 눌림. '눌림' = 그 사람의 판정이
 * 버거움(pressing).
 */
export type CoupleTag = 'good' | 'clear' | 'pressedA' | 'pressedB' | 'pressedBoth'
export type SeatKind = 'union' | 'clash' | 'punishment' | 'harm'
export interface SeatHit {
  who: 'A' | 'B'
  kind: SeatKind
}
/** trine = 그 지지가 두 일지와 삼합을 완성 · tieShaken = 육합으로 묶인 두 일지 중 하나를 충. */
export type PairHit = 'trine' | 'tieShaken'

export interface CoupleCell {
  stem: string
  branch: string
  a: LifeVerdict
  b: LifeVerdict
  tag: CoupleTag
  seats: SeatHit[]
  pair: PairHit[]
  /**
   * 함께 자리 잡기 좋은 표시 — 두 사람 다 배우자 별·일지 합(또는 두 일지와 삼합 완성)이 들고, 배우자
   * 자리를 흔드는 것(일지 충·형, 묶인 두 자리 흔들림)이 없고, 둘 다 눌린 칸이 아니다.
   */
  commit: boolean
}

export interface CoupleYear extends CoupleCell {
  year: number
  ageA: number
  ageB: number
}

export interface CoupleMonth extends CoupleCell {
  /** 절입 시작일(보는 사람 tz 민용 날짜). */
  from: string
  through: string
}

/** 두 사람 일지 — 배우자 자리. */
export interface CoupleSeats {
  dayA: string
  dayB: string
}

export function coupleTag(a: LifeVerdict, b: LifeVerdict): CoupleTag {
  const pa = a.tone === 'pressing'
  const pb = b.tone === 'pressing'
  if (pa && pb) return 'pressedBoth'
  if (pa) return 'pressedA'
  if (pb) return 'pressedB'
  const ok = (t: LifeVerdict['tone']) => t === 'supportive' || t === 'steady'
  if ((a.tone === 'supportive' && ok(b.tone)) || (b.tone === 'supportive' && ok(a.tone)))
    return 'good'
  return 'clear'
}

function seatKinds(luck: string, seat: string): SeatKind[] {
  const out: SeatKind[] = []
  if (BRANCH_HAP[luck]?.other === seat) out.push('union')
  if (BRANCH_CHUNG[luck] === seat) out.push('clash')
  if (isHyeong(luck, seat)) out.push('punishment')
  if (BRANCH_HAE[luck] === seat) out.push('harm')
  return out
}

export function coupleCell(
  stem: string,
  branch: string,
  a: LifeVerdict,
  b: LifeVerdict,
  seats: CoupleSeats
): CoupleCell {
  const hits: SeatHit[] = [
    ...seatKinds(branch, seats.dayA).map((kind) => ({ who: 'A' as const, kind })),
    ...seatKinds(branch, seats.dayB).map((kind) => ({ who: 'B' as const, kind })),
  ]
  const pair: PairHit[] = []
  const trio = new Set([branch, seats.dayA, seats.dayB])
  if (trio.size === 3 && TRI_HAP.some((t) => t.branches.every((x) => trio.has(x))))
    pair.push('trine')
  const pairTied = BRANCH_HAP[seats.dayA]?.other === seats.dayB
  if (pairTied && (BRANCH_CHUNG[branch] === seats.dayA || BRANCH_CHUNG[branch] === seats.dayB))
    pair.push('tieShaken')
  const bound = (v: LifeVerdict) =>
    v.love.includes('partner') || v.love.includes('tie') || pair.includes('trine')
  const tag = coupleTag(a, b)
  const shaken =
    hits.some((h) => h.kind === 'clash' || h.kind === 'punishment') || pair.includes('tieShaken')
  const commit =
    tag !== 'pressedBoth' &&
    bound(a) &&
    bound(b) &&
    !a.love.includes('shake') &&
    !b.love.includes('shake') &&
    !shaken
  return { stem, branch, a, b, tag, seats: hits, pair, commit }
}

// ─── 만들기 ────────────────────────────────────────────────────────────────────────────

export interface CoupleYearsInput {
  a: LifeMapPerson
  b: LifeMapPerson
  /** 두 사람 일지(배우자 자리) — 호출자가 이미 모은 사주 facts 의 일지. */
  seats: CoupleSeats
  now: Date
  yearsBack?: number
  yearsAhead?: number
}

/** 해마다 — 평생 지도(사주만)를 사람마다 만들어 같은 사주 해끼리 맞댄다. */
export async function buildCoupleYears(input: CoupleYearsInput): Promise<CoupleYear[]> {
  const opts = {
    now: input.now,
    sources: { saju: true, astro: false },
    yearsBack: input.yearsBack ?? 10,
    yearsAhead: input.yearsAhead ?? 30,
  }
  const [ma, mb] = await Promise.all([buildLifeMap(input.a, opts), buildLifeMap(input.b, opts)])
  if (!input.seats.dayA || !input.seats.dayB) return []
  const byYear = new Map(mb.years.map((y) => [y.year, y]))
  const out: CoupleYear[] = []
  for (const ya of ma.years) {
    const yb = byYear.get(ya.year)
    if (!yb || !ya.verdict || !yb.verdict || !ya.stem || !ya.branch) continue
    out.push({
      year: ya.year,
      ageA: ya.age,
      ageB: yb.age,
      ...coupleCell(ya.stem, ya.branch, ya.verdict, yb.verdict, input.seats),
    })
  }
  return out
}

export interface CoupleSajuSide {
  facts: SajuFacts
  gender: 'male' | 'female'
}

type Window = { startDate: string; endDate: string; stem: string; branch: string }

function monthsOf(windows: readonly Window[], a: CoupleSajuSide, b: CoupleSajuSide): CoupleMonth[] {
  const ja = lifeVerdictJudge(a.facts, a.gender)
  const jb = lifeVerdictJudge(b.facts, b.gender)
  const seats = { dayA: ja.dayBranch, dayB: jb.dayBranch }
  return windows.map((w) => ({
    from: w.startDate,
    through: w.endDate,
    ...coupleCell(w.stem, w.branch, ja.judge(w.stem, w.branch), jb.judge(w.stem, w.branch), seats),
  }))
}

/**
 * 지금 달 + 다음 12개월 — 늘 13줄(오늘이 절입 날이어도 12번째 다음 달까지 싣는다; 그래서 창을
 * 넉넉히 400일로 잡고 앞 13개만).
 */
const coupleMonthWindows = (today: string, timeZone: string) =>
  monthTimelineWindows(today, timeZone, 400).slice(0, 13)

export function buildCoupleMonths(
  a: CoupleSajuSide,
  b: CoupleSajuSide,
  today: string,
  timeZone: string
): CoupleMonth[] {
  return monthsOf(coupleMonthWindows(today, timeZone), a, b)
}

/** 그해에 시작하는 달이 모두 커플 달마다(지금 달 + 12개월)에 이미 있나 — 있으면 그해 달마다를 또 싣지 않는다. */
export function coupleMonthsCover(year: number, today: string, timeZone: string): boolean {
  const shown = new Set(coupleMonthWindows(today, timeZone).map((w) => w.startDate))
  const months = yearMonthWindows(year, timeZone)
  return months.length > 0 && months.every((w) => shown.has(w.startDate))
}

const yearMonthWindows = (year: number, timeZone: string) =>
  monthWindows({ start: `${year}-01-01`, end: `${year}-12-31` }, timeZone)
    .filter((w) => w.startDate.slice(0, 4) === String(year))
    .sort((x, y) => x.startDate.localeCompare(y.startDate))

/** 그해(달력 해)에 시작하는 달 12줄 — 질문이 짚은 해. */
export function buildCoupleYearMonths(
  a: CoupleSajuSide,
  b: CoupleSajuSide,
  year: number,
  timeZone: string
): CoupleMonth[] {
  return monthsOf(yearMonthWindows(year, timeZone), a, b)
}

// ─── 포맷 ──────────────────────────────────────────────────────────────────────────────

const TAG_WORD: Record<CoupleTag, { en: string; ko: string }> = {
  good: { en: 'both+', ko: '둘다+' },
  clear: { en: 'clear', ko: '무난' },
  pressedA: { en: 'A-', ko: 'A-' },
  pressedB: { en: 'B-', ko: 'B-' },
  pressedBoth: { en: 'both-', ko: '둘다-' },
}
const SEAT_WORD: Record<SeatKind, { en: string; ko: string }> = {
  union: { en: 'union', ko: '합' },
  clash: { en: 'clash', ko: '충' },
  punishment: { en: 'punishment', ko: '형' },
  harm: { en: 'harm', ko: '해' },
}
const PAIR_WORD: Record<PairHit, { en: string; ko: string }> = {
  trine: { en: 'pair trine', ko: '두 자리 삼합' },
  tieShaken: { en: 'tie shaken', ko: '묶인 자리 흔들림' },
}
const COMMIT_WORD = { en: 'commit', ko: '자리 잡기 좋음' } as const

/**
 * 사람 하나 — 'mixed love- home+ partner'. 커플 표라 연애·집 표시와 배우자 별·도화만 싣는다. 버거움은
 * 태그(A-/B-/둘다-)가 이미 말하므로 판정어를 다시 적지 않고, 남는 것이 없으면 그 사람 칸을 뺀다.
 */
function sideText(who: 'A' | 'B', v: LifeVerdict, lang: Lang): string {
  const marks = (['people', 'home'] as const)
    .filter((k) => v.areas[k])
    .map((k) => `${AREA_SHORT[k][lang]}${MARK_SIGN[v.areas[k]!.mark]}`)
  const love = v.love.filter((s) => s === 'partner' || s === 'charm').map((s) => LOVE_WORD[s][lang])
  const tone = v.tone === 'pressing' ? [] : [TONE_WORD[v.tone][lang]]
  const bits = [...tone, ...marks, ...love]
  return bits.length ? `${who} ${bits.join(' ')}` : ''
}

/** 배우자 자리를 흔드는 것 — 일지 충·형, 묶인 두 자리 흔들림. */
const isShaken = (c: CoupleCell) =>
  c.seats.some((s) => s.kind === 'clash' || s.kind === 'punishment') || c.pair.includes('tieShaken')

function shakeWhy(c: CoupleCell, lang: Lang): string[] {
  const ko = lang === 'ko'
  const out = c.seats
    .filter((s) => s.kind === 'clash' || s.kind === 'punishment')
    .map((s) => `${s.who} ${SEAT_WORD[s.kind][ko ? 'ko' : 'en']}`)
  if (c.pair.includes('tieShaken')) out.push(PAIR_WORD.tieShaken[lang])
  return out
}

function cellText(c: CoupleCell, lang: Lang): string {
  const parts = [TAG_WORD[c.tag][lang], sideText('A', c.a, lang), sideText('B', c.b, lang)].filter(
    Boolean
  )
  if (c.seats.length) {
    const by = (w: 'A' | 'B') =>
      c.seats
        .filter((s) => s.who === w)
        .map((s) => SEAT_WORD[s.kind][lang])
        .join('+')
    const seat = (['A', 'B'] as const)
      .filter((w) => by(w))
      .map((w) => `${w} ${by(w)}`)
      .join(', ')
    parts.push(`${lang === 'ko' ? '자리' : 'seat'} ${seat}`)
  }
  for (const p of c.pair) parts.push(PAIR_WORD[p][lang])
  if (c.commit) parts.push(COMMIT_WORD[lang])
  return parts.join(' · ')
}

/** 이어진 칸 묶기 — 조건이 이어지면 한 구간. */
function runs<T>(rows: readonly T[], hit: (r: T) => boolean): T[][] {
  const out: T[][] = []
  let cur: T[] = []
  for (const r of rows) {
    if (hit(r)) cur.push(r)
    else if (cur.length) {
      out.push(cur)
      cur = []
    }
  }
  if (cur.length) out.push(cur)
  return out
}

/**
 * 요약 줄(코드) — LLM 이 험한·좋은 구간을 스스로 고르지 않게 한다.
 *   가장 예민 = 둘 다 눌림 + 배우자 자리 흔들림 · 둘 다 눌림 · 배우자 자리 흔들림(이유) ·
 *   한 사람만 눌림(A … · B …) · 아무도 안 눌림(둘다+ 는 +) · 자리 잡기 좋음(눌린 사람).
 */
function summaryLines<T extends CoupleCell>(
  rows: readonly T[],
  span: (g: readonly T[]) => string,
  lang: Lang
): string[] {
  const ko = lang === 'ko'
  const none = ko ? '없음' : 'none'
  const list = (gs: T[][], tail?: (g: T[]) => string) =>
    gs.length
      ? gs
          .map((g) => {
            const t = tail?.(g)
            return t ? `${span(g)} (${t})` : span(g)
          })
          .join(', ')
      : none
  const head = ko ? '요약(코드)' : 'summary (code)'
  const shakeTail = (g: T[]) => [...new Set(g.flatMap((c) => shakeWhy(c, lang)))].join(', ')
  const pressedTail = (g: T[]) => {
    const who = new Set(
      g.flatMap((c) =>
        c.tag === 'pressedBoth'
          ? ['A', 'B']
          : c.tag === 'pressedA'
            ? ['A']
            : c.tag === 'pressedB'
              ? ['B']
              : []
      )
    )
    if (!who.size) return ''
    const w = who.size === 2 ? (ko ? '둘 다' : 'both') : [...who][0]
    return ko ? `${w} 눌림` : `${w} pressed`
  }
  const goodTail = (g: T[]) => (g.some((c) => c.tag === 'good') ? '+' : '')
  const L = (en: string, k: string) => `${head} · ${ko ? k : en}`
  return [
    L(
      `hardest (both pressed + spouse seat shaken): ${list(
        runs(rows, (c) => c.tag === 'pressedBoth' && isShaken(c)),
        shakeTail
      )}`,
      `가장 예민(둘 다 눌림 + 배우자 자리 흔들림): ${list(
        runs(rows, (c) => c.tag === 'pressedBoth' && isShaken(c)),
        shakeTail
      )}`
    ),
    L(
      `both pressed: ${list(runs(rows, (c) => c.tag === 'pressedBoth'))}`,
      `둘 다 눌림: ${list(runs(rows, (c) => c.tag === 'pressedBoth'))}`
    ),
    L(
      `spouse seat shaken: ${list(runs(rows, isShaken))}`,
      `배우자 자리 흔들림: ${list(runs(rows, isShaken))}`
    ),
    L(
      `one pressed: A ${list(runs(rows, (c) => c.tag === 'pressedA'))} · B ${list(runs(rows, (c) => c.tag === 'pressedB'))}`,
      `한 사람만 눌림: A ${list(runs(rows, (c) => c.tag === 'pressedA'))} · B ${list(runs(rows, (c) => c.tag === 'pressedB'))}`
    ),
    L(
      `no one pressed (+ = good for both inside): ${list(
        runs(rows, (c) => c.tag === 'good' || c.tag === 'clear'),
        goodTail
      )}`,
      `아무도 안 눌림(+ = 안에 둘다+): ${list(
        runs(rows, (c) => c.tag === 'good' || c.tag === 'clear'),
        goodTail
      )}`
    ),
    L(
      `commit: ${list(
        runs(rows, (c) => c.commit),
        pressedTail
      )}`,
      `자리 잡기 좋음: ${list(
        runs(rows, (c) => c.commit),
        pressedTail
      )}`
    ),
  ]
}

/** '== COUPLE YEARS (decided in code) ==' — 머리·범례·해마다 줄·요약 줄. */
export function formatCoupleYears(rows: readonly CoupleYear[], lang: Lang): string {
  if (!rows.length) return ''
  const ko = lang === 'ko'
  const out = [
    ko ? '== 커플 해마다 (코드가 판정) ==' : '== COUPLE YEARS (decided in code) ==',
    ko
      ? '(사주 해는 입춘(2월 초)에 바뀜 · 나이 A/B · 태그: 둘다+ 둘 다 좋음, 무난 아무도 안 눌림, A-/B- 그 사람만 눌림, 둘다- 둘 다 눌림 · 이어서 사람마다 그해 판정(버거움은 태그에만)과 연애·집 표시(+ 온기 - 마찰 ± 섞임), 배우자 별·도화 · 자리: 그해 지지가 각자 배우자 자리(일지)에 하는 합·충·형·해 · 두 자리 삼합: 두 일지와 삼합을 이룸 · 묶인 자리 흔들림: 합으로 묶인 두 일지 중 하나를 충 · 자리 잡기 좋음: 두 사람 다 배우자 별이나 일지 합이 들고 흔드는 것이 없음)'
      : "(saju year turns at Ipchun, early Feb · ages A/B · tag: both+ good for both, clear no one pressed, A-/B- only that one pressed, both- both pressed · then each person's own verdict (pressing shows only in the tag) with love/home marks (+ warmth - friction ± mixed) and partner/charm signs · seat: the year's branch on each spouse seat (day branch) · pair trine: it completes a trine with both day branches · tie shaken: it clashes one of the two tied day branches · commit: both carry a partner sign or seat tie and nothing shakes it)",
  ]
  for (const r of rows)
    out.push(`${r.year} ${r.stem}${r.branch} ${r.ageA}/${r.ageB} ${cellText(r, lang)}`)
  const span = (g: readonly CoupleYear[]) =>
    g.length === 1 ? `${g[0].year}` : `${g[0].year}~${g[g.length - 1].year}`
  out.push(...summaryLines(rows, span, lang))
  return out.join('\n')
}

function formatMonthRows(
  head: string,
  legend: string,
  rows: readonly CoupleMonth[],
  lang: Lang,
  today?: string
): string {
  if (!rows.length) return ''
  const now = lang === 'ko' ? ' (지금)' : ' (now)'
  const out = [head, legend]
  for (const r of rows) {
    const isNow = !!today && r.from <= today && today <= r.through
    out.push(`${r.from} ${r.stem}${r.branch}${isNow ? now : ''} ${cellText(r, lang)}`)
  }
  const span = (g: readonly CoupleMonth[]) => `${g[0].from}~${g[g.length - 1].through}`
  out.push(...summaryLines(rows, span, lang))
  return out.join('\n')
}

/** '== COUPLE MONTHS (decided in code) ==' — 지금 달 + 다음 12개월. */
export function formatCoupleMonths(
  rows: readonly CoupleMonth[],
  lang: Lang,
  today?: string
): string {
  const ko = lang === 'ko'
  return formatMonthRows(
    ko ? '== 커플 달마다 (코드가 판정) ==' : '== COUPLE MONTHS (decided in code) ==',
    ko
      ? '(지금 달과 다음 12개월 · 절입 시작일 · 월주 · 칸은 커플 해마다와 같음)'
      : '(this month and the next 12 · start date · month pillar · columns as in COUPLE YEARS)',
    rows,
    lang,
    today
  )
}

/** '## COUPLE YEAR DETAIL 2023' — 질문이 짚은 해(턴마다, 캐시 밖). */
export function formatCoupleYearDetail(
  year: number,
  rows: readonly CoupleMonth[],
  lang: Lang
): string {
  const ko = lang === 'ko'
  return formatMonthRows(
    ko
      ? `## 커플 그해 달마다 ${year} (코드가 판정)`
      : `## COUPLE YEAR DETAIL ${year} (decided in code)`,
    ko
      ? `(${year}년에 시작하는 달; 칸은 커플 달마다와 같음)`
      : `(the months that start in ${year}; same columns as COUPLE MONTHS)`,
    rows,
    lang
  )
}
