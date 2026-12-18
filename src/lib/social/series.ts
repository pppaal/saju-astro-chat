// src/lib/social/series.ts
//
// 매일 시리즈 슬롯 (하루 13번째 초안) — 소재는 전부 엔진 계산, 문구만 Claude.
//
//   y2027  2026-12-26 ~ 2027-02-06 (미국 음력 설 포함)  "2027 불 양띠 해 × 내 띠"
//          하루 한 띠씩 12일 주기(띠 순서). 같은 띠가 ~3.5번 돌아오므로 회차마다 *면(facet)* 을
//          바꾼다: branch(연지 未 × 띠 지지 관계) · stem(연간 丁 불 × 띠 오행) · years(출생 연도 +
//          입춘 기준). 띠별 오프셋표로 연속한 날·같은 오행 띠가 7일 안에 같은 면을 받지 않는다.
//          고정 소재 2개: 입춘(사주 새해, 2/3 저녁 8:46 ET · 5:46 PT)과 음력 설(미국·중국 달력
//          2027-02-06 — 한국 설날은 하루 늦은 2/7: 합삭이 서울 자정 직후라서).
//   week12 2027-02-07 부터 (+ 시작 전 2026-12-17 ~ 12-25 워밍업)  "띠별 다음 7일"
//          하루 한 띠씩 JDN 12일 주기 (2/7 부터는 week12CycleOffset 만큼 민다 — y2027 마지막 7일에
//          나온 띠가 7일 안에 다시 나오지 않게: 2/4 Dragon 다음 2/7 Dragon 이던 것 → 2/7 Horse),
//          다음 7일 중 가장 좋은 날·조심할 날(computeZodiacDaily 의
//          관계·등급). 디테일은 그 *날* 기준 문구(엔진의 "today" 문장은 넣지 않는다). 조심할 날은
//          미국 공휴일을 고르지 않는다(holidays.ts). 월요일은 12띠 한눈에(seriesSlug 'all') —
//          y2027 창 안의 월요일에도 두 번째 시리즈 슬롯으로 계속 나간다(extraSeriesFor; y2027 글이
//          그날 첫 글·셀프 링크를 지킨다).
//
// 틀은 항상 "그 해/그 주 × 내 출생 띠" — 띠끼리의 궁합(어느 띠와 어느 띠가 맞나)은 브랜드 금지
// 주제라 쓰지 않는다. 관계 문구도 두 동물을 짝짓지 않고 "올해(그날) vs 내 띠" 로만 쓴다.
// 해 등급은 /fortune 의 하루 라벨(Excellent·Caution …)을 1년에 쓰지 않고 해 전용 말(YEAR_TONE_EN).
// 순수 모듈: date(YYYY-MM-DD, 소셜 하루 America/New_York)만 받고 시계를 읽지 않는다.
// SOCIAL_SERIES=off 면 슬롯 자체가 생기지 않는다(socialSeriesEnabled).

import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import {
  BRANCH_TO_ELEMENT_EN,
  STEMS,
  STEM_TO_ELEMENT_EN,
  getSolarTermKST,
} from '@/lib/saju/constants'
import { yearPillarOfSajuYear } from '@/lib/saju/datePillars'
import { CONTROLS, GENERATES } from '@/lib/saju/elementBridge'
import { lunarToSolar } from '@/lib/saju/lunarDate'
import {
  ZODIAC_ANIMALS,
  computeZodiacDaily,
  relationForDay,
  relationGrade,
  type DailyRelation,
  type ZodiacAnimal,
  type ZodiacDailyFortune,
} from '@/lib/fortune/zodiacDaily'
import type { Subject } from './generateDrafts'
import { LUNAR_NEW_YEAR_US, WEEK_HOLIDAY_START_PREFIX, holidayNameEn } from './holidays'
import { SIMILAR_DAYS } from './repeatGuard'
import type { SocialSeries } from './types'
import { isYearReportEnabled } from '@/lib/destiny/yearReport/config'

/** 2027 사주년 (입춘 2027-02-04 KST 부터). */
export const SERIES_YEAR = 2027
/**
 * y2027 글의 링크(유튜브 대본 CTA · Threads 셀프 링크) — 무료 2027 미리보기. 생년월일만 넣으면 사주 새해
 * (입춘)가 내 시간대로 언제인지와 첫 구간이 나온다(로그인 · 크레딧 없음). week12 는 /fortune 그대로.
 */
export const Y2027_CTA_PATH = '/2027'
/**
 * y2027 글이 /2027 로 링크해도 되나 — 판매 플래그(YEAR_REPORT_2027)를 끄면 /2027 은 404 라, 그동안은 예전
 * 띠 운세(/fortune/<동물> · /fortune)와 그 LINK_TRUTH 로 돌아간다(홈 · /free · 사이트맵 · 달력 링크와
 * 같은 스위치).
 */
export function y2027PreviewLinkOn(env: Record<string, string | undefined> = process.env): boolean {
  return isYearReportEnabled(env)
}
export const Y2027_START = '2026-12-26'
/** 워밍업 week12 (배포 직후 ~ y2027 전날). */
export const WEEK12_WARMUP_START = '2026-12-17'

const ET = 'America/New_York'
const PT = 'America/Los_Angeles'

/** SOCIAL_SERIES=off|false|0 ⇒ 시리즈 슬롯 없음. 그 외(기본) 켜짐. */
export function socialSeriesEnabled(): boolean {
  const v = (process.env.SOCIAL_SERIES ?? '').trim().toLowerCase()
  return !(v === 'off' || v === 'false' || v === '0')
}

/* ===================== 날짜 산술 (UTC 정오 기준, 시계 없음) ===================== */

function dayMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return Date.UTC(y, m - 1, d, 12)
}

/** YYYY-MM-DD + n 일. */
export function addDays(date: string, n: number): string {
  return new Date(dayMs(date) + n * 86_400_000).toISOString().slice(0, 10)
}

/** b − a (일). */
export function daysBetween(a: string, b: string): number {
  return Math.round((dayMs(b) - dayMs(a)) / 86_400_000)
}

const WEEKDAY_FMT = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })
const MONTH_DAY_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

/** 'Wed Feb 3' */
function dayLabel(date: string): string {
  const d = new Date(dayMs(date))
  return `${WEEKDAY_FMT.format(d)} ${MONTH_DAY_FMT.format(d)}`
}

/** 'Feb 8-14' 또는 'Feb 27-Mar 5' */
function rangeLabel(from: string, to: string): string {
  const a = MONTH_DAY_FMT.format(new Date(dayMs(from)))
  const b = MONTH_DAY_FMT.format(new Date(dayMs(to)))
  const [am] = a.split(' ')
  const [bm, bd] = b.split(' ')
  return am === bm ? `${a}-${bd}` : `${a}-${bm} ${bd}`
}

function isMonday(date: string): boolean {
  return new Date(dayMs(date)).getUTCDay() === 1
}

function jdnOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number)
  return computeDayPillarIndices(y, m, d).jdn
}

/* ===================== 엔진 사실 (2027) ===================== */

export interface SeriesYearFacts {
  /** 2027 세운 간지 — 丁未 */
  pillar: { stem: string; branch: string }
  /** 입춘 순간 (UTC ISO) — KASI 표 2027-02-04 10:46 KST */
  ipchunUtc: string
  /** 입춘의 미 동부 날짜 (YYYY-MM-DD) */
  ipchunEtDate: string
  /** 'Wed Feb 3, 8:46pm ET (5:46pm PT)' */
  ipchunEtLabel: string
  /** 한국 설날 (엔진 한국 음력 1/1 → 양력, KASI) — 2027-02-07 */
  seollal: string
  /**
   * 음력 설 (미국·중국 달력) — 2027-02-06. 미국 독자가 아는 날짜. 한국 설날과 다르면 합삭이
   * 베이징 자정 전·서울 자정 후(UTC 15~16시)에 든 해다 — 그 사실만 문구로 쓴다.
   */
  lunarNewYear: string
}

let cachedFacts: SeriesYearFacts | null = null

function zoneParts(at: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(at)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}${get('dayPeriod').toLowerCase()}`,
  }
}

/** 2027 해 사실 — 엔진 helper 만 쓴다 (사주년 세운 간지, 입춘 KASI 표, 한국 음력) + 미국 설 날짜. */
export function seriesYearFacts(): SeriesYearFacts {
  if (cachedFacts) return cachedFacts
  const pillar = yearPillarOfSajuYear(SERIES_YEAR)
  const ipchun = getSolarTermKST(SERIES_YEAR, 2)
  if (!ipchun) throw new Error('series: no Ipchun instant for 2027')
  const et = zoneParts(ipchun, ET)
  const pt = zoneParts(ipchun, PT)
  const lunar = lunarToSolar(SERIES_YEAR, 1, 1)
  if (!lunar.ok) throw new Error('series: no Seollal date for 2027')
  const seollal = `${lunar.solar.year}-${String(lunar.solar.month).padStart(2, '0')}-${String(
    lunar.solar.day
  ).padStart(2, '0')}`
  cachedFacts = {
    pillar,
    ipchunUtc: ipchun.toISOString(),
    ipchunEtDate: et.date,
    ipchunEtLabel: `${dayLabel(et.date)}, ${et.time} ET (${pt.time} PT)`,
    seollal,
    lunarNewYear: LUNAR_NEW_YEAR_US[SERIES_YEAR] ?? seollal,
  }
  return cachedFacts
}

/**
 * 입춘 카운트다운 스토리(stories.ts) — 그 소셜 하루에서 입춘 ET 날짜까지 남은 날 수. 12/26(Y2027_START)
 * 부터 입춘 ET 날짜(엔진 KASI 표 → 2027-02-03)까지만, 당일은 0("Tonight"), 그 밖(입춘 뒤 포함)은 null.
 * 순수 — env 는 보지 않는다.
 */
export function ipchunCountdownDays(date: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const { ipchunEtDate } = seriesYearFacts()
  if (date < Y2027_START || date > ipchunEtDate) return null
  return daysBetween(date, ipchunEtDate)
}

export interface ZoneDayTime {
  /** 'Wed Feb 3' */
  day: string
  /** '8:46 PM' */
  time: string
}

/** 입춘 순간의 미 동부·서부 날짜·시각 — 엔진 입춘 순간(seriesYearFacts.ipchunUtc)에서 분 단위로. */
export function ipchunZoneTimes(): { et: ZoneDayTime; pt: ZoneDayTime } {
  const at = new Date(seriesYearFacts().ipchunUtc)
  const of = (zone: string): ZoneDayTime => {
    const p = zoneParts(at, zone)
    return { day: dayLabel(p.date), time: p.time.replace(/(am|pm)$/, ' $1').toUpperCase() }
  }
  return { et: of(ET), pt: of(PT) }
}

/** y2027 마지막 날 = 미국 음력 설. */
export function y2027End(): string {
  return seriesYearFacts().lunarNewYear
}

/** 그 소셜 하루의 시리즈 (없으면 null). 순수 — env 는 보지 않는다. */
export function activeSeries(date: string): SocialSeries | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  if (date >= Y2027_START && date <= y2027End()) return 'y2027'
  if (date >= WEEK12_WARMUP_START && date < Y2027_START) return 'week12'
  if (date > y2027End()) return 'week12'
  return null
}

/* ===================== 띠 이름 · 출생 연도 ===================== */

const ELEMENT_NAME: Record<string, string> = {
  wood: 'Wood',
  fire: 'Fire',
  earth: 'Earth',
  metal: 'Metal',
  water: 'Water',
}

/** 띠 영어 이름 — 엔진은 'Sheep', 소셜 문구는 'Goat'. */
export function animalNameEn(animal: ZodiacAnimal): string {
  return animal.slug === 'sheep' ? 'Goat' : animal.en
}

/** 실제 검색 태그 — #yearofthegoat (엔진 slug sheep). */
export function animalTagEn(animal: ZodiacAnimal): string {
  return `#yearofthe${animalNameEn(animal).toLowerCase()}`
}

/** 출생 연도 범위 — 2026 기준 성인(약 19~66세). 띠마다 정확히 4개. */
export const BIRTH_YEAR_FROM = 1960
export const BIRTH_YEAR_TO = 2007

/** 그 띠의 출생 연도 (BIRTH_YEAR_FROM..TO, 子 = 1960·1972·1984·1996). */
export function birthYearsOf(animal: ZodiacAnimal): number[] {
  const idx = ZODIAC_ANIMALS.findIndex((a) => a.slug === animal.slug)
  const out: number[] = []
  for (let y = BIRTH_YEAR_FROM; y <= BIRTH_YEAR_TO; y++) {
    if ((((y - 4) % 12) + 12) % 12 === idx) out.push(y)
  }
  return out
}

function yearsList(animal: ZodiacAnimal): string {
  const ys = birthYearsOf(animal)
  return ys.length > 1 ? `${ys.slice(0, -1).join(', ')} or ${ys[ys.length - 1]}` : ys.join('')
}

/** "is this me?" 한 줄 — 출생 연도 + 입춘 경계 (1월·2월 초 생일은 전년 띠). */
function birthYearsLine(animal: ZodiacAnimal): string {
  return `${animalNameEn(animal)}-year people: born ${yearsList(animal)} (a January or early-February birthday counts as the year before)`
}

/* ===================== 관계 문구 (해 × 내 띠) ===================== */

// "올해 vs 내 띠" 로만 — 두 동물을 짝(pair·pairing·duo)으로 묶는 말을 쓰지 않는다. 영어 쉬운 말만:
// 로마자 용어(chung·samhap…)는 RELATION_TERM_EN 으로 따로, 브리프에 "optional Saju term" 으로만 간다.
const RELATION_SHORT_EN: Record<DailyRelation, string> = {
  chung: 'a direct clash with your sign',
  xing: 'friction with your sign',
  hai: 'quiet friction with your sign',
  pa: 'a breaking relation with your sign',
  yukhap: 'six harmony with your sign',
  samhap: 'three harmony with your sign',
  same: 'the same animal as your sign: your own year',
  'seng-in': 'the year feeds your sign',
  'seng-out': 'your sign feeds the year',
  'geuk-in': 'the year presses on your sign',
  'geuk-out': 'your sign holds the year in check',
  bihwa: 'the same element as your sign',
}

/** 이름 붙은 관계 6가지의 로마자 용어 — 글에 한 번 쓸 수도, 안 쓸 수도 있다(처음 보는 사람용). */
const RELATION_TERM_EN: Partial<Record<DailyRelation, string>> = {
  chung: 'chung',
  xing: 'hyeong',
  hai: 'hae',
  pa: 'pa',
  yukhap: 'yukhap',
  samhap: 'samhap',
}

/** " (optional Saju term: hae)" — 이름 없는 관계(생·극·같은 기운)는 빈 문자열. */
function optionalTermEn(relation: DailyRelation): string {
  const term = RELATION_TERM_EN[relation]
  return term ? ` (optional Saju term: ${term})` : ''
}

/** 해 등급 → 1년짜리 말 (하루 라벨 Excellent·Caution 을 1년에 쓰지 않는다 — 약속·불운으로 읽힌다). */
const YEAR_TONE_EN: Record<number, string> = {
  5: 'a year that works with you',
  4: 'a supportive year',
  3: 'a steady year',
  2: 'a year that asks for patience',
  1: 'a year of change: plans get reshuffled, so leave room to adjust',
}

export function yearToneEn(grade: number): string {
  return YEAR_TONE_EN[Math.min(5, Math.max(1, Math.round(grade)))]
}

/** 연지 未 × 띠 — 쉬운 말 한 줄 (처음 보는 사람용, 희망을 남긴다). */
function relationPlainEn(
  relation: DailyRelation,
  animal: ZodiacAnimal,
  yearBranch: string
): string {
  const yearEl = ELEMENT_NAME[BRANCH_TO_ELEMENT_EN[yearBranch]] ?? ''
  const el = ELEMENT_NAME[BRANCH_TO_ELEMENT_EN[animal.branch]] ?? ''
  switch (relation) {
    case 'chung':
      return 'the Goat sits opposite your animal on the zodiac wheel: a year of movement, so finish old business first and keep plans flexible'
    case 'xing':
      return 'small snags with rules and paperwork: clear agreements in writing keep the year smooth'
    case 'hai':
      return 'misunderstandings can creep in quietly: say important things plainly and directly'
    case 'pa':
      return 'some plans crack and need repair: a good year to fix things properly instead of patching them'
    case 'yukhap':
      return 'the year pulls in the same direction you do: help and good timing come easier, especially through people'
    case 'samhap':
      return "you are part of the year's team: shared plans and group efforts go further"
    case 'same':
      return 'your own animal year: your strengths and your stubborn streak both run louder, so get one outside opinion before big calls'
    case 'seng-in':
      return `the year's ${yearEl} feeds your ${el}: support and resources flow toward you, so accept help well`
    case 'seng-out':
      return `your ${el} feeds the year's ${yearEl}: you give more than you get, so pace yourself`
    case 'geuk-in':
      return `the year's ${yearEl} presses on your ${el}: pressure to tighten routines, and a size you can carry`
    case 'geuk-out':
      return `your ${el} holds the year's ${yearEl} in check: you set the terms this year`
    case 'bihwa':
      return `your ${el} matches the year's ${yearEl}: steady, familiar ground`
  }
}

/** 연간(丁, 음의 불) × 띠 오행 — stem 면의 한 줄. 한자·"heavenly stem" 없이 쉬운 말로. */
function stemLineEn(yearStem: string, animal: ZodiacAnimal): string {
  const stemEl = STEM_TO_ELEMENT_EN[yearStem] as keyof typeof GENERATES
  const el = BRANCH_TO_ELEMENT_EN[animal.branch] as keyof typeof GENERATES
  const yinYang = STEMS.find((s) => s.name === yearStem)?.yin_yang === '음' ? 'yin' : 'yang'
  const stemName = ELEMENT_NAME[stemEl]
  const elName = ELEMENT_NAME[el]
  const head = `2027's Fire is ${yinYang} ${stemName}${stemEl === 'fire' && yinYang === 'yin' ? ', the steady flame of a candle rather than a wildfire' : ''}`
  let rel: string
  if (stemEl === el) {
    rel = `${stemName} meets your ${elName}: more drive and more heat, so pace it`
  } else if (GENERATES[stemEl] === el) {
    rel = `${stemName} feeds your ${elName}: the year backs slow, steady building`
  } else if (GENERATES[el] === stemEl) {
    rel = `your ${elName} feeds the year's ${stemName}: your ideas fuel other people's plans, so keep some for yourself`
  } else if (CONTROLS[stemEl] === el) {
    rel = `the year's ${stemName} works on your ${elName}: pressure that sharpens your skills`
  } else {
    rel = `your ${elName} cools the year's ${stemName}: you stay level-headed while others rush`
  }
  return `${head}; ${rel}`
}

export interface YearRelation {
  animal: ZodiacAnimal
  relation: DailyRelation
  grade: number
  /** 해 전용 말 (YEAR_TONE_EN) */
  toneEn: string
}

/** 2027 연지(未) × 12띠 — 엔진 관계·등급. */
export function yearRelations(): YearRelation[] {
  const yearBranch = seriesYearFacts().pillar.branch
  return ZODIAC_ANIMALS.map((animal) => {
    const relation = relationForDay(yearBranch, animal.branch)
    const grade = relationGrade(relation)
    return { animal, relation, grade, toneEn: yearToneEn(grade) }
  })
}

/* ===================== 소재 ===================== */

/** 월요일 12띠 한눈에 캐러셀 구조 — 상세 4장 × 띠 3개 (visuals.ts 가 쓴다). */
export const SERIES_ALL_ANIMALS_CAROUSEL =
  'exactly 4 detail slides, each covering 3 birth-year animals in wheel order (Rat, Ox, Tiger / Rabbit, Dragon, Snake / Horse, Goat, Monkey / Rooster, Dog, Pig) with each animal\'s best day from the details, one short line per animal; the cover says it is this week\'s best day for every animal. Name each day by its weekday and date: never write "today", even for an animal whose best day is the first day.'

/** y2027 동물 날의 면 — 같은 띠가 돌아올 때마다 다른 사실로 연다. */
export type SeriesFacet = 'branch' | 'stem' | 'years'
const FACETS: readonly SeriesFacet[] = ['branch', 'stem', 'years']
/**
 * 띠(子..亥)별 면 오프셋 — facet = (회차 + 오프셋) % 3. 연속한 날, 같은 오행 띠(丑辰未戌 ·
 * 寅卯 · 巳午 · 申酉 · 亥子), 같은 관계 띠(卯亥 삼합 · 申酉 생)가 7일 안에 같은 면을 받지 않게
 * 손으로 고른 표 (테스트가 지킨다).
 */
export const FACET_OFFSETS: readonly number[] = [0, 1, 2, 0, 2, 0, 1, 0, 1, 2, 1, 2]

export interface SeriesTopic {
  series: SocialSeries
  /** 동물 엔진 slug 또는 'all' (12띠 한눈에 / 고정 소재). */
  slug: string
  subject: Subject
  /** 콘텐츠 각도 한 줄 — 카테고리 각도 대신 브리프에 들어간다. */
  angleEn: string
  /** 비주얼(캐러셀) 구조 힌트 — 12띠 한눈에일 때만. */
  carouselHint?: string
  /** y2027 동물 날의 면. */
  facet?: SeriesFacet
}

const NO_PROMISES =
  'Keep it hopeful and practical: no promises about money, jobs, health, love or luck, no warnings about travel, driving or safety, and never call a date or a holiday unlucky.'
const NO_PAIRS =
  'Never compare two animals with each other, never say which animals match, suit or clash with each other, never use the words compatible, soulmate, match, pair or duo.'
// 2026-12 검증 리뷰: y2027 도 week12 처럼 — 한자 없이, 관계 용어는 선택(글 하나에 한 번까지).
const OWN_WORDS =
  'Use the dates and birth years in the details exactly but write the sentences yourself in plain words, for someone who has never heard of Saju; do not paste the detail lines. An "optional Saju term" in the details may be named once in the whole post, or left out: use at most one romanized term in the whole post (Ipchun counts as one) and say what it means in plain words.'
// 다음 7일 — 요일·날짜·쉬운 이유만 지킨다. 관계 용어(samhap 등)는 선택: 처음 보는 사람에게 너무
// 빽빽하고, 그날의 띠와 묶으면 띠 궁합처럼 읽힌다.
const WEEK_OWN_WORDS =
  'Use the weekdays and dates in the details exactly and say each reason in your own plain words; do not paste the detail lines. An "optional Saju term" in the details may be named once in the whole post, or left out: use at most one romanized term in the whole post (Ipchun counts as one) and say what it means in plain words.'
const LINK_TRUTH =
  'The YouTube link opens a free daily reading for this animal, not a 2027 forecast or a week view: never promise more than that at the link.'
// y2027 (띠 날 · 입춘 · 설) — CTA 가 /2027 무료 미리보기라 그만큼만 약속한다(띠 운세 페이지가 아니다).
const LINK_TRUTH_Y2027 =
  "The YouTube link opens a free 2027 preview made from the reader's own birth date (when their Korean new year starts in their time zone, and their first key weeks), not a forecast for this animal: never promise more than that at the link, and never mention a price."
// 12띠 한눈에·입춘·설 — CTA 가 /fortune (오늘의 12띠 하루 운세 목록)이라 그만큼만 약속한다.
const LINK_TRUTH_ALL =
  'The YouTube link opens free daily readings for all 12 animals, not a week view or a 2027 forecast: never promise more than that at the link.'

const yearFrameEn = (linkTruth: string): string =>
  [
    'Series "2027 Fire Goat year, for your birth-year animal". Frame it ONLY as the 2027 year vs the reader\'s own birth-year animal: what the Goat year brings to people born in this animal\'s years.',
    'Name the birth years early so a reader knows in one second whether this is about them.',
    'Say "Goat"; mention that some calendars say Sheep only when the details do.',
    OWN_WORDS,
    NO_PROMISES,
    NO_PAIRS,
    linkTruth,
  ].join(' ')
const YEAR_FRAME_EN = yearFrameEn(LINK_TRUTH_Y2027)
/** 판매 플래그가 꺼져 링크가 /fortune/<동물> 일 때(예전 글 틀). */
const YEAR_FRAME_EN_FORTUNE = yearFrameEn(LINK_TRUTH)
// 다음 7일 글의 "today" 규칙 — 디테일은 앞날이다. 첫날이 공휴일이면(디테일의 "The week starts on
// a holiday" 줄) 그 공휴일 인사 문장에서만 "today" 를 쓸 수 있다(심사 weekAheadMisusesToday 와 같은 규칙).
const WEEK_TODAY_RULE_EN =
  'The details describe the days ahead: name each by its weekday and date and never write "today" about them. Only when the details say the week starts on a holiday may "today" appear, and only in the sentence that greets that holiday.'
const WEEK_FRAME_EN = [
  'Series "Week ahead for your birth-year animal". Frame it as the coming 7 days for people born in this animal\'s years (name the birth years early).',
  'Name the best day and, only if the details give one, the careful day, each with its weekday, plus one plain everyday action for each.',
  WEEK_TODAY_RULE_EN,
  'A careful day is a day to keep plans simple, never bad luck, and never about breakups, travel, driving or safety.',
  WEEK_OWN_WORDS,
  NO_PROMISES,
  NO_PAIRS,
  LINK_TRUTH,
].join(' ')
// 양띠 주간 글 — YouTube 링크(/fortune/sheep)의 페이지 제목이 "Sheep Daily Fortune" 이라 이름을 한 번
// 이어 줄 수 있다(심사 sheep_not_in_subject 가 이 말만 받는다).
const GOAT_SHEEP_BRIDGE_EN =
  'The free daily reading page for this animal is titled Sheep: you may add "(also called Sheep)" once after "Goat"; otherwise say Goat only.'
const ALL_WEEK_FRAME_EN = [
  'Series "This week\'s best day for each of the 12 animals". A quick-scan list of all 12 birth-year animals with their best day from the details (weekday + date + the short reason) so every reader finds their own line.',
  WEEK_TODAY_RULE_EN,
  NO_PROMISES,
  NO_PAIRS,
  LINK_TRUTH_ALL,
].join(' ')
const ipchunFrameEn = (linkTruth: string): string =>
  [
    'Series "2027 Fire Goat year". One clear, plain explainer of Ipchun for someone who has never heard of Saju: what it is, when it happens (give both Eastern and Pacific time), why a January or early-February birthday belongs to the year before, and which birth-year animals the year works with or asks for patience, from the details.',
    'On Instagram up to 5 short sentences is fine for this explainer.',
    NO_PROMISES,
    NO_PAIRS,
    linkTruth,
  ].join(' ')
const lnyFrameEn = (linkTruth: string): string =>
  [
    'Series "2027 Fire Goat year". A warm, plain explainer of Lunar New Year 2027 for US readers: the date in the details, why Korea celebrates Seollal a day later this year (from the details), and that Korean astrology already started the Goat year at Ipchun.',
    'Celebratory, no predictions. On Instagram up to 5 short sentences is fine.',
    NO_PROMISES,
    NO_PAIRS,
    linkTruth,
  ].join(' ')
const IPCHUN_FRAME_EN = ipchunFrameEn(LINK_TRUTH_Y2027)
const LNY_FRAME_EN = lnyFrameEn(LINK_TRUTH_Y2027)
// 판매 플래그가 꺼져 링크가 /fortune(12띠 목록)일 때(예전 글 틀).
const IPCHUN_FRAME_EN_FORTUNE = ipchunFrameEn(LINK_TRUTH_ALL)
const LNY_FRAME_EN_FORTUNE = lnyFrameEn(LINK_TRUTH_ALL)

/** 카운트다운 한 줄 (입춘 + 미국 음력 설). */
function countdownLine(date: string): string {
  const f = seriesYearFacts()
  const toIpchun = daysBetween(date, f.ipchunEtDate)
  const lny = dayLabel(f.lunarNewYear)
  const ipchun =
    toIpchun > 1
      ? `Ipchun (start of spring, the Saju new year) begins the Goat year ${f.ipchunEtLabel}, ${toIpchun} days away`
      : toIpchun === 1
        ? `Ipchun (the Saju new year) begins the Goat year tomorrow, ${f.ipchunEtLabel}`
        : toIpchun === 0
          ? `Ipchun (the Saju new year) begins the Goat year tonight, ${f.ipchunEtLabel}`
          : `the Goat year began at Ipchun, ${f.ipchunEtLabel}`
  const toLny = daysBetween(date, f.lunarNewYear)
  return `${ipchun}; Lunar New Year: ${lny}${toLny > 0 ? ` (${toLny} day${toLny === 1 ? '' : 's'} away)` : ''}`
}

/** '2027 is the Fire Goat year' — 한자(丁未)·"year pillar" 없이. */
function yearPillarLine(withSheep: boolean): string {
  return `2027 is the Fire Goat year${withSheep ? ', called the Sheep on some calendars' : ''}`
}

/** y2027 동물 날 (Y2027_START 부터 날짜 순 index). */
function y2027AnimalTopic(date: string, dayIndex: number): SeriesTopic {
  const idx = ((dayIndex % 12) + 12) % 12
  const animal = ZODIAC_ANIMALS[idx]
  const round = Math.floor(dayIndex / 12)
  const facet = FACETS[(round + FACET_OFFSETS[idx]) % FACETS.length]
  const facts = seriesYearFacts()
  const yearBranch = facts.pillar.branch
  const relation = relationForDay(yearBranch, animal.branch)
  const tone = yearToneEn(relationGrade(relation))
  const name = animalNameEn(animal)
  const isGoat = animal.slug === 'sheep'
  const short = RELATION_SHORT_EN[relation]
  const term = optionalTermEn(relation)
  const relationLine = `The 2027 Goat year vs your ${name} sign: ${short}`
  const plain = relationPlainEn(relation, animal, yearBranch)
  const toneLine = `Year tone for ${name}-year people: ${tone}`
  let nameEn: string
  let lines: string[]
  if (facet === 'stem') {
    nameEn = `2027's Fire for ${name}-year people`
    lines = [
      stemLineEn(facts.pillar.stem, animal),
      birthYearsLine(animal),
      `${relationLine}; ${plain}${term}`,
      toneLine,
      countdownLine(date),
      yearPillarLine(isGoat),
    ]
  } else if (facet === 'years') {
    nameEn = `Born in a ${name} year? Your 2027 Goat year`
    lines = [
      birthYearsLine(animal),
      'Korean astrology (Saju) starts each year at Ipchun, around Feb 4, not on Jan 1, so the animal for a January or early-February birthday is the one from the year before',
      `${toneLine} (the Goat year vs your sign: ${short.replace(/ with your sign$/, '')})${term}`,
      countdownLine(date),
      yearPillarLine(isGoat),
    ]
  } else {
    nameEn = `2027 Fire Goat year for ${name}-year people`
    lines = [
      yearPillarLine(isGoat),
      `${relationLine}${term}`,
      plain,
      toneLine,
      birthYearsLine(animal),
      countdownLine(date),
    ]
  }
  const preview = y2027PreviewLinkOn()
  return {
    series: 'y2027',
    slug: animal.slug,
    angleEn: preview ? YEAR_FRAME_EN : YEAR_FRAME_EN_FORTUNE,
    facet,
    subject: {
      nameKo: `2027 정미년 × ${animal.ko}`,
      nameEn,
      keywordsKo: [
        `2027 세운 ${facts.pillar.stem}${facts.pillar.branch}`,
        `${animal.ko} ${animal.branch} × 연지 ${yearBranch}: ${RELATION_SHORT_EN[relation]}`,
      ],
      keywordsEn: lines,
      glyph: animal.branch,
      ctaPath: preview ? Y2027_CTA_PATH : `/fortune/${animal.slug}`,
      tagsEn: [animalTagEn(animal), '#lunarnewyear'],
    },
  }
}

/** 입춘 설명 글의 묶음 줄 — 처음 보는 사람용이라 로마자 용어 없이 쉬운 말만. */
function groupLine(label: string, rows: YearRelation[]): string {
  return `${label}: ${rows.map((r) => `${animalNameEn(r.animal)} (${RELATION_SHORT_EN[r.relation].replace(/ with your sign$/, '')})`).join(', ')}`
}

function ipchunTopic(): SeriesTopic {
  const facts = seriesYearFacts()
  const rel = yearRelations()
  const warm = rel.filter((r) => r.grade >= 4)
  const patience = rel.filter((r) => r.grade <= 2)
  const preview = y2027PreviewLinkOn()
  return {
    series: 'y2027',
    slug: 'all',
    angleEn: preview ? IPCHUN_FRAME_EN : IPCHUN_FRAME_EN_FORTUNE,
    subject: {
      nameKo: '입춘 — 정미년 시작',
      nameEn: `The Fire Goat year starts tonight, ${facts.ipchunEtLabel.split(', ').slice(1).join(', ')}`,
      keywordsKo: [`2027 세운 ${facts.pillar.stem}${facts.pillar.branch}`],
      keywordsEn: [
        yearPillarLine(true),
        countdownLine(facts.ipchunEtDate),
        'Saju counts years from Ipchun, not Jan 1: a birthday before Ipchun in your own birth year (Feb 3-5, depending on the year) belongs to the previous animal',
        groupLine('The year works with', warm),
        groupLine('The year asks for patience from', patience),
      ],
      glyph: facts.pillar.branch,
      ctaPath: preview ? Y2027_CTA_PATH : '/fortune',
      tagsEn: ['#yearofthegoat', '#lunarnewyear'],
    },
  }
}

function lunarNewYearTopic(): SeriesTopic {
  const facts = seriesYearFacts()
  const goat = ZODIAC_ANIMALS.find((a) => a.slug === 'sheep') as ZodiacAnimal
  const lines = [
    `Lunar New Year: ${dayLabel(facts.lunarNewYear)}, 2027, the start of the Year of the Goat (the Sheep on some calendars)`,
  ]
  if (facts.seollal !== facts.lunarNewYear) {
    lines.push(
      `In Korea, Seollal (Korean Lunar New Year) is ${dayLabel(facts.seollal)}, a day later: the new moon lands just before midnight in Beijing and just after midnight in Seoul`
    )
  }
  lines.push(
    `Korean astrology (Saju) already started the Goat year at Ipchun, ${facts.ipchunEtLabel}`,
    `Goat-year people: born ${yearsList(goat)}, entering their own animal year`,
    '2027 in Korean astrology: yin Fire over Earth, the Fire Goat'
  )
  const preview = y2027PreviewLinkOn()
  return {
    series: 'y2027',
    slug: 'all',
    angleEn: preview ? LNY_FRAME_EN : LNY_FRAME_EN_FORTUNE,
    subject: {
      nameKo: '음력 설 — 정미년',
      nameEn: 'Lunar New Year 2027: the Year of the Goat',
      keywordsKo: [`2027 세운 ${facts.pillar.stem}${facts.pillar.branch}`],
      keywordsEn: lines,
      glyph: facts.pillar.branch,
      ctaPath: preview ? Y2027_CTA_PATH : '/fortune',
      tagsEn: ['#yearofthegoat', '#lunarnewyear'],
    },
  }
}

interface WeekDay {
  date: string
  fortune: ZodiacDailyFortune
}

/** 띠의 다음 7일 (소셜 하루 date 부터) — 그 달력일의 일진(KST 정오, zodiacSubject 와 같은 기준). */
function weekFor(animal: ZodiacAnimal, date: string): WeekDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(date, i)
    return { date: d, fortune: computeZodiacDaily(animal, new Date(`${d}T12:00:00+09:00`)) }
  })
}

/**
 * 가장 좋은 날 + 조심할 날. 조심할 날은 공휴일(holidayNameEn — 미국 공휴일 + 한국 설날)이 아닌 날 중 가장 낮은 등급 — 그 등급이
 * 좋은 날보다 낮을 때만 (아니면 null: "조심할 날" 을 만들어내지 않는다).
 */
export function bestAndCareful(week: WeekDay[]): { best: WeekDay; careful: WeekDay | null } {
  let best = week[0]
  for (const w of week) if (w.fortune.grade > best.fortune.grade) best = w
  let careful: WeekDay | null = null
  for (const w of week) {
    if (holidayNameEn(w.date)) continue
    if (!careful || w.fortune.grade < careful.fortune.grade) careful = w
  }
  if (careful && careful.fortune.grade >= best.fortune.grade) careful = null
  return { best, careful }
}

// 미래의 그 *날* 기준 관계 용어 — 이름이 붙은 6가지만, 브리프에서 "optional Saju term" 으로.
// 나머지 관계(같은 기운·생·극)는 쉬운 뜻이 곧 설명이라 용어를 따로 주지 않는다.
const DAY_RELATION_TERM_EN: Partial<Record<DailyRelation, string>> = {
  chung: 'a direct clash, chung',
  xing: 'friction, hyeong',
  hai: 'quiet friction, hae',
  pa: 'a breaking day, pa',
  yukhap: 'six harmony, yukhap',
  samhap: 'three harmony, samhap',
}

/**
 * 관계의 쉬운 뜻 — 4가지 표현. 좋은 날은 (index % 3), 조심할 날은 (index % 4) 로 골라서, 7일 안의
 * 두 글이 같은 관계를 받아도 두 줄이 다 같아지지 않는다(12일에 한 번만 겹친다). "today"·이동·
 * 운전·이별·돈 약속 없음.
 */
const DAY_RELATION_PLAIN_EN: Record<DailyRelation, readonly [string, string, string, string]> = {
  yukhap: [
    'asks, talks and teamwork land well',
    'a good day for the favor or the talk you have been putting off',
    'people are easy to work with, good for meetings and making up',
    'cooperation comes easily, so line up the conversations that matter',
  ],
  samhap: [
    'shared efforts go further',
    'group plans and joint projects get extra lift',
    'a day to team up instead of going solo',
    'momentum builds when you work with others',
  ],
  'seng-in': [
    'energy comes easy and help shows up',
    'you are on the receiving end, so accept offers and support',
    'learning and feedback sink in well',
    'a lighter day where things roll without forcing',
  ],
  same: [
    'your usual way works best',
    'stick with what you know works',
    'good for finishing, not for starting over',
    'your strengths run loud, so check one decision with someone',
  ],
  'seng-out': [
    'generous but tiring, so cap the favors',
    'good for teaching and sharing, with an hour kept for yourself',
    'your time drifts to other people, so set a limit early',
    'giving feels good, but keep some energy back',
  ],
  'geuk-out': [
    'a good day to decide and ask clearly',
    'you have the upper hand, so name what you want',
    'good for negotiating, with a gentle tone',
    'clear decisions hold up well',
  ],
  bihwa: [
    'an even, ordinary day',
    'routine wins and small tasks add up',
    'steady ground, good for catching up',
    'nothing pushes or blocks, so keep the basics going',
  ],
  chung: [
    'keep plans simple and flexible',
    'finish old business rather than start big things',
    'small disagreements can grow, so let one comeback go',
    'leave room in the schedule and skip big decisions',
  ],
  xing: [
    'double-check details and agreements',
    'rules and paperwork are where snags show up',
    'be precise with times, numbers and promises',
    'put agreements in writing',
  ],
  hai: [
    'say important things directly',
    'skip the gossip and talk to people firsthand',
    'good intentions can be misread, so ask before helping',
    'let small irritations sleep a night',
  ],
  pa: [
    'keep a plan B',
    'schedules crack easily, so pad them',
    'fix the root of a problem instead of patching it',
    'expect small changes of plan and roll with them',
  ],
  'geuk-in': [
    'do fewer things, well',
    'pick the three things that truly must happen',
    'demands pile up, but they are a size you can carry',
    'pace yourself and judge the day later',
  ],
}

/**
 * 다음 7일의 한 날 — 'Best day: Wed Feb 10, a Metal day: shared efforts go further (optional
 * Saju term: three harmony, samhap)'. 그날의 띠 이름·한자는 넣지 않는다: 띠 글에 다른 띠의 날을
 * 이름 붙이면 두 띠를 짝짓는 궁합처럼 읽힌다. 날짜 뒤의 쉼표는 심사의 "today" 검사가 읽는다.
 */
function weekDayLine(label: 'Best day' | 'Careful day', day: WeekDay, variant: number): string {
  const { relation } = day.fortune
  const plain = DAY_RELATION_PLAIN_EN[relation]
  const reason = plain[((variant % plain.length) + plain.length) % plain.length]
  const element = dayElementEn(day.fortune.dayGanzhi.hanja)
  const term = DAY_RELATION_TERM_EN[relation]
  return `${label}: ${dayLabel(day.date)}, ${element ? `${element}: ` : ''}${reason}${term ? ` (optional Saju term: ${term})` : ''}`
}

const SHORT_DAY_WORD: Record<DailyRelation, string> = {
  chung: 'clash',
  xing: 'friction',
  hai: 'quiet friction',
  pa: 'breaking',
  yukhap: 'six harmony',
  samhap: 'three harmony',
  same: 'your own sign',
  'seng-in': 'feeds your sign',
  'seng-out': 'you give',
  'geuk-in': 'pressure',
  'geuk-out': 'upper hand',
  bihwa: 'even',
}

/** '庚午' → 'a Metal day' (천간 오행만; 모르면 null). */
function dayElementEn(hanja: string): string | null {
  const el = ELEMENT_NAME[STEM_TO_ELEMENT_EN[hanja.slice(0, 1)]]
  if (!el) return null
  return `${/^[AEIOU]/.test(el) ? 'an' : 'a'} ${el} day`
}

/** 글이 나가는 첫날이 공휴일이면 'The week starts on a holiday: Thu Dec 24 is Christmas Eve', 아니면 null. */
function holidayStartLine(date: string): string | null {
  const name = holidayNameEn(date)
  return name ? `${WEEK_HOLIDAY_START_PREFIX}${dayLabel(date)} is ${name}` : null
}

function week12AnimalTopic(date: string, animal: ZodiacAnimal): SeriesTopic {
  const week = weekFor(animal, date)
  const { best, careful } = bestAndCareful(week)
  const name = animalNameEn(animal)
  const range = rangeLabel(date, addDays(date, 6))
  const index = daysBetween(WEEK12_WARMUP_START, date)
  const keywordsEn = [birthYearsLine(animal), weekDayLine('Best day', best, index % 3)]
  if (careful) {
    keywordsEn.push(weekDayLine('Careful day', careful, index % 4))
  } else {
    keywordsEn.push('No careful day to flag this week')
  }
  const holiday = holidayStartLine(date)
  if (holiday) keywordsEn.push(holiday)
  return {
    series: 'week12',
    slug: animal.slug,
    angleEn: animal.slug === 'sheep' ? `${WEEK_FRAME_EN} ${GOAT_SHEEP_BRIDGE_EN}` : WEEK_FRAME_EN,
    subject: {
      nameKo: `${animal.ko} 다음 7일`,
      nameEn: `Week ahead for ${name}-year people (${range})`,
      keywordsKo: [`${animal.ko} ${range}`],
      keywordsEn,
      glyph: animal.branch,
      ctaPath: `/fortune/${animal.slug}`,
      tagsEn: [animalTagEn(animal)],
    },
  }
}

function week12AllTopic(date: string): SeriesTopic {
  const range = rangeLabel(date, addDays(date, 6))
  const bests = ZODIAC_ANIMALS.map((animal) => ({
    animal,
    best: bestAndCareful(weekFor(animal, date)).best,
  }))
  // 3띠씩 4줄 — 캐러셀 4장(장마다 3띠)과 같은 묶음. 브리프 디테일은 앞 6줄만 가므로 공휴일 줄
  // 자리도 남는다.
  const lines: string[] = []
  for (let i = 0; i < bests.length; i += 3) {
    lines.push(
      bests
        .slice(i, i + 3)
        .map(
          (b) =>
            `${animalNameEn(b.animal)}: ${dayLabel(b.best.date)} (${SHORT_DAY_WORD[b.best.fortune.relation]})`
        )
        .join(' · ')
    )
  }
  const holiday = holidayStartLine(date)
  if (holiday) lines.push(holiday)
  return {
    series: 'week12',
    slug: 'all',
    angleEn: ALL_WEEK_FRAME_EN,
    subject: {
      nameKo: `이번 주 띠별 최고의 날 (${range})`,
      nameEn: `This week's best day for each of the 12 animals (${range})`,
      keywordsKo: [`12띠 ${range}`],
      keywordsEn: lines,
      glyph: '週',
      ctaPath: '/fortune',
      tagsEn: ['#chinesezodiac'],
    },
    carouselHint: SERIES_ALL_ANIMALS_CAROUSEL,
  }
}

/** y2027 동물 날의 띠 slug (입춘·설 고정 소재 날은 null). */
function y2027AnimalSlug(date: string): string | null {
  const facts = seriesYearFacts()
  if (date === facts.ipchunEtDate || date === facts.lunarNewYear) return null
  const i = daysBetween(Y2027_START, date)
  return ZODIAC_ANIMALS[((i % 12) + 12) % 12].slug
}

let cachedWeek12Offset: number | null = null

/**
 * y2027 뒤 week12 의 띠 순환 오프셋 — 띠 = ZODIAC_ANIMALS[(JDN + 오프셋) % 12]. y2027 마지막
 * SIMILAR_DAYS(7)일의 동물 날에 나온 띠가 반복 방지 창(7일) 안에서 week12 동물 날로 다시 나오지
 * 않는 가장 작은 오프셋(0..11). 날짜 표만으로 정해지는 결정론 값 — 2027 은 2/4 Dragon · 2/5 Snake
 * 뒤라 0(2/7 Dragon)·1(2/7 Snake)이 안 되고 2 (2/7 Horse). 워밍업(12/17~12/25)은 오프셋 없이
 * JDN 그대로다 (그 뒤 y2027 첫 띠와 9일 떨어진다).
 */
export function week12CycleOffset(): number {
  if (cachedWeek12Offset !== null) return cachedWeek12Offset
  const start = addDays(y2027End(), 1)
  const before: Array<{ date: string; slug: string }> = []
  for (let i = 1; i <= SIMILAR_DAYS; i++) {
    const d = addDays(start, -i)
    const slug = activeSeries(d) === 'y2027' ? y2027AnimalSlug(d) : null
    if (slug) before.push({ date: d, slug })
  }
  let offset = 0
  for (let k = 0; k < 12; k++) {
    let clash = false
    for (let i = 0; i < SIMILAR_DAYS && !clash; i++) {
      const d = addDays(start, i)
      if (isMonday(d)) continue
      const slug = ZODIAC_ANIMALS[(jdnOf(d) + k) % 12].slug
      clash = before.some((b) => b.slug === slug && daysBetween(b.date, d) < SIMILAR_DAYS)
    }
    if (!clash) {
      offset = k
      break
    }
  }
  cachedWeek12Offset = offset
  return offset
}

/** week12 동물 날의 띠 — 워밍업은 JDN 그대로, y2027 뒤는 week12CycleOffset 만큼 민다. */
export function week12AnimalFor(date: string): ZodiacAnimal {
  const offset = date > y2027End() ? week12CycleOffset() : 0
  return ZODIAC_ANIMALS[(jdnOf(date) + offset) % 12]
}

/**
 * 그 소셜 하루의 시리즈 소재 (없으면 null). 순수 — env 는 보지 않는다(호출자가
 * socialSeriesEnabled 로 거른다).
 */
export function seriesTopic(date: string): SeriesTopic | null {
  const series = activeSeries(date)
  if (!series) return null
  if (series === 'y2027') {
    const facts = seriesYearFacts()
    if (date === facts.ipchunEtDate) return ipchunTopic()
    if (date === facts.lunarNewYear) return lunarNewYearTopic()
    return y2027AnimalTopic(date, daysBetween(Y2027_START, date))
  }
  if (isMonday(date)) return week12AllTopic(date)
  return week12AnimalTopic(date, week12AnimalFor(date))
}

/**
 * 그 날의 두 번째 시리즈 (없으면 null). y2027 창(12/26~2/6) 안의 월요일엔 week12 "12띠 한눈에"
 * 목록이 y2027 글과 함께 계속 나간다 — 창 밖 월요일(12/21 · 2/8 …)은 week12 가 원래 시리즈라
 * 두 번째가 없다. 창 안 월요일 6번: 12/28 · 1/4 · 1/11 · 1/18 · 1/25 · 2/1. 순수 — env 는 보지 않는다.
 */
export function extraSeriesFor(date: string): SocialSeries | null {
  return activeSeries(date) === 'y2027' && isMonday(date) ? 'week12' : null
}

/** 그 날 열리는 시리즈들 — 원래 시리즈가 먼저, 두 번째(extraSeriesFor)가 뒤. */
export function seriesForDay(date: string): SocialSeries[] {
  const main = activeSeries(date)
  if (!main) return []
  const extra = extraSeriesFor(date)
  return extra ? [main, extra] : [main]
}

/**
 * 12띠 한눈에 목록 초안인가 — week12 'all' (월요일 글). seriesSlug 가 없는 week12 초안도 목록으로 본다
 * (stories.ts "THIS WEEK" 스토리와 같은 규칙).
 */
export function isAllAnimalListDraft(d: { series?: SocialSeries; seriesSlug?: string }): boolean {
  return d.series === 'week12' && (d.seriesSlug ?? 'all') === 'all'
}

/**
 * IG 피드에서 시리즈 초안의 자리 — 0 = 12띠 목록(월요일 캐러셀, 성장 계획 §7), 1 = 다른 시리즈(y2027 ·
 * 띠별 week12), 2 = 시리즈 아님. y2027 창 월요일엔 시리즈 초안이 둘이라(extraSeriesFor) judge 점수와
 * 무관하게 목록이 캐러셀(visuals.selectVisualTargets), y2027 은 단일 카드 자리(schedule.pickNextPlatformDraft
 * 의 IG 단일 순서)를 받는다 — 그날 "THIS WEEK" 스토리가 목록을 알린다.
 */
export function igSeriesRank(d: { series?: SocialSeries; seriesSlug?: string }): 0 | 1 | 2 {
  if (!d.series) return 2
  return isAllAnimalListDraft(d) ? 0 : 1
}

/**
 * 그 날 그 시리즈 슬롯의 소재 (그 날 열리지 않는 시리즈면 null). 원래 시리즈는 seriesTopic 그대로,
 * y2027 창 월요일의 week12 슬롯은 12띠 한눈에 목록.
 */
export function seriesTopicFor(date: string, series: SocialSeries): SeriesTopic | null {
  const main = activeSeries(date)
  if (!main) return null
  if (series === main) return seriesTopic(date)
  if (series === extraSeriesFor(date)) return week12AllTopic(date)
  return null
}

/** 설계 문서 이름 — seriesTopic(date)?.subject. */
export function seriesSubject(date: string): Subject | null {
  return seriesTopic(date)?.subject ?? null
}

/** 셀프 링크 utm_campaign — y27_<slug> · wk_<slug>. */
export function seriesCampaign(series: SocialSeries, slug: string): string {
  const s = (slug || 'all').toLowerCase().replace(/[^a-z0-9]/g, '') || 'all'
  return `${series === 'y2027' ? 'y27' : 'wk'}_${s}`
}
