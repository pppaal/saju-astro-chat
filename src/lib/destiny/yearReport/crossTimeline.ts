/**
 * 신년 리포트 v2 — 두 시계 한 줄(cross-timeline). 사주와 점성을 같은 날짜 축 · 같은 다섯 영역
 * (areas.ts)에 올려, 두 체계가 같은 영역을 같은 주에 가리키는 창(수렴)과 갈라지는 달(분기)을
 * 결정론으로 고른다. 판정(좋다/나쁘다) 없음 — 결(texture)만 적는다.
 *
 * 입력은 buildYearReportFacts 의 결과 하나뿐이다(순수 함수 · 시계 없음 · '지금'은 facts.asOf).
 * 출생시각·출생지 마스크는 facts 가 이미 했다(시주·ASC·MC·하우스·솔라 리턴 없음) — 여기서는 없는
 * 것을 만들지 않고 lost[] 로 적는다.
 *
 * 규칙(concept v2 §2.3–2.8, §3):
 *  - 사주 사건 = 각 월주(와 세운)가 본명에 닿는 세는 관계(협력·마찰). 영역 = 닿는 자리(areas).
 *    공망은 '가벼움' 표지로만 싣고 세지 않는다. 십성은 결을 칠할 뿐 수렴을 정하지 않는다.
 *  - 하늘 사건 = 느린 행성 × 본명 점의 오브 통과(진입~이탈, 정확이 하나 이상), 본명 점에 닿는
 *    일·월식(날짜 하루). 정확 날짜가 전부 asOf 전인 통과는 버린다. 영역 = 닿는 본명 점.
 *  - 수렴 = 하늘 사건의 정확(또는 식) 날짜가 사주 달 m 안에 있고, 그 달 m 에 같은 영역으로 닿는
 *    세는 관계가 하나 이상. 창 = 통과 ∩ 달. 하늘 사건마다 점수가 가장 높은 달 하나, 같은 달·같은
 *    영역에는 창 하나(점수 높은 사건). 점수 = 하늘 가중치 × 그 영역 관계 수. 상위 N(기본 5)을
 *    날짜 순으로.
 *  - 분기(선택의 틀) = split(두 체계의 가장 강한 영역이 다르고 서로의 영역을 건드리지 않음) ·
 *    sajuCalm(사주 마찰 0 · 협력 ≤1, 하늘은 주요 접촉/식) · skyQuiet(사주 관계 ≥4 · 마찰 ≥2, 하늘
 *    개인 사건 없음). 이미 지난 달은 보지 않는다.
 *  - 물결(waves)은 '얼마나 많이 건드리나'(활동량)일 뿐 좋고 나쁨이 아니다.
 */
import { addDaysYmd } from '@/lib/destiny/fullDate'
import { BRANCHES, ELEMENT_KO_TO_KEY, STEMS } from '@/lib/saju/constants'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import { SIGN_TO_ASTRO_ELEMENT } from '@/lib/saju/elementBridge'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import type { LuckRelation, LuckRelationKind } from '@/lib/saju/currentUnse'
import type { YearInstant, YearReportFacts, YearTransit } from './facts'
import { OUTER_BODIES, targetWeight, topTransits, transitKey, transitWeight } from './signals'
import {
  AREAS,
  AREA_TABLE,
  COOPERATIVE_KINDS,
  FRICTION_KINDS,
  TEN_GOD_KEY,
  areaOfHouse,
  areaOfPoint,
  areaOfRelation,
  areaOfTenGod,
  palaceOf,
  type Area,
  type Palace,
  type TenGodKey,
} from './areas'

export type { Area, TenGodKey } from './areas'

/** 'YYYY-MM-DD' — facts.datesTz 의 민용 날짜. */
export type Ymd = string

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export type SeasonKey = 'threshold' | Season

export type Lost =
  | 'hourPillar'
  | 'ascendant'
  | 'mc'
  | 'houses'
  | 'profection'
  | 'solarReturnMoment'
  | 'moonExact'
  | 'dayPillarCertain'
  | 'luckCycle'
  | 'sky'

export type ElementRole = 'helpful' | 'favorable' | 'demanding' | 'rival' | 'none'
export type SajuElementKey = 'wood' | 'fire' | 'earth' | 'metal' | 'water'
export type SkyElementKey = 'fire' | 'earth' | 'air' | 'water'
export type SajuTexture = 'pullsTogether' | 'rubs' | 'mixed'
export type SkyTexture = 'flowing' | 'tense' | 'fusion' | 'eclipse'

export interface Touch {
  area: Area
  pillar: Palace
  kind: LuckRelationKind
  texture: 'pullsTogether' | 'rubs' | 'lighter'
  /** 운 쪽 글자 · 본명 쪽 글자(공망이면 공망 두 지지). */
  luckChar: string
  natalChar: string
  /** 반합의 빠진 세 번째 등(relationTokens 가 읽는 그대로). */
  extra?: LuckRelation['extra']
}

export interface SkyEvent {
  /** 'tr:Jupiter|trine|MC' (두 번째 통과부터 '#2') · 'ecl:2027-08-02:Ascendant'. */
  id: string
  kind: 'transit' | 'eclipse'
  /** 트랜짓 천체 · 식이면 'total solar eclipse' 같은 이름. */
  body: string
  aspect: string
  /** 본명 점 엔진 이름(Ascendant · MC · Moon …). */
  target: string
  area: Area
  texture: SkyTexture
  /** 오브 진입 ~ 이탈(포함). 식은 하루. */
  from: Ymd
  to: Ymd
  exacts: Array<{ date: Ymd; around: boolean; retro: boolean; past: boolean }>
  /** 엔진이 고른 주요 접촉(topTransits 상위 6). */
  top: boolean
  /** 정확 날짜가 그 날의 프로펙션 주인(lord of the year)에 닿음. */
  lordOfYear: boolean
  /** 출생시각 미상의 달 범위 · 날짜가 번지는 점 — "무렵"으로만. */
  approx: boolean
  weight: number
}

export interface Convergence {
  id: string
  area: Area
  from: Ymd
  to: Ymd
  /** 창 안의 정확(또는 식) 날짜. */
  anchorDate: Ymd
  season: Season
  saju: { month: number; touches: Touch[]; texture: SajuTexture }
  sky: { eventId: string; texture: SkyTexture }
  /** true = 협력×부드러운 각 · 마찰×딱딱한 각, false = 정반대 결, null = 비교 안 됨(섞임·합·식). */
  sameTexture: boolean | null
  score: number
}

export interface Divergence {
  id: string
  kind: 'split' | 'sajuCalm' | 'skyQuiet'
  month: number
  from: Ymd
  to: Ymd
  season: Season
  sajuArea: Area | null
  skyArea: Area | null
  skyEventId: string | null
  /** 1 = 글에서 가장 먼저 쓸 분기(글에는 상위 2개). */
  rank: number
  strength: number
}

export type KeyDateWhat =
  | 'ipchun'
  | 'lunarNewYear'
  | 'exact'
  | 'eclipse'
  | 'mercuryRx'
  | 'solarReturn'
  | 'profection'
  | 'convergence'

export interface KeyDateReason {
  system: 'saju' | 'sky' | 'calendar'
  what: KeyDateWhat
  /** 하늘 사건 id · 배경 식 id · 'mercuryRx:<날짜>' · 'profection:<나이>'. */
  ref?: string
  month?: number
  areas?: Area[]
}

export interface KeyDateCandidate {
  /** 'kd01' … 날짜 순. 모델은 이 id 로 6–9개를 고른다. */
  id: string
  date: Ymd
  /** 입춘 · 솔라 리턴만. */
  time?: string
  /** 같은 카드의 둘째 날짜(음력설 = 미국 달력 날짜 + 한국 설날). */
  alsoDate?: Ymd
  /** 그 날이 든 사주 달(1–12). 입춘 전 · 다음 입춘 날이면 null. */
  sajuMonth: number | null
  reasons: KeyDateReason[]
  convergenceId?: string
}

export interface CrossTimeline {
  version: 1
  datesTz: string
  targetYear: number
  window: { from: Ymd; toExclusive: Ymd }
  asOf: Ymd
  clocks: {
    /** 태양 315° = 물병자리 15°. */
    ipchun: YearInstant
    nextIpchun: YearInstant
    lunarNewYearUs: Ymd | null
    seollal: Ymd | null
    birthday: Ymd
    solarReturn: YearInstant | null
    flags: {
      /** 음력설(미국 달력 또는 한국 설날)의 삭이 일식이다. */
      lnyNewMoonIsEclipse: boolean
      /** 세운과 같은 간지의 달(2027 = M6 丁未) 안에 든 식 날짜. */
      eclipseInYearPillarMonth: Ymd[]
    }
  }
  seasons: Array<{
    key: SeasonKey
    from: Ymd
    to: Ymd
    months: number[]
    /** 계절이 열리는 태양 위치(문턱은 null — 앞 사주년의 끝자락). */
    sunFrom: string | null
    sunTo: string
    /** 이 계절의 개인 하늘 사건(최대 3, 이 계절 수렴의 사건 먼저, 그다음 가중치). */
    skyIds: string[]
    /** 배경 한 줄 — 수성 역행 구간 또는 사인 진입. */
    background: { kind: 'mercuryRx' | 'ingress'; ref: string } | null
    /** 이 계절의 수렴·분기 id(수렴 먼저, 날짜 순). */
    meetingIds: string[]
  }>
  saju: {
    year: {
      stem: string
      branch: string
      previous: { stem: string; branch: string }
      tenGods: { outer: TenGodKey | null; inner: TenGodKey | null }
      flavorAreas: { outer: Area | null; inner: Area | null }
      touches: Touch[]
      elementRoles: { stem: ElementRole; branch: ElementRole }
    }
    months: Array<{
      n: number
      stem: string
      branch: string
      from: Ymd
      to: Ymd
      sunFrom: string
      sunTo: string
      tenGods: { outer: TenGodKey | null; inner: TenGodKey | null }
      touches: Touch[]
      friction: number
      cooperative: number
    }>
    /** 그 해의 대운(성별을 알 때). 장(章)·수렴·주요 날짜에는 쓰지 않는다. */
    decade: null | {
      ageFrom: number
      ageTo: number
      stem: string
      branch: string
      touches: Touch[]
    }
    /** 성별 기타/미입력 — 두 규약의 대운(A = 앱 기본 남성 규약, B = 여성 규약). */
    decadeAlt: null | Array<{
      convention: 'A' | 'B'
      ageFrom: number
      ageTo: number
      stem: string
      branch: string
    }>
  }
  sky: {
    profection: null | Array<{
      from: Ymd
      to: Ymd
      age: number
      house: number
      sign: string
      lord: string
      area: Area
    }>
    slowHouses: null | Array<{
      body: 'Jupiter' | 'Saturn'
      from: Ymd
      to: Ymd
      sign: string
      house: number
      area: Area
    }>
    events: SkyEvent[]
    background: {
      /** 수성 역행 구간. openEnd = 창 끝까지 역행(순행 날짜가 창 밖). */
      mercuryRx: Array<{ from: Ymd; to: Ymd; openEnd: boolean }>
      ingresses: Array<{ body: string; sign: string; date: Ymd; retro: boolean }>
      eclipses: Array<{
        id: string
        date: Ymd
        kind: string
        type: 'solar' | 'lunar'
        sign: string
        degree: number
        wsHouse: number | null
        touchesNatal: boolean
      }>
    }
  }
  meetings: { convergences: Convergence[]; divergences: Divergence[] }
  yearMeet: {
    shared: Area[]
    sajuOnly: Area[]
    skyOnly: Area[]
    scores: Record<Area, { saju: number; sky: number }>
  }
  areas: Record<
    Area,
    {
      coverage: 'both' | 'sajuOnly' | 'skyOnly' | 'none'
      sajuAnchors: string[]
      skyAnchors: string[]
      yearScore: { saju: number; sky: number }
    }
  >
  signature: {
    saju: {
      counts: Record<SajuElementKey, number>
      total: number
      dayMaster: {
        stem: string
        element: SajuElementKey | null
        yinYang: 'yin' | 'yang' | null
        strength5: 'veryStrong' | 'strong' | 'balanced' | 'weak' | 'veryWeak' | null
      }
      roles: {
        helpful: SajuElementKey | null
        favorable: SajuElementKey | null
        demanding: SajuElementKey | null
        rival: SajuElementKey | null
      }
    }
    sky: { counts: Record<SkyElementKey, number>; counted: string[] } | null
    /** 두 쪽에서 모두 가장 강한 원소(정확한 다리 fire·earth·water 만 — wood/metal↔air 는 아님). */
    shared: 'fire' | 'earth' | 'water' | null
    dominant: { saju: SajuElementKey | null; sky: SkyElementKey | null }
    yearAdds: Array<{ char: string; element: SajuElementKey | null; role: ElementRole }>
  }
  waves: {
    step: 'week'
    /** 0..1, 사주 달마다 계단(그 달 관계 수 / 해 최대). 사주 달 밖(문턱)은 점이 없다. */
    saju: Array<{ date: Ymd; value: number }>
    /** 0..1, 개인 트랜짓 가중치 × 가까움(정확 = 1)의 합 / 해 최대. 식은 물결에 넣지 않는다. */
    sky: Array<{ date: Ymd; value: number }>
  }
  keyDates: KeyDateCandidate[]
  lost: Lost[]
}

export interface CrossTimelineOptions {
  /** 수렴 상한(기본 5). */
  maxConvergences?: number
}

const DAY_MS = 86_400_000
const dayNum = (d: Ymd) =>
  Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / DAY_MS
const daysIncl = (from: Ymd, to: Ymd) => dayNum(to) - dayNum(from) + 1
const round3 = (n: number) => Math.round(n * 1000) / 1000
const maxOf = (xs: number[]) => xs.reduce((a, b) => (b > a ? b : a), 0)

/** 사인 이름(0 = Aries) — 태양 위치 라벨용. */
const SIGNS_EN = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const

/**
 * 사주 달 n(1 = 寅월)이 열리는 태양 위치 — 節 = 태양 315°+30°(n−1) = 각 사인의 15°.
 * M1 = 물병자리 15°(입춘), M2 = 물고기자리 15°, … M12 = 염소자리 15°.
 */
export function sunAtMonthStart(n: number): string {
  const lon = (315 + 30 * (n - 1)) % 360
  return `15° ${SIGNS_EN[Math.floor(lon / 30)]}`
}

export function seasonOfMonth(n: number): Season {
  return n <= 3 ? 'spring' : n <= 6 ? 'summer' : n <= 9 ? 'autumn' : 'winter'
}

const STRENGTH5_KEY: Record<string, CrossTimeline['signature']['saju']['dayMaster']['strength5']> =
  {
    극신강: 'veryStrong',
    신강: 'strong',
    중화: 'balanced',
    신약: 'weak',
    극신약: 'veryWeak',
  }

const elKey = (ko: string | null | undefined): SajuElementKey | null =>
  ko ? ((ELEMENT_KO_TO_KEY as Record<string, SajuElementKey>)[ko] ?? null) : null

function tenGodKeyOf(day: string, stem: string): TenGodKey | null {
  const k = sibsinOf(day, stem)
  return k ? (TEN_GOD_KEY[k] ?? null) : null
}

function tenGodsOf(day: string, stem: string, branch: string) {
  return {
    outer: tenGodKeyOf(day, stem),
    inner: tenGodKeyOf(day, BRANCH_MAIN_QI[branch] ?? ''),
  }
}

/** 운 × 본명 관계 → Touch. 세지 않는 반복(동일천간 등)은 뺀다. */
function touchesOf(rels: LuckRelation[]): Touch[] {
  const out: Touch[] = []
  for (const r of rels) {
    const texture = COOPERATIVE_KINDS.has(r.kind)
      ? 'pullsTogether'
      : FRICTION_KINDS.has(r.kind)
        ? 'rubs'
        : r.kind === '공망'
          ? 'lighter'
          : null
    if (!texture) continue
    out.push({
      area: areaOfRelation(r),
      pillar: palaceOf(r),
      kind: r.kind,
      texture,
      luckChar: r.luckChar,
      natalChar: r.natalChar,
      ...(r.extra ? { extra: r.extra } : {}),
    })
  }
  return out
}

const counted = (t: Touch) => t.texture !== 'lighter'

function skyTextureOf(aspect: string): SkyTexture {
  if (aspect === 'trine' || aspect === 'sextile') return 'flowing'
  if (aspect === 'square' || aspect === 'opposition') return 'tense'
  return 'fusion'
}

function sajuTextureOf(ts: Touch[]): SajuTexture {
  if (ts.every((t) => t.texture === 'pullsTogether')) return 'pullsTogether'
  if (ts.every((t) => t.texture === 'rubs')) return 'rubs'
  return 'mixed'
}

function sameTextureOf(saju: SajuTexture, sky: SkyTexture): boolean | null {
  if ((saju === 'pullsTogether' && sky === 'flowing') || (saju === 'rubs' && sky === 'tense'))
    return true
  if ((saju === 'pullsTogether' && sky === 'tense') || (saju === 'rubs' && sky === 'flowing'))
    return false
  return null
}

/** 트랜짓 한 줄 → 오브 통과(진입~이탈)마다 정확 날짜 묶음. 이탈이 없으면 창 끝까지. */
function passesOf(t: YearTransit, from: Ymd, last: Ymd) {
  const out: Array<{ from: Ymd; to: Ymd; exacts: Array<{ date: Ymd; retro: boolean }> }> = []
  let cur: Ymd | null = t.inOrbAtStart ? from : null
  let ex: Array<{ date: Ymd; retro: boolean }> = []
  for (const e of t.events) {
    if (e.kind === 'enter') {
      cur = e.date
      ex = []
    } else if (e.kind === 'exact') ex.push({ date: e.date, retro: !!e.retro })
    else {
      out.push({ from: cur ?? from, to: e.date, exacts: ex })
      cur = null
      ex = []
    }
  }
  if (cur !== null || ex.length) out.push({ from: cur ?? from, to: last, exacts: ex })
  return out
}

/** 가까움(0..1) — 진입·이탈에서 0, 정확에서 1, 두 정확 사이는 0.5 아래로 내려가지 않는다. */
function closeness(d: number, ev: SkyEvent): number {
  const a = dayNum(ev.from)
  const z = dayNum(ev.to)
  if (d < a || d > z) return 0
  const ex = ev.exacts.map((x) => dayNum(x.date)).sort((x, y) => x - y)
  if (!ex.length) return 0
  const first = ex[0]
  const lastEx = ex[ex.length - 1]
  if (d <= first) return first === a ? 1 : (d - a) / (first - a)
  if (d >= lastEx) return lastEx === z ? 1 : (z - d) / (z - lastEx)
  for (let i = 0; i + 1 < ex.length; i++) {
    const p = ex[i]
    const q = ex[i + 1]
    if (d >= p && d <= q) {
      const half = (q - p) / 2
      return half <= 0 ? 1 : 1 - (0.5 * Math.min(d - p, q - d)) / half
    }
  }
  return 0
}

function elementRoleOf(f: YearReportFacts, elementKo: string | undefined): ElementRole {
  const y = f.saju.yongsin
  if (!y || !elementKo) return 'none'
  if (elementKo === y.primary) return 'helpful'
  if (elementKo === y.secondary) return 'favorable'
  if (elementKo === y.foe) return 'demanding'
  if (elementKo === y.rival) return 'rival'
  return 'none'
}

const firstMax = <K extends string>(keys: readonly K[], get: (k: K) => number): K | null => {
  let best: K | null = null
  let bv = 0
  for (const k of keys) {
    const v = get(k)
    if (v > bv) {
      best = k
      bv = v
    }
  }
  return best
}

const SAJU_ELEMENTS: readonly SajuElementKey[] = ['wood', 'fire', 'earth', 'metal', 'water']
const SKY_ELEMENTS: readonly SkyElementKey[] = ['fire', 'earth', 'air', 'water']
/** 서명 하늘 원소에 세는 점 — 태양~토성 + ASC(달은 시간 미상이면 하루 범위가 한 사인일 때만). */
const SIGNATURE_POINTS = [
  'Sun',
  'Moon',
  'Mercury',
  'Venus',
  'Mars',
  'Jupiter',
  'Saturn',
  'Ascendant',
] as const

export function buildCrossTimeline(
  f: YearReportFacts,
  opts: CrossTimelineOptions = {}
): CrossTimeline {
  const maxConv = opts.maxConvergences ?? 5
  const asOf = f.asOf
  const a = f.astro
  const day = f.saju.dayMaster.stem
  const includeHour = f.saju.pillars.some((p) => p.key === 'time')
  const window = a?.window ?? {
    from: `${f.targetYear}-01-01`,
    toExclusive: addDaysYmd(f.year.end.date, 1),
  }
  const lastDay = addDaysYmd(window.toExclusive, -1)

  // ── 사주: 세운 · 12달 ──
  const yearTouches = touchesOf(f.year.relations)
  const yearTg = tenGodsOf(day, f.year.stem, f.year.branch)
  const months = f.months.map((m) => {
    const touches = touchesOf(m.relations)
    return {
      n: m.n,
      stem: m.stem,
      branch: m.branch,
      from: m.startDate,
      to: m.lastDay,
      sunFrom: sunAtMonthStart(m.n),
      sunTo: sunAtMonthStart((m.n % 12) + 1),
      tenGods: tenGodsOf(day, m.stem, m.branch),
      touches,
      friction: touches.filter((t) => t.texture === 'rubs').length,
      cooperative: touches.filter((t) => t.texture === 'pullsTogether').length,
    }
  })
  const monthOf = (d: Ymd) => months.find((m) => d >= m.from && d <= m.to) ?? null
  const stemEl = STEMS.find((s) => s.name === f.year.stem)?.element
  const branchEl = BRANCHES.find((b) => b.name === f.year.branch)?.element

  // ── 대운(성별을 알 때만 장 밖의 짧은 메모) ──
  const ipchunDate = f.year.start.date
  const inForceAt = (lk: YearReportFacts['luck']) =>
    lk.inForce.find((w) => w.startDate <= ipchunDate && ipchunDate <= w.endDate) ??
    lk.inForce[0] ??
    null
  const decadeW = f.luckAlt ? null : inForceAt(f.luck)
  const decade = decadeW
    ? {
        ageFrom: decadeW.startAge,
        ageTo: decadeW.startAge + 9,
        stem: decadeW.stem,
        branch: decadeW.branch,
        touches: touchesOf(decadeW.relations),
      }
    : null
  let decadeAlt: CrossTimeline['saju']['decadeAlt'] = null
  if (f.luckAlt) {
    decadeAlt = []
    for (const [convention, lk] of [
      ['A', f.luck],
      ['B', f.luckAlt],
    ] as const) {
      const w = inForceAt(lk)
      if (w)
        decadeAlt.push({
          convention,
          ageFrom: w.startAge,
          ageTo: w.startAge + 9,
          stem: w.stem,
          branch: w.branch,
        })
    }
  }

  // ── 하늘: 프로펙션 · 목성/토성 하우스 · 개인 사건 ──
  const profection = a?.profection
    ? a.profection.map((p) => ({ ...p, area: areaOfHouse(p.house) }))
    : null
  const slowHouses = a?.slowHouses
    ? a.slowHouses.map((s) => ({ ...s, area: areaOfHouse(s.house) }))
    : null
  const lordOn = (d: Ymd) => profection?.find((p) => d >= p.from && d <= p.to)?.lord ?? null
  const top = topTransits(f)

  const events: SkyEvent[] = []
  if (a) {
    const rows = [
      ...a.transits.map((t) => ({ t, approx: false })),
      ...a.moonArc.map((t) => ({ t, approx: true })),
    ]
    for (const { t, approx } of rows) {
      const area = areaOfPoint(t.target, t.aspect)
      if (!area) continue
      const key = transitKey(t)
      const around = approx || t.varies || OUTER_BODIES.has(t.body)
      let pass = 0
      for (const p of passesOf(t, window.from, lastDay)) {
        if (!p.exacts.length) continue
        pass += 1
        if (p.exacts.every((x) => x.date < asOf)) continue
        const exacts = p.exacts.map((x) => ({
          date: x.date,
          around,
          retro: x.retro,
          past: x.date < asOf,
        }))
        events.push({
          id: `tr:${key}${pass > 1 ? `#${pass}` : ''}`,
          kind: 'transit',
          body: t.body,
          aspect: t.aspect,
          target: t.target,
          area,
          texture: skyTextureOf(t.aspect),
          from: p.from,
          to: p.to,
          exacts,
          top: top.has(key),
          lordOfYear: exacts.some((x) => !x.past && lordOn(x.date) === t.target),
          approx: approx || t.varies,
          weight: round3(transitWeight(t.body, t.target, t.aspect) * (approx ? 0.8 : 1)),
        })
      }
    }
    for (const e of a.eclipses) {
      if (e.date < asOf) continue
      for (const c of e.contacts) {
        const area = areaOfPoint(c.point, c.aspect)
        if (!area) continue
        events.push({
          id: `ecl:${e.date}:${c.point}`,
          kind: 'eclipse',
          body: `${e.kind} ${e.type} eclipse`,
          aspect: c.aspect,
          target: c.point,
          area,
          texture: 'eclipse',
          from: e.date,
          to: e.date,
          exacts: [{ date: e.date, around: c.varies, retro: false, past: false }],
          top: false,
          lordOfYear: lordOn(e.date) === c.point,
          approx: c.varies,
          weight: round3(2.5 * targetWeight(c.point)),
        })
      }
    }
  }
  events.sort(
    (x, y) =>
      x.exacts[0].date.localeCompare(y.exacts[0].date) ||
      y.weight - x.weight ||
      x.id.localeCompare(y.id)
  )
  const eventById = new Map(events.map((e) => [e.id, e]))
  const futureExacts = (e: SkyEvent) => e.exacts.filter((x) => !x.past)
  const exactIn = (e: SkyEvent, from: Ymd, to: Ymd) =>
    futureExacts(e).filter((x) => x.date >= from && x.date <= to)

  // ── 배경 ──
  const mercuryRx: Array<{ from: Ymd; to: Ymd; openEnd: boolean }> = []
  if (a) {
    let open: Ymd | null = null
    for (const s of a.stations) {
      if (s.body !== 'Mercury') continue
      if (s.kind === 'R') open = s.date
      else {
        mercuryRx.push({ from: open ?? window.from, to: s.date, openEnd: false })
        open = null
      }
    }
    if (open) mercuryRx.push({ from: open, to: lastDay, openEnd: true })
  }
  const bgEclipses = (a?.eclipses ?? []).map((e) => ({
    id: `ecl:${e.date}`,
    date: e.date,
    kind: e.kind,
    type: e.type,
    sign: e.sign,
    degree: e.degree,
    wsHouse: e.wsHouse,
    touchesNatal: e.contacts.length > 0,
  }))

  // ── 수렴 ──
  type Cand = Omit<Convergence, 'id'>
  const best = new Map<string, Cand>()
  for (const s of events) {
    for (const m of months) {
      const ex = exactIn(s, m.from, m.to)
      if (!ex.length) continue
      const touches = m.touches.filter((t) => counted(t) && t.area === s.area)
      if (!touches.length) continue
      const texture = sajuTextureOf(touches)
      const c: Cand = {
        area: s.area,
        from: s.from > m.from ? s.from : m.from,
        to: s.to < m.to ? s.to : m.to,
        anchorDate: ex[0].date,
        season: seasonOfMonth(m.n),
        saju: { month: m.n, touches, texture },
        sky: { eventId: s.id, texture: s.texture },
        sameTexture: sameTextureOf(texture, s.texture),
        score: round3(s.weight * touches.length),
      }
      const prev = best.get(s.id)
      if (!prev || c.score > prev.score) best.set(s.id, c)
    }
  }
  // 같은 달 · 같은 영역의 창은 하나 — 점수가 가장 높은 하늘 사건이 그 창을 맡는다(나머지는 계절의
  // 하늘 목록에 남는다).
  const perWindow = new Map<string, Cand>()
  for (const c of best.values()) {
    const k = `${c.saju.month}|${c.area}`
    const prev = perWindow.get(k)
    if (!prev || c.score > prev.score || (c.score === prev.score && c.anchorDate < prev.anchorDate))
      perWindow.set(k, c)
  }
  const convergences: Convergence[] = [...perWindow.values()]
    .sort(
      (x, y) =>
        y.score - x.score ||
        x.anchorDate.localeCompare(y.anchorDate) ||
        x.sky.eventId.localeCompare(y.sky.eventId)
    )
    .slice(0, maxConv)
    .sort(
      (x, y) =>
        x.from.localeCompare(y.from) ||
        x.anchorDate.localeCompare(y.anchorDate) ||
        x.sky.eventId.localeCompare(y.sky.eventId)
    )
    .map((c, i) => ({ id: `cv${i + 1}`, ...c }))

  // ── 분기 ──
  type DCand = Omit<Divergence, 'id' | 'rank'>
  const dcands: DCand[] = []
  // 하늘을 계산하지 못했으면 분기도 없다 — "하늘이 조용하다"는 모르는 것을 아는 척하는 말이다.
  for (const m of a ? months : []) {
    if (m.to < asOf) continue
    const byArea = new Map<Area, number>()
    for (const t of m.touches) if (counted(t)) byArea.set(t.area, (byArea.get(t.area) ?? 0) + 1)
    const sajuTop = firstMax(AREAS, (k) => byArea.get(k) ?? 0)
    const sajuTopN = sajuTop ? (byArea.get(sajuTop) ?? 0) : 0
    const monthSky = events.filter((e) => exactIn(e, m.from, m.to).length > 0)
    const strong = monthSky
      .filter((e) => e.top || e.kind === 'eclipse')
      .sort((x, y) => y.weight - x.weight || x.id.localeCompare(y.id))
    const skyTop = strong[0] ?? null
    const skyAreas = new Set(monthSky.map((e) => e.area))
    const base = { month: m.n, from: m.from, to: m.to, season: seasonOfMonth(m.n) }
    if (
      sajuTop &&
      sajuTopN >= 2 &&
      skyTop &&
      skyTop.area !== sajuTop &&
      !byArea.has(skyTop.area) &&
      !skyAreas.has(sajuTop)
    ) {
      dcands.push({
        ...base,
        kind: 'split',
        sajuArea: sajuTop,
        skyArea: skyTop.area,
        skyEventId: skyTop.id,
        strength: round3(sajuTopN * skyTop.weight),
      })
    } else if (m.friction === 0 && m.cooperative <= 1 && skyTop) {
      const coop = m.touches.find((t) => t.texture === 'pullsTogether')
      dcands.push({
        ...base,
        kind: 'sajuCalm',
        sajuArea: coop?.area ?? null,
        skyArea: skyTop.area,
        skyEventId: skyTop.id,
        strength: skyTop.weight,
      })
    } else if (
      m.friction + m.cooperative >= 4 &&
      m.friction >= 2 &&
      monthSky.length === 0 &&
      // 생일(태양 회귀·프로펙션 전환)이 든 달은 하늘이 조용하다 하지 않는다
      !(f.age.birthday >= m.from && f.age.birthday <= m.to)
    ) {
      dcands.push({
        ...base,
        kind: 'skyQuiet',
        sajuArea: sajuTop,
        skyArea: null,
        skyEventId: null,
        strength: m.friction + m.cooperative,
      })
    }
  }
  const KIND_ORDER = { split: 0, sajuCalm: 1, skyQuiet: 2 } as const
  const rankOf = new Map(
    [...dcands]
      .sort(
        (x, y) =>
          KIND_ORDER[x.kind] - KIND_ORDER[y.kind] || y.strength - x.strength || x.month - y.month
      )
      .map((d, i) => [d.month, i + 1])
  )
  const divergences: Divergence[] = dcands.map((d, i) => ({
    id: `dv${i + 1}`,
    ...d,
    rank: rankOf.get(d.month) ?? 0,
  }))

  // ── 해 전체: 영역 점수(각 체계 안에서 0..1) ──
  const windowDays = daysIncl(window.from, lastDay)
  const sajuRaw = Object.fromEntries(AREAS.map((k) => [k, 0])) as Record<Area, number>
  const skyRaw = Object.fromEntries(AREAS.map((k) => [k, 0])) as Record<Area, number>
  for (const t of yearTouches) if (counted(t)) sajuRaw[t.area] += 2
  for (const m of months) for (const t of m.touches) if (counted(t)) sajuRaw[t.area] += 1
  for (const k of [yearTg.outer, yearTg.inner]) if (k) sajuRaw[areaOfTenGod(k)] += 0.5
  for (const p of profection ?? []) skyRaw[p.area] += (2 * daysIncl(p.from, p.to)) / windowDays
  for (const s of slowHouses ?? []) skyRaw[s.area] += daysIncl(s.from, s.to) / windowDays
  for (const e of events) skyRaw[e.area] += (e.top ? 1 : 0.5) + (e.lordOfYear ? 1 : 0)
  const norm = (raw: Record<Area, number>) => {
    const mx = maxOf(Object.values(raw))
    return Object.fromEntries(AREAS.map((k) => [k, mx > 0 ? round3(raw[k] / mx) : 0])) as Record<
      Area,
      number
    >
  }
  const sajuScore = norm(sajuRaw)
  const skyScore = norm(skyRaw)
  const scores = Object.fromEntries(
    AREAS.map((k) => [k, { saju: sajuScore[k], sky: skyScore[k] }])
  ) as Record<Area, { saju: number; sky: number }>
  const yearMeet = {
    shared: AREAS.filter((k) => Math.min(sajuScore[k], skyScore[k]) >= 0.5).sort(
      (x, y) =>
        Math.min(sajuScore[y], skyScore[y]) - Math.min(sajuScore[x], skyScore[x]) ||
        AREAS.indexOf(x) - AREAS.indexOf(y)
    ),
    sajuOnly: a ? AREAS.filter((k) => sajuScore[k] >= 0.5 && skyScore[k] < 0.2) : [],
    skyOnly: AREAS.filter((k) => skyScore[k] >= 0.5 && sajuScore[k] < 0.2),
    scores,
  }

  // ── 영역별 닻 ──
  const pointNames = new Set((a?.natal.points ?? []).map((p) => p.name))
  const areas = Object.fromEntries(
    AREAS.map((k) => {
      const row = AREA_TABLE[k]
      const sajuAnchors =
        row.palace === 'hour' && !includeHour
          ? []
          : [
              {
                year: 'yearPillar',
                month: 'monthPillar',
                dayStem: 'dayStem',
                dayBranch: 'dayBranch',
                hour: 'hourPillar',
              }[row.palace],
            ]
      const skyAnchors: string[] = []
      if (a) {
        for (const p of row.skyPoints) {
          if (pointNames.has(p)) skyAnchors.push(p)
          else if (p === 'Moon' && a.natal.moonRange) skyAnchors.push('~Moon')
        }
        if (k === 'people' && pointNames.has('Ascendant')) skyAnchors.push('Descendant')
        if (k === 'home' && pointNames.has('MC')) skyAnchors.push('IC')
        if (profection) for (const h of row.houses) skyAnchors.push(`house:${h}`)
      }
      const coverage =
        sajuAnchors.length && skyAnchors.length
          ? 'both'
          : sajuAnchors.length
            ? 'sajuOnly'
            : skyAnchors.length
              ? 'skyOnly'
              : 'none'
      return [k, { coverage, sajuAnchors, skyAnchors, yearScore: scores[k] }]
    })
  ) as CrossTimeline['areas']

  // ── 서명: 오행 균형 × 차트 원소 ──
  const fe = f.saju.elements
  const sajuCounts: Record<SajuElementKey, number> = {
    wood: fe.wood,
    fire: fe.fire,
    earth: fe.earth,
    metal: fe.metal,
    water: fe.water,
  }
  let skySig: CrossTimeline['signature']['sky'] = null
  if (a) {
    const counts: Record<SkyElementKey, number> = { fire: 0, earth: 0, air: 0, water: 0 }
    const countedPts: string[] = []
    for (const name of SIGNATURE_POINTS) {
      const p = a.natal.points.find((x) => x.name === name)
      // 시간 미상 + 그날 사인을 넘은 행성은 달과 같은 규칙으로 원소 셈에서 뺀다.
      let sign = p?.signs ? undefined : p?.sign
      let label: string = name
      if (!p && name === 'Moon' && a.natal.moonRange) {
        const r = a.natal.moonRange
        if (r.start.sign === r.end.sign) {
          sign = r.start.sign
          label = '~Moon'
        }
      }
      const el = sign ? SIGN_TO_ASTRO_ELEMENT[sign] : undefined
      if (!el) continue
      counts[el] += 1
      countedPts.push(label)
    }
    skySig = { counts, counted: countedPts }
  }
  const sajuMax = maxOf(Object.values(sajuCounts))
  const skyMax = skySig ? maxOf(Object.values(skySig.counts)) : 0
  const shared =
    (['fire', 'earth', 'water'] as const).find(
      (e) =>
        !!skySig &&
        sajuCounts[e] >= 2 &&
        sajuCounts[e] === sajuMax &&
        skySig.counts[e] >= 2 &&
        skySig.counts[e] === skyMax
    ) ?? null
  const y = f.saju.yongsin
  const dm = f.saju.dayMaster
  const signature: CrossTimeline['signature'] = {
    saju: {
      counts: sajuCounts,
      total: includeHour ? 8 : 6,
      dayMaster: {
        stem: dm.stem,
        element: elKey(dm.element),
        yinYang: dm.yinYang === '음' ? 'yin' : dm.yinYang === '양' ? 'yang' : null,
        strength5: dm.strength5 ? (STRENGTH5_KEY[dm.strength5] ?? null) : null,
      },
      roles: {
        helpful: elKey(y?.primary),
        favorable: elKey(y?.secondary),
        demanding: elKey(y?.foe),
        rival: elKey(y?.rival),
      },
    },
    sky: skySig,
    shared,
    dominant: {
      saju: firstMax(SAJU_ELEMENTS, (k) => sajuCounts[k]),
      sky: skySig ? firstMax(SKY_ELEMENTS, (k) => skySig!.counts[k]) : null,
    },
    yearAdds: [
      { char: f.year.stem, element: elKey(stemEl), role: elementRoleOf(f, stemEl) },
      { char: f.year.branch, element: elKey(branchEl), role: elementRoleOf(f, branchEl) },
    ],
  }

  // ── 물결(주 단위) ──
  const wavesSaju: Array<{ date: Ymd; value: number }> = []
  const wavesSkyRaw: Array<{ date: Ymd; value: number }> = []
  const monthMax = maxOf(months.map((m) => m.friction + m.cooperative))
  const transitsOnly = events.filter((e) => e.kind === 'transit')
  for (let d = window.from; d <= lastDay; d = addDaysYmd(d, 7)) {
    const m = monthOf(d)
    if (m)
      wavesSaju.push({
        date: d,
        value: monthMax > 0 ? round3((m.friction + m.cooperative) / monthMax) : 0,
      })
    const n = dayNum(d)
    wavesSkyRaw.push({
      date: d,
      value: transitsOnly.reduce((sum, e) => sum + e.weight * closeness(n, e), 0),
    })
  }
  const skyWaveMax = maxOf(wavesSkyRaw.map((p) => p.value))
  const wavesSky = wavesSkyRaw.map((p) => ({
    date: p.date,
    value: skyWaveMax > 0 ? round3(p.value / skyWaveMax) : 0,
  }))

  // ── 계절 ──
  const firstMonth = months[0]
  const seasonDefs: Array<{ key: SeasonKey; ms: number[] }> = [
    { key: 'threshold', ms: [] },
    { key: 'spring', ms: [1, 2, 3] },
    { key: 'summer', ms: [4, 5, 6] },
    { key: 'autumn', ms: [7, 8, 9] },
    { key: 'winter', ms: [10, 11, 12] },
  ]
  const seasons: CrossTimeline['seasons'] = []
  for (const def of seasonDefs) {
    const ms = months.filter((m) => def.ms.includes(m.n))
    const from = def.key === 'threshold' ? window.from : ms[0]?.from
    const to =
      def.key === 'threshold'
        ? firstMonth
          ? addDaysYmd(firstMonth.from, -1)
          : lastDay
        : ms[ms.length - 1]?.to
    if (!from || !to || to < from) continue
    const convHere = convergences.filter((c) => c.season === def.key)
    const convEvents = new Set(convHere.map((c) => c.sky.eventId))
    const skyIds = events
      .filter((e) => exactIn(e, from, to).length > 0)
      .sort(
        (x, y) =>
          Number(convEvents.has(y.id)) - Number(convEvents.has(x.id)) ||
          y.weight - x.weight ||
          exactIn(x, from, to)[0].date.localeCompare(exactIn(y, from, to)[0].date) ||
          x.id.localeCompare(y.id)
      )
      .slice(0, 3)
      .map((e) => e.id)
    const rx = mercuryRx.find((r) => r.from >= from && r.from <= to)
    const ing = (a?.ingresses ?? []).find(
      (x) => x.date >= from && x.date <= to && (x.body === 'Jupiter' || x.body === 'Saturn')
    )
    const background = rx
      ? { kind: 'mercuryRx' as const, ref: `mercuryRx:${rx.from}` }
      : ing
        ? { kind: 'ingress' as const, ref: `ingress:${ing.body}:${ing.date}` }
        : null
    seasons.push({
      key: def.key,
      from,
      to,
      months: def.ms,
      sunFrom: def.key === 'threshold' ? null : sunAtMonthStart(def.ms[0]),
      sunTo: def.key === 'threshold' ? sunAtMonthStart(1) : sunAtMonthStart((def.ms[2] % 12) + 1),
      skyIds,
      background,
      meetingIds: [
        ...convHere.map((c) => c.id),
        ...divergences.filter((d) => d.season === def.key).map((d) => d.id),
      ],
    })
  }

  // ── 식 깃발 ──
  const solarDates = new Set(bgEclipses.filter((e) => e.type === 'solar').map((e) => e.date))
  const lnyNewMoonIsEclipse =
    (!!f.year.lunarNewYearUs && solarDates.has(f.year.lunarNewYearUs)) ||
    (!!f.year.lunarNewYear && solarDates.has(f.year.lunarNewYear))
  const eclipseInYearPillarMonth = bgEclipses
    .filter((e) => {
      const m = monthOf(e.date)
      return !!m && m.stem === f.year.stem && m.branch === f.year.branch
    })
    .map((e) => e.date)

  // ── 주요 날짜 후보 ──
  const cards = new Map<Ymd, Omit<KeyDateCandidate, 'id'>>()
  const add = (
    date: Ymd | null | undefined,
    reason: KeyDateReason,
    extra: Partial<KeyDateCandidate> = {}
  ) => {
    if (!date || date < asOf || date < window.from || date > lastDay) return
    const c = cards.get(date) ?? { date, sajuMonth: monthOf(date)?.n ?? null, reasons: [] }
    const same = (r: KeyDateReason) =>
      r.system === reason.system && r.what === reason.what && r.ref === reason.ref
    if (!c.reasons.some(same)) c.reasons.push(reason)
    if (extra.time && !c.time) c.time = extra.time
    if (extra.alsoDate) c.alsoDate = extra.alsoDate
    if (extra.convergenceId && !c.convergenceId) c.convergenceId = extra.convergenceId
    cards.set(date, c)
  }
  add(f.year.start.date, { system: 'saju', what: 'ipchun' }, { time: f.year.start.time })
  const lnyDate = f.year.lunarNewYearUs ?? f.year.lunarNewYear
  add(
    lnyDate,
    { system: 'calendar', what: 'lunarNewYear' },
    f.year.lunarNewYear && f.year.lunarNewYear !== lnyDate ? { alsoDate: f.year.lunarNewYear } : {}
  )
  for (const e of bgEclipses)
    if (e.touchesNatal) add(e.date, { system: 'sky', what: 'eclipse', ref: e.id })
  for (const e of events)
    if (e.top && e.kind === 'transit')
      for (const x of futureExacts(e)) add(x.date, { system: 'sky', what: 'exact', ref: e.id })
  for (const c of convergences) {
    const ev = eventById.get(c.sky.eventId)
    add(
      c.anchorDate,
      {
        system: 'sky',
        what: ev?.kind === 'eclipse' ? 'eclipse' : 'exact',
        ref: ev?.kind === 'eclipse' ? `ecl:${c.anchorDate}` : c.sky.eventId,
      },
      { convergenceId: c.id }
    )
    add(
      c.anchorDate,
      { system: 'saju', what: 'convergence', month: c.saju.month, areas: [c.area] },
      { convergenceId: c.id }
    )
  }
  for (const r of mercuryRx)
    if (r.from !== window.from)
      add(r.from, { system: 'sky', what: 'mercuryRx', ref: `mercuryRx:${r.from}` })
  if (a?.solarReturn)
    add(a.solarReturn.date, { system: 'sky', what: 'solarReturn' }, { time: a.solarReturn.time })
  for (const p of profection ?? [])
    if (p.from !== window.from)
      add(p.from, { system: 'sky', what: 'profection', ref: `profection:${p.age}` })
  const keyDates: KeyDateCandidate[] = [...cards.values()]
    .sort((x, y) => x.date.localeCompare(y.date))
    .map((c, i) => ({ id: `kd${String(i + 1).padStart(2, '0')}`, ...c }))

  // ── 보이지 않는 것 ──
  const lost = new Set<Lost>()
  if (!includeHour) lost.add('hourPillar')
  if (f.meta.timeUnknown) {
    lost.add('ascendant').add('mc').add('houses').add('profection')
    lost.add('solarReturnMoment').add('moonExact')
  }
  if (f.saju.pillars.some((p) => p.key === 'day' && p.alt)) lost.add('dayPillarCertain')
  if (f.meta.cityUnknown || a?.placeUnreliable)
    lost.add('ascendant').add('mc').add('houses').add('profection')
  if (f.meta.gender === 'other') lost.add('luckCycle')
  if (!a) lost.add('sky')
  const LOST_ORDER: Lost[] = [
    'hourPillar',
    'ascendant',
    'mc',
    'houses',
    'profection',
    'solarReturnMoment',
    'moonExact',
    'dayPillarCertain',
    'luckCycle',
    'sky',
  ]

  return {
    version: 1,
    datesTz: f.datesTz,
    targetYear: f.targetYear,
    window,
    asOf,
    clocks: {
      ipchun: f.year.start,
      nextIpchun: f.year.end,
      lunarNewYearUs: f.year.lunarNewYearUs,
      seollal: f.year.lunarNewYear,
      birthday: f.age.birthday,
      solarReturn: a?.solarReturn ?? null,
      flags: { lnyNewMoonIsEclipse, eclipseInYearPillarMonth },
    },
    seasons,
    saju: {
      year: {
        stem: f.year.stem,
        branch: f.year.branch,
        previous: { stem: f.year.previous.stem, branch: f.year.previous.branch },
        tenGods: yearTg,
        flavorAreas: {
          outer: yearTg.outer ? areaOfTenGod(yearTg.outer) : null,
          inner: yearTg.inner ? areaOfTenGod(yearTg.inner) : null,
        },
        touches: yearTouches,
        elementRoles: {
          stem: elementRoleOf(f, stemEl),
          branch: elementRoleOf(f, branchEl),
        },
      },
      months,
      decade,
      decadeAlt,
    },
    sky: {
      profection,
      slowHouses,
      events,
      background: {
        mercuryRx,
        ingresses: (a?.ingresses ?? []).map((x) => ({ ...x })),
        eclipses: bgEclipses,
      },
    },
    meetings: { convergences, divergences },
    yearMeet,
    areas,
    signature,
    waves: { step: 'week', saju: wavesSaju, sky: wavesSky },
    keyDates,
    lost: LOST_ORDER.filter((k) => lost.has(k)),
  }
}
