/**
 * 신년 리포트 v3 "Your 2027 Calendar" — 엔진 달력 모델. LLM 없음, 순수 함수.
 *
 * 두 시계 한 줄(CrossTimeline)을 화면 · /calendar · .ics 가 함께 읽는 달력 하나로 바꾼다. 날짜 ·
 * 결(clear / mixed / your call) · 영역 · 정점 · '무렵' 표시 · 동그라미 칠 날 셋 · 표시할 날 ·
 * 사주 달 이름 · Why 태그 · 입춘/다음 입춘(보는 사람 tz) · 시간 미상 목록 · 개수 · 공유 카드
 * 데이터가 전부 여기서 나온다. 글쓴이(모델)는 이 ref 들에 말만 붙인다(reportSchema v3).
 *
 * 규칙(설계 시안 tools/build.py 의 model() 을 옮김):
 *  - 구간(stretch) = 수렴 하나. sameTexture === true 일 때만 'clear', 나머지는 'mixed'.
 *    출생 시각 미상이라 달 자리를 대강만 아는 접촉(달 '~')은 sameTexture 와 상관없이 'mixed' —
 *    날짜가 몇 주~몇 달 움직이거나 해 안에 없을 수도 있어서 '같은 쪽'이라고 말하지 않는다.
 *  - your call = 분기(skyQuiet · sajuCalm · split). 쉬는 때라 부르지 않는다.
 *  - 동그라미 칠 날 셋 = sameTexture yes 먼저, 그다음 점수, 정점이 있는 구간 상위 3개, 날짜 순.
 *    달 '~' 접촉 구간은 동그라미 후보에서 뺀다(셋보다 적을 수 있다).
 *  - 표시할 날 = 두 체계가 겹치는 날(수렴 정점) · 입춘 · 음력설 · 생일(솔라 리턴) · 식 · 해 끝.
 *    많아야 14개(식은 일식 → 월식, 개기 → 부분 → 반영 순으로 채운다), 10개보다 적으면 개인
 *    접촉의 정확한 날로 빈 달부터 채운다. 수성 역행은 표시하지 않는다.
 *  - 14달(2027-01 ~ 2028-02) 날마다 결 · 표시(new/end/key) · ref · 사주 해 밖 여부.
 *  - 시간 미상 목록은 cross.lost 와 facts 의 기둥 대안(바뀌는 시각 · 다른 기둥)에서 — 하드코딩 없음.
 *
 * 글(Bi)은 ko/en 둘 다 담는다 — 저장본 하나로 어느 언어 화면이든 그린다(enabledLocale).
 * 시계: '지금'은 now 인자로만(nextUp · asOf). 화면은 findNextUp 으로 보는 사람의 지금을 다시 넣는다.
 */
import { addDaysYmd } from '@/lib/destiny/fullDate'
import { getDateComponentsInTimezone } from '@/lib/datetime/timezone'
import { STEMS } from '@/lib/saju/constants'
import { AREAS, AREA_TABLE, type Area, type Palace } from './areas'
import type {
  Convergence,
  CrossTimeline,
  Divergence,
  KeyDateCandidate,
  Lost,
  SajuElementKey,
  SkyElementKey,
  SkyEvent,
  Touch,
  Ymd,
} from './crossTimeline'

export type Bi = { ko: string; en: string }
const bi = (ko: string, en: string): Bi => ({ ko, en })
export type CalLang = 'ko' | 'en'

export type StretchTone = 'clear' | 'mixed'
export type CalTone = StretchTone | 'call'
export type DayMark = 'new' | 'end' | 'key'
export type DayKind = 'new' | 'lunarNewYear' | 'birthday' | 'peak' | 'eclipse' | 'exact' | 'end'

/** 사주 간지 한 쌍과 쉬운 이름('Water Tiger' / '물의 호랑이'). */
export interface CalPillar {
  hanja: string
  name: Bi
}

export interface CalClock {
  utc: string
  /** 보는 사람 tz 의 날짜·시각. */
  date: Ymd
  time: string
  /** 한국(Asia/Seoul) 날짜·시각 — "한국은 이미 2월 4일". */
  korea: { date: Ymd; time: string }
}

/** 하늘 쪽 한 접촉 — 글 템플릿(쉬운 말)이 읽는다. */
export interface CalSkyPoint {
  kind: SkyEvent['kind']
  /** 트랜짓 천체 · 식이면 'eclipse'. */
  body: string
  target: string
  aspect: string
  texture: SkyEvent['texture']
  approx: boolean
}

/** 사주 쪽 한 닿음 — 어느 자리(palace)에 어떤 결로. */
export interface CalSajuTouch {
  palace: Palace
  texture: Touch['texture']
}

export interface CalStretch {
  /** 'cv1' … 엔진 수렴 id(날짜 순). */
  ref: string
  tone: StretchTone
  sameTexture: boolean | null
  area: Area
  from: Ymd
  to: Ymd
  /** 창 안의 정확(또는 식) 날짜. */
  anchor: Ymd
  /** 정점 날의 표시 ref(kdNN) — 지난 날이라 후보가 없으면 null. */
  peakRef: string | null
  /** 정점이 '무렵'(출생 시각 미상 점 · 번지는 날짜). */
  around: boolean
  score: number
  days: number
  sajuMonth: CalPillar & { n: number; from: Ymd; to: Ymd }
  tags: { saju: Bi[]; sky: Bi[] }
  /** "Why clear / mixed" 한 줄. */
  whyTone: Bi
  sajuTouches: CalSajuTouch[]
  sky: CalSkyPoint | null
  /** 글이 이 구간에 대해 적어도 되는 날짜 — 시작 · 끝 · 정점 · 그 접촉의 정확한 날들 · 사주 달 경계. */
  dates: Ymd[]
}

export interface CalCall {
  /** 'dv1' … 엔진 분기 id. */
  ref: string
  kind: Divergence['kind']
  from: Ymd
  to: Ymd
  sajuMonth: CalPillar & { n: number; from: Ymd; to: Ymd }
  sajuArea: Area | null
  skyArea: Area | null
  /** 사주 쪽 관계 수. */
  strength: number
  sajuTouches: CalSajuTouch[]
  sky: CalSkyPoint | null
  tags: { saju: Bi[]; sky: Bi[] }
  dates: Ymd[]
}

export interface CalDay {
  /** 'kdNN'(엔진 주요 날짜 후보) 또는 'end'(다음 입춘). */
  ref: string
  date: Ymd
  kind: DayKind
  /** 입춘 · 해 끝만 — 보는 사람 tz 의 'HH:MM'. */
  time: string | null
  /** 음력설 카드의 둘째 날짜(한국 설날). */
  alsoDate: Ymd | null
  /** 입춘 · 해 끝의 한국 날짜(보는 사람 날짜와 다를 때만). */
  koreaDate: Ymd | null
  /** 그 날이 든 구간(cv) 또는 your call(dv). */
  stretchRef: string | null
  tone: CalTone | null
  around: boolean
  /** 동그라미 칠 날 셋 중 하나. */
  top3: boolean
  /** .ics 에 넣는가 — 생일은 빼서 파일에 출생 정보가 없다. */
  inFiles: boolean
  tags: { saju: Bi[]; sky: Bi[] }
  note: Bi | null
  /** 든 구간의 영역(구간 밖이면 null). */
  area: Area | null
  /** 그 날이 든 사주 달(입춘 날 · 해 끝은 null). */
  sajuMonth: CalPillar | null
  eclipse: { type: 'solar' | 'lunar'; kind: string; personal: boolean } | null
  /** 생일 카드 — 점성술 '올해의 주제' 하우스(시간 미상이면 null). */
  profection: { house: number; area: Area } | null
  sky: CalSkyPoint[]
  /** 글이 이 날에 대해 적어도 되는 날짜(그 날 · 둘째 날짜 · 한국 날짜 · 든 구간의 경계와 정점 …). */
  dates: Ymd[]
}

export interface CalMonthDay {
  date: Ymd
  tone: CalTone | null
  mark: DayMark | null
  ref: string | null
  /** 이 사주년(입춘 ~ 다음 입춘) 밖. */
  out: boolean
}

export interface CalMonth {
  /** 'YYYY-MM'. */
  key: string
  year: number
  month: number
  /** 그 달에 걸친 사주 달·해 — from/to 가 null 이면 달 밖에서 이어진다. */
  saju: Array<
    CalPillar & { kind: 'prevYear' | 'month' | 'nextYear'; from: Ymd | null; to: Ymd | null }
  >
  days: CalMonthDay[]
  /** 그 달에 걸친 구간 · your call ref. */
  stretchRefs: string[]
  /** 그 달의 표시한 날 ref. */
  dayRefs: string[]
}

export interface CalUnknown {
  title: Bi
  items: Array<{ key: Lost; text: Bi; tags: string[] }>
  tail: Bi
}

export interface CalNextUp {
  kind: 'stretch' | 'call'
  ref: string
  from: Ymd
  to: Ymd
  /** 지금 그 안에 있다(아니면 다음 것). */
  now: boolean
}

export type DayMasterImage =
  | 'tree'
  | 'vine'
  | 'sun'
  | 'candle'
  | 'mountain'
  | 'field'
  | 'blade'
  | 'gem'
  | 'river'
  | 'rain'

export interface YearCalendar {
  version: 1
  targetYear: number
  tz: string
  tzLabel: { name: Bi; abbr: string }
  /** now 의 tz 날짜. */
  asOf: Ymd
  /** 달력이 그리는 14달. */
  window: { from: Ymd; to: Ymd }
  year: { pillar: CalPillar; previous: CalPillar; next: CalPillar }
  clocks: {
    ipchun: CalClock
    nextIpchun: CalClock
    lunarNewYear: Ymd | null
    seollal: Ymd | null
    solarReturn: { date: Ymd; time: string } | null
  }
  /** "Feb 3, 2027 – Feb 3, 2028" — 다음 입춘이 이른 새벽이면 그 전날까지로 적는다. */
  yearRange: { from: Ymd; to: Ymd; label: Bi }
  stretches: CalStretch[]
  calls: CalCall[]
  /** 동그라미 칠 날 셋의 구간 ref(날짜 순). */
  top3: string[]
  /** 표시한 날(날짜 순, 10–14개가 보통). */
  days: CalDay[]
  months: CalMonth[]
  /** 영역별 구간 — 머리 한 줄의 *강조* 와 'agree' 규칙이 읽는다. 점수 합 순. */
  areas: Array<{ area: Area; refs: string[]; allClear: boolean; score: number }>
  signature: {
    saju: {
      dominant: SajuElementKey | null
      dayMaster: {
        stem: string
        element: SajuElementKey | null
        yinYang: 'yin' | 'yang' | null
        image: DayMasterImage | null
      }
      counts: Record<SajuElementKey, number>
      total: number
    }
    sky: {
      dominant: SkyElementKey | null
      counts: Record<SkyElementKey, number>
      total: number
    } | null
    shared: 'fire' | 'earth' | 'water' | null
    /** 세운 간지가 본명 기둥과 같은 자리(예: 丁未 = 시주). */
    yearEcho: 'year' | 'month' | 'day' | 'time' | null
    tags: Bi[]
  }
  unknown: CalUnknown | null
  counts: {
    stretches: number
    clear: number
    mixed: number
    calls: number
    days: number
    daysInFiles: number
    stretchesInFiles: number
  }
  share: {
    count: Bi
    sub: Bi
    bars: Array<{ a: number; b: number; tone: StretchTone }>
    ticks: Array<{ label: Bi; x: number }>
    icon: { saju: DayMasterImage | null; chart: SkyElementKey | null }
  }
  nextUp: CalNextUp | null
}

/** buildYearCalendar 가 facts 에서 읽는 것만 — 전체 YearReportFacts 도 그대로 맞는다. */
export interface YearCalendarFacts {
  saju: {
    pillars: Array<{
      key: 'year' | 'month' | 'day' | 'time'
      stem: string
      branch: string
      alt: null | {
        pillar: 'year' | 'month' | 'day'
        noon: string
        alt: string
        switchHm: string
        altBefore: boolean
      }
    }>
  }
  year: { next: { stem: string; branch: string } }
}

// ── 이름표 ──

const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DOW_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DOW_KO = ['일', '월', '화', '수', '목', '금', '토']

const ELEMENT_OF_STEM_KO: Record<string, SajuElementKey> = {
  목: 'wood',
  화: 'fire',
  토: 'earth',
  금: 'metal',
  수: 'water',
}
const ELEMENT_WORD: Record<SajuElementKey, Bi> = {
  wood: bi('나무', 'Wood'),
  fire: bi('불', 'Fire'),
  earth: bi('흙', 'Earth'),
  metal: bi('쇠', 'Metal'),
  water: bi('물', 'Water'),
}
const SKY_ELEMENT_WORD: Record<SkyElementKey, Bi> = {
  fire: bi('불', 'fire'),
  earth: bi('흙', 'earth'),
  air: bi('공기', 'air'),
  water: bi('물', 'water'),
}
const ANIMAL: Record<string, Bi> = {
  子: bi('쥐', 'Rat'),
  丑: bi('소', 'Ox'),
  寅: bi('호랑이', 'Tiger'),
  卯: bi('토끼', 'Rabbit'),
  辰: bi('용', 'Dragon'),
  巳: bi('뱀', 'Snake'),
  午: bi('말', 'Horse'),
  未: bi('양', 'Goat'),
  申: bi('원숭이', 'Monkey'),
  酉: bi('닭', 'Rooster'),
  戌: bi('개', 'Dog'),
  亥: bi('돼지', 'Pig'),
}
const KIND: Record<string, Bi> = {
  천간합: bi('천간합', 'combine'),
  천간충: bi('천간충', 'clash'),
  지지육합: bi('육합', 'union'),
  반합: bi('반합', 'half alliance'),
  지지삼합: bi('삼합', 'three-way alliance'),
  지지충: bi('지지충', 'clash'),
  지지형: bi('형', 'punishment'),
  지지파: bi('파', 'break'),
  지지해: bi('해', 'harm'),
  원진: bi('원진', 'resentment'),
  반음: bi('반음', 'double clash'),
  공망: bi('공망', 'void'),
}
const PALACE: Record<Palace, Bi> = {
  dayStem: bi('일간', 'day stem'),
  dayBranch: bi('일지', 'day branch'),
  month: bi('월주', 'month pillar'),
  hour: bi('시주', 'hour pillar'),
  year: bi('연주', 'year pillar'),
}
const POINT: Record<string, Bi> = {
  Sun: bi('태양', 'Sun'),
  Moon: bi('달', 'Moon'),
  Mercury: bi('수성', 'Mercury'),
  Venus: bi('금성', 'Venus'),
  Mars: bi('화성', 'Mars'),
  Jupiter: bi('목성', 'Jupiter'),
  Saturn: bi('토성', 'Saturn'),
  Uranus: bi('천왕성', 'Uranus'),
  Neptune: bi('해왕성', 'Neptune'),
  Pluto: bi('명왕성', 'Pluto'),
  'True Node': bi('노드', 'True Node'),
  Ascendant: bi('상승점', 'Ascendant (rising sign)'),
  MC: bi('MC(천정)', 'MC (career point)'),
}
const ASPECT: Record<string, Bi> = {
  conjunction: bi('합', 'conjunction'),
  opposition: bi('대립', 'opposition'),
  trine: bi('삼분', 'trine'),
  square: bi('사각', 'square'),
  sextile: bi('육분', 'sextile'),
}
const SIGN_KO: Record<string, string> = {
  Aries: '양자리',
  Taurus: '황소자리',
  Gemini: '쌍둥이자리',
  Cancer: '게자리',
  Leo: '사자자리',
  Virgo: '처녀자리',
  Libra: '천칭자리',
  Scorpio: '전갈자리',
  Sagittarius: '사수자리',
  Capricorn: '염소자리',
  Aquarius: '물병자리',
  Pisces: '물고기자리',
}
const ECLIPSE_KO: Record<string, string> = {
  'solar|total': '개기일식',
  'solar|annular': '금환일식',
  'solar|partial': '부분일식',
  'solar|hybrid': '혼성일식',
  'lunar|total': '개기월식',
  'lunar|partial': '부분월식',
  'lunar|penumbral': '반영월식',
}
const TZ_NAMES: Record<string, { name: Bi; abbr: string }> = {
  'America/New_York': { name: bi('미국 동부 시간', 'Eastern time'), abbr: 'ET' },
  'America/Detroit': { name: bi('미국 동부 시간', 'Eastern time'), abbr: 'ET' },
  'America/Chicago': { name: bi('미국 중부 시간', 'Central time'), abbr: 'CT' },
  'America/Denver': { name: bi('미국 산악 시간', 'Mountain time'), abbr: 'MT' },
  'America/Phoenix': { name: bi('미국 산악 시간', 'Mountain time'), abbr: 'MST' },
  'America/Los_Angeles': { name: bi('미국 태평양 시간', 'Pacific time'), abbr: 'PT' },
  'America/Anchorage': { name: bi('알래스카 시간', 'Alaska time'), abbr: 'AKT' },
  'Pacific/Honolulu': { name: bi('하와이 시간', 'Hawaii time'), abbr: 'HT' },
  'Asia/Seoul': { name: bi('한국 시간', 'Korea time'), abbr: 'KST' },
}
const AREA_PHRASE: Record<Area, Bi> = {
  you: bi('나 자신', 'you'),
  people: bi('가까운 사람들', 'your people'),
  work: bi('일', 'your work'),
  home: bi('집과 가족', 'home and family'),
  making: bi('생각과 만드는 일', 'your ideas'),
}
/** 머리 한 줄의 *강조* 낱말 — 영역마다 하나. */
export const AREA_EMPHASIS: Record<Area, Bi> = {
  you: bi('나', 'you'),
  people: bi('사람', 'people'),
  work: bi('일', 'work'),
  home: bi('집', 'home'),
  making: bi('생각', 'ideas'),
}
export const AREA_PLAIN: Record<Area, Bi> = AREA_PHRASE
export const AREA_LABEL: Record<Area, Bi> = {
  you: bi(AREA_TABLE.you.ko, AREA_TABLE.you.en),
  people: bi(AREA_TABLE.people.ko, AREA_TABLE.people.en),
  work: bi(AREA_TABLE.work.ko, AREA_TABLE.work.en),
  home: bi(AREA_TABLE.home.ko, AREA_TABLE.home.en),
  making: bi(AREA_TABLE.making.ko, AREA_TABLE.making.en),
}
const TONE_WHY = {
  clear: bi('두 읽기가 같은 쪽을 가리켜요.', 'Both readings point the same way here.'),
  mixedNo: bi(
    '둘 다 같은 삶의 쪽에 닿지만, 서로 다른 쪽으로 당겨요.',
    'Both land on the same part of life, but pull in different directions.'
  ),
  mixedNa: bi(
    '둘 다 같은 삶의 쪽에 닿지만, 같은 방향인지는 분명하지 않아요.',
    'Both land on the same part of life, but not clearly in the same direction.'
  ),
  moonGuess: bi(
    '출생 시각 없이는 달의 자리를 대강만 알아서, 이 구간은 "아마도"예요. 날짜가 몇 주에서 몇 달까지 움직일 수 있어요.',
    'Without a birth time we only know your Moon roughly, so this stretch is a maybe. Its dates could move by weeks or months.'
  ),
}

// ── 날짜 · 시각 ──

const DAY_MS = 86_400_000
const pad2 = (n: number) => String(n).padStart(2, '0')
const dayNum = (d: Ymd) =>
  Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10))) / DAY_MS
const daysIncl = (a: Ymd, b: Ymd) => dayNum(b) - dayNum(a) + 1
const weekday = (d: Ymd) => new Date(dayNum(d) * DAY_MS).getUTCDay()

/** 'Feb 3' / 'Feb 4, 2028' / '2월 3일' / '2028년 2월 4일' — 기준 해와 다를 때만 해를 붙인다. */
export function calDate(ymd: Ymd, lang: CalLang, baseYear: number): string {
  const [y, m, d] = ymd.split('-').map(Number)
  const withYear = y !== baseYear
  if (lang === 'ko') return `${withYear ? `${y}년 ` : ''}${m}월 ${d}일`
  return `${MON_EN[m - 1]} ${d}${withYear ? `, ${y}` : ''}`
}

/** 'Wed, Feb 3' / '2월 3일 (수)'. */
export function calDateLong(ymd: Ymd, lang: CalLang, baseYear: number): string {
  const w = weekday(ymd)
  return lang === 'ko'
    ? `${calDate(ymd, 'ko', baseYear)} (${DOW_KO[w]})`
    : `${DOW_EN[w]}, ${calDate(ymd, 'en', baseYear)}`
}

/** 'Feb 3 – Mar 4' / 'Dec 7 – Jan 4, 2028' / '2월 3일 – 3월 4일'. */
export function calRange(from: Ymd, to: Ymd, lang: CalLang, baseYear: number): string {
  const a = Number(from.slice(0, 4))
  const b = Number(to.slice(0, 4))
  if (lang === 'ko')
    return `${calDate(from, 'ko', a === b ? b : baseYear)} – ${calDate(to, 'ko', baseYear)}`
  const head = a !== baseYear && a !== b ? calDate(from, 'en', baseYear) : calDate(from, 'en', a)
  return `${head} – ${calDate(to, 'en', baseYear)}`
}

/** 'HH:MM' → '7:46 PM' / '오후 7시 46분'. */
export function calClock(hhmm: string, lang: CalLang): string {
  const [h, m] = hhmm.split(':').map(Number)
  const pm = h >= 12
  const h12 = h % 12 === 0 ? 12 : h % 12
  if (lang === 'ko') return `${pm ? '오후' : '오전'} ${h12}시${m ? ` ${m}분` : ''}`
  return `${h12}:${pad2(m)} ${pm ? 'PM' : 'AM'}`
}

function instant(utc: string, tz: string): { date: Ymd; time: string } {
  const p = getDateComponentsInTimezone(new Date(utc), tz)
  return {
    date: `${p.year}-${pad2(p.month)}-${pad2(p.day)}`,
    time: `${pad2(p.hour)}:${pad2(p.minute)}`,
  }
}

function clockOf(utc: string, tz: string): CalClock {
  return { utc, ...instant(utc, tz), korea: instant(utc, 'Asia/Seoul') }
}

function tzLabelOf(tz: string, atUtc: string): YearCalendar['tzLabel'] {
  const known = TZ_NAMES[tz]
  if (known) return known
  const city = tz.split('/').pop()?.replace(/_/g, ' ') ?? tz
  let abbr = tz
  try {
    abbr =
      new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' })
        .formatToParts(new Date(atUtc))
        .find((p) => p.type === 'timeZoneName')?.value ?? tz
  } catch {
    /* 알 수 없는 tz — IANA 이름 그대로 */
  }
  return { name: bi(`${city} 시간`, `${city} time`), abbr }
}

// ── 간지 · 태그 ──

export function pillarOf(stem: string, branch: string): CalPillar {
  const el = ELEMENT_OF_STEM_KO[STEMS.find((s) => s.name === stem)?.element ?? '']
  const a = ANIMAL[branch]
  const w = el ? ELEMENT_WORD[el] : bi('', '')
  return {
    hanja: `${stem}${branch}`,
    name: a ? bi(`${w.ko}의 ${a.ko}`, `${w.en} ${a.en}`.trim()) : bi(stem + branch, stem + branch),
  }
}

const monthTag = (p: CalPillar): Bi =>
  bi(`${p.hanja} ${p.name.ko} 달`, `${p.hanja} ${p.name.en} month`)

const touchTag = (t: Touch): Bi => {
  const k = KIND[t.kind] ?? bi(t.kind, t.kind)
  return bi(
    `${t.luckChar}${t.natalChar} ${k.ko} · ${PALACE[t.pillar].ko}`,
    `${t.luckChar}${t.natalChar} ${k.en} · ${PALACE[t.pillar].en}`
  )
}

type Eclipse = CrossTimeline['sky']['background']['eclipses'][number]

const eclipseName = (b: Eclipse): Bi =>
  bi(
    `${ECLIPSE_KO[`${b.type}|${b.kind}`] ?? `${b.kind} ${b.type}`} ${SIGN_KO[b.sign] ?? b.sign} ${b.degree}°`,
    `${b.kind} ${b.type} eclipse ${b.degree}° ${b.sign}`
  )

function skyLabel(ev: SkyEvent, eclipses: Map<string, Eclipse>): Bi {
  const tgt = POINT[ev.target] ?? bi(ev.target, ev.target)
  const asp = ASPECT[ev.aspect] ?? bi(ev.aspect, ev.aspect)
  const approx = ev.approx ? '~' : ''
  if (ev.kind === 'transit') {
    const body = POINT[ev.body] ?? bi(ev.body, ev.body)
    return bi(`${body.ko} ${asp.ko} ${approx}${tgt.ko}`, `${body.en} ${asp.en} ${approx}${tgt.en}`)
  }
  const base = eclipses.get(ev.id.split(':').slice(0, 2).join(':'))
  const name = base ? eclipseName(base) : bi(ev.body, ev.body)
  return bi(`${name.ko}, ${approx}${tgt.ko} ${asp.ko}`, `${name.en}, ${asp.en} ${approx}${tgt.en}`)
}

const exactOn = (ev: SkyEvent, date: Ymd) => ev.exacts.find((x) => x.date === date)

const uniqDates = (xs: Array<Ymd | null | undefined>): Ymd[] =>
  [...new Set(xs.filter((x): x is Ymd => !!x))].sort()

const skyPoint = (ev: SkyEvent): CalSkyPoint => ({
  kind: ev.kind,
  body: ev.kind === 'eclipse' ? 'eclipse' : ev.body,
  target: ev.target,
  aspect: ev.aspect,
  texture: ev.texture,
  approx: ev.approx,
})

/**
 * 출생 시각 미상 점이 날짜를 얼마나 흔드는가(null = 정확한 점).
 *  - 'eclipseContact': 식 날짜는 그대로, 내 점에 얼마나 가까이 닿는지만 불확실.
 *  - 'moon': 달은 하루 ~13° — 느린 트랜짓과의 날짜가 몇 주~몇 달 움직이거나 해 밖으로 나간다.
 *  - 'weeks': 해 · 수성 · 금성 · 화성(하루 ≥0.5°) — 느린 트랜짓 날짜가 한 주 이상 움직인다.
 */
export type SkySpread = 'eclipseContact' | 'moon' | 'weeks'
export function skySpreadOf(
  p: Pick<CalSkyPoint, 'kind' | 'target' | 'approx'> | null | undefined
): SkySpread | null {
  if (!p?.approx) return null
  if (p.kind === 'eclipse') return 'eclipseContact'
  return p.target === 'Moon' ? 'moon' : 'weeks'
}
/** 달 자리를 대강만 아는 접촉 — 'clear' 로 부르지도, 동그라미 치지도 않는다. */
export const isMoonGuess = (p: Pick<CalSkyPoint, 'target' | 'approx'> | null | undefined) =>
  !!p?.approx && p.target === 'Moon'

const sajuTouch = (t: Touch): CalSajuTouch => ({ palace: t.pillar, texture: t.texture })

function exactTag(date: Ymd, around: boolean, retro: boolean, baseYear: number): Bi {
  return bi(
    `${calDate(date, 'ko', baseYear)} ${around ? '무렵' : '정확'}${retro ? ' (역행 중)' : ''}`,
    `${around ? 'around' : 'exact'} ${calDate(date, 'en', baseYear)}${retro ? ' (moving backward)' : ''}`
  )
}

const ECLIPSE_RANK: Record<string, number> = {
  'solar|total': 0,
  'solar|annular': 1,
  'solar|hybrid': 2,
  'solar|partial': 3,
  'lunar|total': 4,
  'lunar|partial': 5,
  'lunar|penumbral': 6,
}

function dayMasterImage(
  el: SajuElementKey | null,
  yy: 'yin' | 'yang' | null
): DayMasterImage | null {
  if (!el) return null
  const yin = yy === 'yin'
  switch (el) {
    case 'wood':
      return yin ? 'vine' : 'tree'
    case 'fire':
      return yin ? 'candle' : 'sun'
    case 'earth':
      return yin ? 'field' : 'mountain'
    case 'metal':
      return yin ? 'gem' : 'blade'
    case 'water':
      return yin ? 'rain' : 'river'
  }
}

// ── 표시할 날 고르기 ──

const MAX_DAYS = 14
const MIN_DAYS = 10

function pickMarkedDays(c: CrossTimeline, events: Map<string, SkyEvent>): KeyDateCandidate[] {
  const has = (k: KeyDateCandidate, w: string) => k.reasons.some((r) => r.what === w)
  const must = c.keyDates.filter(
    (k) =>
      has(k, 'ipchun') ||
      has(k, 'lunarNewYear') ||
      has(k, 'solarReturn') ||
      (!!k.convergenceId && has(k, 'convergence'))
  )
  const picked = new Set(must.map((k) => k.id))
  const total = () => picked.size + 1 // + 해 끝
  const eclipseKey = (k: KeyDateCandidate) => {
    const r = k.reasons.find((x) => x.what === 'eclipse')
    const b = c.sky.background.eclipses.find((e) => e.id === r?.ref)
    return b ? (ECLIPSE_RANK[`${b.type}|${b.kind}`] ?? 9) : 9
  }
  const eclipses = c.keyDates
    .filter((k) => !picked.has(k.id) && has(k, 'eclipse'))
    .sort((a, b) => eclipseKey(a) - eclipseKey(b) || a.date.localeCompare(b.date))
  for (const k of eclipses) if (total() < MAX_DAYS) picked.add(k.id)

  if (total() < MIN_DAYS) {
    const weightOf = (k: KeyDateCandidate) =>
      Math.max(
        0,
        ...k.reasons
          .filter((r) => r.what === 'exact' && r.ref)
          .map((r) => events.get(r.ref!)?.weight ?? 0)
      )
    const approxOf = (k: KeyDateCandidate) =>
      k.reasons.some((r) => r.what === 'exact' && r.ref && events.get(r.ref)?.approx)
    const rest = c.keyDates
      .filter((k) => !picked.has(k.id) && has(k, 'exact'))
      .sort(
        (a, b) =>
          Number(approxOf(a)) - Number(approxOf(b)) ||
          weightOf(b) - weightOf(a) ||
          a.date.localeCompare(b.date)
      )
    const monthsWith = () =>
      new Set(c.keyDates.filter((k) => picked.has(k.id)).map((k) => k.date.slice(0, 7)))
    // 빈 달 먼저, 그다음 남은 것
    for (const k of rest)
      if (total() < MIN_DAYS && !monthsWith().has(k.date.slice(0, 7))) picked.add(k.id)
    for (const k of rest) if (total() < MIN_DAYS) picked.add(k.id)
  }
  return c.keyDates.filter((k) => picked.has(k.id))
}

// ── 시간 미상 목록 ──

/** 마지막 한글 글자에 받침이 있나(조사 이/가). */
const hasBatchim = (w: string) => {
  const code = w.trim().slice(-1).charCodeAt(0) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 !== 0
}

function unknownOf(c: CrossTimeline, f: YearCalendarFacts): CalUnknown | null {
  const lost = c.lost
  if (!lost.length) return null
  const items: CalUnknown['items'] = []
  const has = (k: Lost) => lost.includes(k)
  for (const k of lost) {
    switch (k) {
      case 'hourPillar':
        items.push({
          key: k,
          text: bi(
            '사주의 네 번째 기둥인 태어난 시의 기둥. 그래서 사주로는 생각과 만드는 일 쪽을 읽지 못해요.',
            "Your hour column, the fourth column of saju. So saju can't read the ideas and creative work side of your life."
          ),
          tags: [],
        })
        break
      case 'ascendant':
        items.push({
          key: k,
          text: has('mc')
            ? bi(
                '상승궁(태어난 순간 동쪽에서 떠오르던 별자리)과 차트 꼭대기(일과 이름이 드러나는 점).',
                'Your rising sign (the sign coming up in the east as you were born) and the top of your chart (the career point).'
              )
            : bi(
                '상승궁(태어난 순간 동쪽에서 떠오르던 별자리).',
                'Your rising sign (the sign coming up in the east as you were born).'
              ),
          tags: [],
        })
        break
      case 'mc':
        if (!has('ascendant'))
          items.push({
            key: k,
            text: bi(
              '차트 꼭대기(일과 이름이 드러나는 점).',
              'The top of your chart (the career point).'
            ),
            tags: [],
          })
        break
      case 'houses':
        items.push({
          key: k,
          text: bi(
            '행성이 삶의 어느 쪽에 떨어지는지 알려 주는 12개의 하우스.',
            'The 12 houses, which say which part of life each planet lands in.'
          ),
          tags: [],
        })
        break
      case 'profection':
        items.push({
          key: k,
          text: bi(
            '상승궁에서 세는 점성술의 "올해의 주제".',
            "Astrology's year theme, which is counted from your rising sign."
          ),
          tags: [],
        })
        break
      case 'solarReturnMoment':
        items.push({
          key: k,
          text: bi(
            '생일에 태양이 태어날 때 자리로 돌아오는 정확한 순간.',
            'The exact minute the Sun returns to its birth spot on your birthday.'
          ),
          tags: [],
        })
        break
      case 'moonExact':
        items.push({
          key: k,
          text: bi(
            '달의 정확한 위치. 달이 걸린 날짜는 "무렵"으로 적었어요. 몇 주에서 몇 달까지 움직일 수 있어서 동그라미를 치지 않았어요.',
            'Your Moon\'s exact spot. Dates that involve your Moon say "around". They could move by weeks or months, so none of them is circled.'
          ),
          tags: [],
        })
        break
      case 'dayPillarCertain': {
        const alt = f.saju.pillars.find((p) => p.key === 'day')?.alt
        if (!alt) {
          items.push({
            key: k,
            text: bi(
              '태어난 시각에 따라 일주가 바뀔 수 있어요.',
              'Your day column, which can change with the birth time.'
            ),
            tags: [],
          })
          break
        }
        const a = pillarOf(alt.alt.slice(0, 1), alt.alt.slice(1))
        const n = pillarOf(alt.noon.slice(0, 1), alt.noon.slice(1))
        const when = alt.altBefore
          ? bi(`${calClock(alt.switchHm, 'ko')} 이전`, `before ${calClock(alt.switchHm, 'en')}`)
          : bi(
              `${calClock(alt.switchHm, 'ko')} 이후`,
              `at ${calClock(alt.switchHm, 'en')} or later`
            )
        items.push({
          key: k,
          text: bi(
            `태어난 시각이 ${when.ko}이면 일주가 ${n.name.ko} 대신 ${a.name.ko}${hasBatchim(a.name.ko) ? '이' : '가'} 돼요.`,
            `Your day column, if you were born ${when.en}: it would be ${a.name.en} instead of ${n.name.en}.`
          ),
          tags: [alt.alt, alt.noon],
        })
        break
      }
      case 'luckCycle':
        items.push({
          key: k,
          text: bi(
            '10년 단위 대운. 사주는 성별에 따라 다르게 세는데, 성별을 정하지 않았어요. 이 페이지는 대운을 쓰지 않아요.',
            "Your 10-year luck cycle. Saju counts it differently by gender, and you didn't give one. Nothing on this page uses it."
          ),
          tags: [],
        })
        break
      case 'sky':
        items.push({
          key: k,
          text: bi(
            '이번에는 출생 차트를 계산하지 못했어요. 이 달력은 사주만으로 읽었어요.',
            'Your birth chart, which could not be calculated this time. This calendar reads saju alone.'
          ),
          tags: [],
        })
        break
    }
  }
  const timeless = has('hourPillar')
  return {
    title: timeless
      ? bi('출생 시각 없이는 볼 수 없는 것', "What we can't see without your birth time")
      : bi('이 달력이 빼 둔 것', 'What this calendar leaves out'),
    items,
    tail: timeless
      ? bi(
          '이 페이지는 아는 것만으로 읽었어요. "무렵"이라고 적힌 날짜는 며칠 어긋날 수 있고, 빠른 행성(해 · 수성 · 금성 · 화성)이 걸리면 한 주 이상, 달이 걸리면 몇 주에서 몇 달까지 움직일 수 있어요. 식 날짜 자체는 바뀌지 않아요.',
          'Everything on this page uses only what we know. Dates marked "around" can be a few days off, a week or more when they involve your Sun, Mercury, Venus or Mars, and weeks or months when they involve your Moon. Eclipse dates themselves never move.'
        )
      : bi('그 밖의 내용은 그대로예요.', 'Everything else on this page is unaffected.'),
  }
}

// ── 지금 ──

/** 보는 사람의 오늘(Ymd) → 지금 든 구간, 없으면 다음 구간. 다 지났으면 null. */
export function findNextUp(
  cal: Pick<YearCalendar, 'stretches' | 'calls'>,
  today: Ymd
): CalNextUp | null {
  const all = [
    ...cal.stretches.map((s) => ({ kind: 'stretch' as const, ref: s.ref, from: s.from, to: s.to })),
    ...cal.calls.map((s) => ({ kind: 'call' as const, ref: s.ref, from: s.from, to: s.to })),
  ].sort((a, b) => a.from.localeCompare(b.from) || a.kind.localeCompare(b.kind))
  const cur = all.find((x) => x.from <= today && today <= x.to)
  if (cur) return { ...cur, now: true }
  const next = all.find((x) => x.from > today)
  return next ? { ...next, now: false } : null
}

/** now → tz 의 오늘. */
export function todayIn(now: Date, tz: string): Ymd {
  return instant(now.toISOString(), tz).date
}

// ── 본체 ──

/**
 * 두 시계 한 줄 + 사실(기둥 대안 · 다음 해 간지) → 달력 모델.
 * tz 는 보통 cross.datesTz(구간 날짜가 그 tz 의 민용 날짜다) — 다르게 주면 시계(입춘 · 해 끝 ·
 * 솔라 리턴)만 그 tz 로 다시 읽는다.
 */
export function buildYearCalendar(
  cross: CrossTimeline,
  facts: YearCalendarFacts,
  tz: string = cross.datesTz,
  now: Date = new Date()
): YearCalendar {
  const c = cross
  const Y = c.targetYear
  const events = new Map(c.sky.events.map((e) => [e.id, e]))
  const eclipses = new Map(c.sky.background.eclipses.map((e) => [e.id, e]))
  const monthByN = new Map(c.saju.months.map((m) => [m.n, m]))
  const sajuMonthOf = (n: number) => {
    const m = monthByN.get(n)!
    return { ...pillarOf(m.stem, m.branch), n, from: m.from, to: m.to }
  }
  const monthContaining = (d: Ymd) => c.saju.months.find((m) => m.from <= d && d <= m.to) ?? null

  // ── 시계 ──
  const ipchun = clockOf(c.clocks.ipchun.utc, tz)
  const nextIpchun = clockOf(c.clocks.nextIpchun.utc, tz)
  const solarReturn = c.clocks.solarReturn ? instant(c.clocks.solarReturn.utc, tz) : null
  const yearPillar = pillarOf(c.saju.year.stem, c.saju.year.branch)
  const prevPillar = pillarOf(c.saju.year.previous.stem, c.saju.year.previous.branch)
  const nextPillar = pillarOf(facts.year.next.stem, facts.year.next.branch)
  const rangeTo = nextIpchun.time < '06:00' ? addDaysYmd(nextIpchun.date, -1) : nextIpchun.date
  const yearRange = {
    from: ipchun.date,
    to: rangeTo,
    label: bi(
      `${calDate(ipchun.date, 'ko', 0)} – ${calDate(rangeTo, 'ko', 0)}`,
      `${calDate(ipchun.date, 'en', 0)} – ${calDate(rangeTo, 'en', 0)}`
    ),
  }

  // ── 구간 ──
  const peakOf = new Map<string, string>()
  for (const k of c.keyDates) if (k.convergenceId) peakOf.set(k.convergenceId, k.id)
  const stretches: CalStretch[] = c.meetings.convergences.map((cv: Convergence) => {
    const ev = events.get(cv.sky.eventId)
    const ex = ev ? exactOn(ev, cv.anchorDate) : undefined
    const sm = sajuMonthOf(cv.saju.month)
    const moonGuess = isMoonGuess(ev)
    const tone: StretchTone = cv.sameTexture === true && !moonGuess ? 'clear' : 'mixed'
    return {
      ref: cv.id,
      tone,
      sameTexture: cv.sameTexture,
      area: cv.area,
      from: cv.from,
      to: cv.to,
      anchor: cv.anchorDate,
      peakRef: peakOf.get(cv.id) ?? null,
      around: !!ex?.around,
      score: cv.score,
      days: daysIncl(cv.from, cv.to),
      sajuMonth: sm,
      tags: {
        saju: [monthTag(sm), ...cv.saju.touches.map(touchTag)],
        sky: [
          ...(ev ? [skyLabel(ev, eclipses)] : []),
          exactTag(cv.anchorDate, !!ex?.around, !!ex?.retro, Y),
        ],
      },
      whyTone:
        tone === 'clear'
          ? TONE_WHY.clear
          : moonGuess
            ? TONE_WHY.moonGuess
            : cv.sameTexture === false
              ? TONE_WHY.mixedNo
              : TONE_WHY.mixedNa,
      sajuTouches: cv.saju.touches.map(sajuTouch),
      sky: ev ? skyPoint(ev) : null,
      dates: uniqDates([
        cv.from,
        cv.to,
        cv.anchorDate,
        sm.from,
        sm.to,
        ...(ev?.exacts.map((x) => x.date) ?? []),
      ]),
    }
  })

  // ── your call ──
  const calls: CalCall[] = [...c.meetings.divergences]
    .sort((a, b) => a.from.localeCompare(b.from))
    .map((d) => {
      const sm = sajuMonthOf(d.month)
      const m = monthByN.get(d.month)!
      const ev = d.skyEventId ? events.get(d.skyEventId) : undefined
      const sky: Bi =
        d.kind === 'skyQuiet'
          ? bi(
              `사주 바쁨(관계 ${d.strength}), 개인 하늘 정점 없음`,
              `saju busy (${d.strength} relations), no personal sky peak`
            )
          : d.kind === 'sajuCalm'
            ? (() => {
                const l = ev ? skyLabel(ev, eclipses) : bi('', '')
                return bi(`사주 잔잔, 하늘 바쁨: ${l.ko}`, `saju calm, sky busy: ${l.en}`)
              })()
            : bi(
                `갈림: 사주는 ${d.sajuArea ? AREA_LABEL[d.sajuArea].ko : '-'}, 하늘은 ${d.skyArea ? AREA_LABEL[d.skyArea].ko : '-'}`,
                `split: saju on ${d.sajuArea ? AREA_LABEL[d.sajuArea].en : '-'}, sky on ${d.skyArea ? AREA_LABEL[d.skyArea].en : '-'}`
              )
      return {
        ref: d.id,
        kind: d.kind,
        from: d.from,
        to: d.to,
        sajuMonth: sm,
        sajuArea: d.sajuArea,
        skyArea: d.skyArea,
        strength: d.strength,
        sajuTouches: m.touches.map(sajuTouch),
        sky: ev ? skyPoint(ev) : null,
        tags: { saju: [monthTag(sm), ...m.touches.slice(0, 3).map(touchTag)], sky: [sky] },
        dates: uniqDates([d.from, d.to, sm.from, sm.to, ...(ev?.exacts.map((x) => x.date) ?? [])]),
      }
    })

  // ── 날마다 결 ──
  const toneOn = new Map<Ymd, { tone: CalTone; ref: string }>()
  for (const s of calls)
    for (let d = s.from; d <= s.to; d = addDaysYmd(d, 1))
      toneOn.set(d, { tone: 'call', ref: s.ref })
  for (const s of stretches)
    for (let d = s.from; d <= s.to; d = addDaysYmd(d, 1))
      toneOn.set(d, { tone: s.tone, ref: s.ref })

  // ── 동그라미 칠 날 셋 ──
  const ranked = [...stretches]
    .filter((s) => s.peakRef && !isMoonGuess(s.sky))
    .sort(
      (a, b) =>
        Number(b.tone === 'clear') - Number(a.tone === 'clear') ||
        b.score - a.score ||
        a.from.localeCompare(b.from)
    )
  const top3 = ranked
    .slice(0, 3)
    .sort((a, b) => a.anchor.localeCompare(b.anchor))
    .map((s) => s.ref)
  const top3Peaks = new Set(top3.map((r) => stretches.find((s) => s.ref === r)!.peakRef))

  // ── 표시한 날 ──
  const spanOf = new Map<string, { from: Ymd; to: Ymd; anchor?: Ymd; area: Area | null }>([
    ...stretches.map(
      (s) => [s.ref, { from: s.from, to: s.to, anchor: s.anchor, area: s.area }] as const
    ),
    ...calls.map((s) => [s.ref, { from: s.from, to: s.to, area: null }] as const),
  ])
  const marked = pickMarkedDays(c, events)
  const days: CalDay[] = marked.map((k) => {
    const what = (w: string) => k.reasons.some((r) => r.what === w)
    const kind: DayKind = what('ipchun')
      ? 'new'
      : what('lunarNewYear')
        ? 'lunarNewYear'
        : what('solarReturn')
          ? 'birthday'
          : k.convergenceId
            ? 'peak'
            : what('eclipse')
              ? 'eclipse'
              : 'exact'
    const saju: Bi[] = []
    const sky: Bi[] = []
    const points: CalSkyPoint[] = []
    const extra: Array<Ymd | null | undefined> = []
    let eclipse: CalDay['eclipse'] = null
    let profection: CalDay['profection'] = null
    let around = false
    for (const r of k.reasons) {
      switch (r.what) {
        case 'ipchun':
          saju.push(
            bi('입춘 立春', '입춘 立春 Ipchun'),
            bi(
              `${yearPillar.hanja} ${yearPillar.name.ko} 해 시작`,
              `${yearPillar.hanja} ${yearPillar.name.en} year begins`
            )
          )
          sky.push(bi('태양 물병자리 15°', 'Sun at 15° Aquarius'))
          break
        case 'lunarNewYear': {
          const seol = k.alsoDate ?? c.clocks.seollal
          if (seol)
            saju.push(
              bi(`설날 ${calDate(seol, 'ko', Y)}`, `설날 Seollal ${calDate(seol, 'en', Y)}`)
            )
          if (c.clocks.flags.lnyNewMoonIsEclipse && !what('eclipse')) {
            const b = eclipses.get(`ecl:${k.date}`)
            if (b) {
              const n = eclipseName(b)
              sky.push(bi(`${n.ko}, 개인 접촉 없음`, `${n.en}, no personal contact`))
            }
          }
          break
        }
        case 'exact': {
          const ev = r.ref ? events.get(r.ref) : undefined
          if (!ev) break
          const ex = exactOn(ev, k.date)
          around = around || !!ex?.around
          sky.push(skyLabel(ev, eclipses), exactTag(k.date, !!ex?.around, !!ex?.retro, Y))
          points.push(skyPoint(ev))
          extra.push(...ev.exacts.map((x) => x.date))
          break
        }
        case 'eclipse': {
          const pers = c.sky.events.filter(
            (e) => e.kind === 'eclipse' && e.id.startsWith(`${r.ref}:`)
          )
          const b = r.ref ? eclipses.get(r.ref) : undefined
          if (b) eclipse = { type: b.type, kind: b.kind, personal: pers.length > 0 }
          if (pers.length) {
            for (const p of pers) {
              around = around || !!exactOn(p, k.date)?.around
              sky.push(skyLabel(p, eclipses))
              points.push(skyPoint(p))
            }
          } else if (b) sky.push(eclipseName(b))
          break
        }
        case 'mercuryRx': {
          const rx = c.sky.background.mercuryRx.find((x) => `mercuryRx:${x.from}` === r.ref)
          if (rx) extra.push(rx.from, rx.openEnd ? null : rx.to)
          if (rx)
            sky.push(
              rx.openEnd
                ? bi('수성 역행 시작', 'Mercury turns retrograde')
                : bi(
                    `수성 역행 시작(→ ${calDate(rx.to, 'ko', Y)})`,
                    `Mercury turns retrograde (direct again ${calDate(rx.to, 'en', Y)})`
                  )
            )
          break
        }
        case 'solarReturn':
          sky.push(
            solarReturn
              ? bi(
                  `솔라 리턴 ${calClock(solarReturn.time, 'ko')}`,
                  `solar return ${calClock(solarReturn.time, 'en')}`
                )
              : bi('솔라 리턴', 'solar return')
          )
          break
        case 'profection': {
          const age = Number(r.ref?.split(':')[1])
          const p = c.sky.profection?.find((x) => x.age === age)
          if (p) profection = { house: p.house, area: p.area }
          if (p)
            sky.push(
              bi(
                `프로펙션: ${p.house}하우스(${SIGN_KO[p.sign] ?? p.sign}), 주인 ${POINT[p.lord]?.ko ?? p.lord}`,
                `profection: house ${p.house} (${p.sign}), lord ${p.lord}`
              )
            )
          break
        }
        case 'convergence': {
          const cv = c.meetings.convergences.find((x) => x.id === k.convergenceId)
          if (cv) saju.push(...cv.saju.touches.map(touchTag))
          break
        }
      }
    }
    const m = monthContaining(k.date)
    if (m && kind !== 'new') saju.unshift(monthTag(pillarOf(m.stem, m.branch)))
    const ctx = kind === 'new' ? undefined : toneOn.get(k.date)
    const isNew = kind === 'new'
    const span = ctx ? spanOf.get(ctx.ref) : undefined
    const date = isNew ? ipchun.date : k.date
    return {
      ref: k.id,
      date,
      kind,
      time: isNew ? ipchun.time : null,
      alsoDate: k.alsoDate ?? null,
      koreaDate: isNew && ipchun.korea.date !== ipchun.date ? ipchun.korea.date : null,
      stretchRef: ctx?.ref ?? null,
      tone: ctx?.tone ?? null,
      around,
      top3: top3Peaks.has(k.id),
      inFiles: kind !== 'birthday',
      tags: { saju, sky },
      note:
        kind === 'birthday'
          ? bi(
              '달력 파일에서는 뺐어요. 그래서 파일에 출생 정보가 없어요.',
              'Left out of the calendar files, so they carry no birth data.'
            )
          : null,
      area: span?.area ?? null,
      sajuMonth: m && !isNew ? pillarOf(m.stem, m.branch) : null,
      eclipse,
      profection,
      sky: points,
      dates: uniqDates([
        date,
        k.date,
        k.alsoDate,
        isNew ? ipchun.korea.date : null,
        m?.from,
        m?.to,
        span?.from,
        span?.to,
        span?.anchor,
        ...extra,
      ]),
    }
  })
  days.push({
    ref: 'end',
    date: nextIpchun.date,
    kind: 'end',
    time: nextIpchun.time,
    alsoDate: null,
    koreaDate: nextIpchun.korea.date !== nextIpchun.date ? nextIpchun.korea.date : null,
    stretchRef: null,
    tone: null,
    around: false,
    top3: false,
    inFiles: true,
    tags: {
      saju: [
        bi('입춘 立春', '입춘 立春 Ipchun'),
        bi(
          `${nextPillar.hanja} ${nextPillar.name.ko} 해 시작`,
          `${nextPillar.hanja} ${nextPillar.name.en} year begins`
        ),
      ],
      sky: [bi('태양 물병자리 15°', 'Sun at 15° Aquarius')],
    },
    note: null,
    area: null,
    sajuMonth: null,
    eclipse: null,
    profection: null,
    sky: [],
    dates: uniqDates([nextIpchun.date, nextIpchun.korea.date, rangeTo]),
  })
  days.sort(
    (a, b) => a.date.localeCompare(b.date) || Number(a.ref === 'end') - Number(b.ref === 'end')
  )
  const dayByDate = new Map<Ymd, CalDay>()
  for (const d of days) if (!dayByDate.has(d.date)) dayByDate.set(d.date, d)

  // ── 14달 ──
  const months: CalMonth[] = []
  const firstMonth = `${Y}-01`
  for (let i = 0; i < 14; i++) {
    const y = Y + Math.floor(i / 12)
    const mo = (i % 12) + 1
    const first = `${y}-${pad2(mo)}-01`
    const last = addDaysYmd(mo === 12 ? `${y + 1}-01-01` : `${y}-${pad2(mo + 1)}-01`, -1)
    const saju: CalMonth['saju'] = []
    if (first < ipchun.date)
      saju.push({ ...prevPillar, kind: 'prevYear', from: null, to: addDaysYmd(ipchun.date, -1) })
    for (const m of c.saju.months)
      if (m.from <= last && m.to >= first)
        saju.push({
          ...pillarOf(m.stem, m.branch),
          kind: 'month',
          from: m.from >= first ? m.from : null,
          to: m.to <= last ? m.to : null,
        })
    if (first <= nextIpchun.date && nextIpchun.date <= last)
      saju.push({ ...nextPillar, kind: 'nextYear', from: nextIpchun.date, to: null })
    const cells: CalMonthDay[] = []
    for (let d = first; d <= last; d = addDaysYmd(d, 1)) {
      const t = toneOn.get(d)
      const day = dayByDate.get(d)
      const mark: DayMark | null =
        d === ipchun.date ? 'new' : d === nextIpchun.date ? 'end' : day ? 'key' : null
      cells.push({
        date: d,
        tone: t?.tone ?? null,
        mark,
        ref: day?.ref ?? null,
        out: d < ipchun.date || d > nextIpchun.date,
      })
    }
    const stretchRefs = [
      ...stretches.filter((s) => s.from <= last && s.to >= first).map((s) => s.ref),
      ...calls.filter((s) => s.from <= last && s.to >= first).map((s) => s.ref),
    ]
    months.push({
      key: `${y}-${pad2(mo)}`,
      year: y,
      month: mo,
      saju,
      days: cells,
      stretchRefs,
      dayRefs: days.filter((x) => x.date >= first && x.date <= last).map((x) => x.ref),
    })
  }

  // ── 영역 ──
  const areas = AREAS.map((a) => {
    const here = stretches.filter((s) => s.area === a)
    return {
      area: a,
      refs: here.map((s) => s.ref),
      allClear: here.length > 0 && here.every((s) => s.tone === 'clear'),
      score: Math.round(here.reduce((n, s) => n + s.score, 0) * 1000) / 1000,
    }
  })
    .filter((x) => x.refs.length)
    .sort((a, b) => b.score - a.score || AREAS.indexOf(a.area) - AREAS.indexOf(b.area))

  // ── 서명 ──
  const sg = c.signature
  const dm = sg.saju.dayMaster
  const natal = facts.saju.pillars.find((p) => `${p.stem}${p.branch}` === yearPillar.hanja)
  const sigTags: Bi[] = []
  if (dm.element)
    sigTags.push(
      bi(
        `일간 ${dm.stem} ${dm.yinYang === 'yin' ? '음' : '양'}의 ${ELEMENT_WORD[dm.element].ko}`,
        `day master ${dm.stem} ${dm.yinYang ?? ''} ${ELEMENT_WORD[dm.element].en}`.replace(
          '  ',
          ' '
        )
      )
    )
  const sajuOrder: SajuElementKey[] = ['wood', 'fire', 'earth', 'metal', 'water']
  sigTags.push(
    bi(
      sajuOrder.map((e) => `${ELEMENT_WORD[e].ko} ${sg.saju.counts[e]}`).join(' · '),
      sajuOrder.map((e) => `${ELEMENT_WORD[e].en} ${sg.saju.counts[e]}`).join(' · ')
    )
  )
  if (sg.sky) {
    const skyOrder: SkyElementKey[] = ['fire', 'earth', 'air', 'water']
    sigTags.push(
      bi(
        skyOrder.map((e) => `${SKY_ELEMENT_WORD[e].ko} ${sg.sky!.counts[e]}`).join(' · '),
        skyOrder.map((e) => `${SKY_ELEMENT_WORD[e].en} ${sg.sky!.counts[e]}`).join(' · ')
      )
    )
  }
  const echoWord: Record<string, Bi> = {
    year: bi('연주', 'birth year'),
    month: bi('월주', 'birth month'),
    day: bi('일주', 'birth day'),
    time: bi('시주', 'birth hour'),
  }
  if (natal)
    sigTags.push(
      bi(
        `${yearPillar.hanja} = ${echoWord[natal.key].ko}와 같은 두 글자`,
        `${yearPillar.hanja} = your ${echoWord[natal.key].en} pair`
      )
    )
  const image = dayMasterImage(dm.element, dm.yinYang)

  // ── 개수 · 공유 ──
  const clearN = stretches.filter((s) => s.tone === 'clear').length
  const span = daysIncl(ipchun.date, nextIpchun.date) - 1 || 1
  const pos = (d: Ymd) => Math.round(((dayNum(d) - dayNum(ipchun.date)) / span) * 10000) / 10000
  const ticks: YearCalendar['share']['ticks'] = []
  for (let i = 0; i < 12; i++) {
    const mo = ((2 + i) % 12) + 1 // 3월부터
    const y = Y + (2 + i >= 12 ? 1 : 0)
    const d = `${y}-${pad2(mo)}-01`
    ticks.push({ label: bi(`${mo}월`, MON_EN[mo - 1].slice(0, 1)), x: pos(d) })
  }
  const n = stretches.length
  const lastMonthDays = months[months.length - 1].days
  const domSaju = sg.dominant.saju
  const domSky = sg.dominant.sky

  return {
    version: 1,
    targetYear: Y,
    tz,
    tzLabel: tzLabelOf(tz, ipchun.utc),
    asOf: todayIn(now, tz),
    window: { from: `${firstMonth}-01`, to: lastMonthDays[lastMonthDays.length - 1].date },
    year: { pillar: yearPillar, previous: prevPillar, next: nextPillar },
    clocks: {
      ipchun,
      nextIpchun,
      lunarNewYear: c.clocks.lunarNewYearUs,
      seollal: c.clocks.seollal,
      solarReturn,
    },
    yearRange,
    stretches,
    calls,
    top3,
    days,
    months,
    areas,
    signature: {
      saju: {
        dominant: domSaju,
        dayMaster: { stem: dm.stem, element: dm.element, yinYang: dm.yinYang, image },
        counts: { ...sg.saju.counts },
        total: sg.saju.total,
      },
      sky: sg.sky
        ? { dominant: domSky, counts: { ...sg.sky.counts }, total: sg.sky.counted.length }
        : null,
      shared: sg.shared,
      yearEcho: natal?.key ?? null,
      tags: sigTags,
    },
    unknown: unknownOf(c, facts),
    counts: {
      stretches: n,
      clear: clearN,
      mixed: n - clearN,
      calls: calls.length,
      days: days.length,
      daysInFiles: days.filter((d) => d.inFiles).length,
      stretchesInFiles: n + calls.length,
    },
    share: {
      count: bi(
        `${Y}년, 내 사주와 별이 ${n}번 만나요`,
        `My saju and my stars meet ${n === 1 ? 'once' : `${n} times`} in ${Y}`
      ),
      sub: bi(
        `${domSaju ? ELEMENT_WORD[domSaju].ko : '-'}의 사주 · ${domSky ? SKY_ELEMENT_WORD[domSky].ko : '-'}의 차트`,
        `${domSaju ? ELEMENT_WORD[domSaju].en : '-'} saju · ${domSky ? SKY_ELEMENT_WORD[domSky].en : '-'} chart`
      ),
      bars: stretches.map((s) => ({ a: pos(s.from), b: pos(addDaysYmd(s.to, 1)), tone: s.tone })),
      ticks,
      icon: { saju: image, chart: domSky },
    },
    nextUp: findNextUp({ stretches, calls }, todayIn(now, tz)),
  }
}

/** 날짜가 든 구간 · your call ref(없으면 null). */
export function stretchAt(cal: Pick<YearCalendar, 'stretches' | 'calls'>, d: Ymd): string | null {
  return (
    cal.stretches.find((s) => s.from <= d && d <= s.to)?.ref ??
    cal.calls.find((s) => s.from <= d && d <= s.to)?.ref ??
    null
  )
}
