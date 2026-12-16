// src/lib/social/series.ts
//
// 매일 시리즈 슬롯 (하루 13번째 초안) — 소재는 전부 엔진 계산, 문구만 Claude.
//
//   y2027  2026-12-26 ~ 2027-02-07 (설날 포함)  "2027 불 양띠 해 × 내 띠"
//          하루 한 띠씩 12일 주기. 고정 소재 2개: 입춘(사주 새해, 2/3 저녁 8:46 ET)과
//          설날(엔진 한국 음력 1/1 = 2027-02-07). 연지 未 와 띠 지지의 관계는 /fortune 과
//          같은 표(relationForDay)·등급(relationGrade).
//   week12 2027-02-08 부터 (+ 시작 전 2026-12-17 ~ 12-25 워밍업)  "띠별 다음 7일"
//          하루 한 띠씩 JDN 12일 주기, 다음 7일 중 가장 좋은 날·조심할 날(computeZodiacDaily).
//          월요일은 12띠 한눈에(seriesSlug 'all') — IG 캐러셀 "이번 주 띠별 최고의 날".
//
// 틀은 항상 "그 해/그 주 × 내 출생 띠" — 띠끼리의 궁합(어느 띠와 어느 띠가 맞나)은 브랜드 금지
// 주제라 쓰지 않는다(publicTextRules 의 zodiac_animal_compat 가 걸러낸다).
// 순수 모듈: date(YYYY-MM-DD, 소셜 하루 America/New_York)만 받고 시계를 읽지 않는다.
// SOCIAL_SERIES=off 면 슬롯 자체가 생기지 않는다(socialSeriesEnabled).

import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { getSolarTermKST, BRANCH_TO_ELEMENT_EN } from '@/lib/saju/constants'
import { yearPillarOfSajuYear } from '@/lib/saju/datePillars'
import { lunarToSolar } from '@/lib/saju/lunarDate'
import {
  ZODIAC_ANIMALS,
  computeZodiacDaily,
  gradeLabelOf,
  relationForDay,
  relationGrade,
  type DailyRelation,
  type ZodiacAnimal,
  type ZodiacDailyFortune,
} from '@/lib/fortune/zodiacDaily'
import type { Subject } from './generateDrafts'
import type { SocialSeries } from './types'

/** 2027 사주년 (입춘 2027-02-04 KST 부터). */
export const SERIES_YEAR = 2027
export const Y2027_START = '2026-12-26'
/** 워밍업 week12 (배포 직후 ~ y2027 전날). */
export const WEEK12_WARMUP_START = '2026-12-17'

const ET = 'America/New_York'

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
  /** 'Wed Feb 3, 8:46pm ET' */
  ipchunEtLabel: string
  /** 설날 (엔진 한국 음력 1/1 → 양력) */
  seollal: string
}

let cachedFacts: SeriesYearFacts | null = null

/** 2027 해 사실 — 엔진 helper 만 쓴다 (사주년 세운 간지, 입춘 KASI 표, 한국 음력). */
export function seriesYearFacts(): SeriesYearFacts {
  if (cachedFacts) return cachedFacts
  const pillar = yearPillarOfSajuYear(SERIES_YEAR)
  const ipchun = getSolarTermKST(SERIES_YEAR, 2)
  if (!ipchun) throw new Error('series: no Ipchun instant for 2027')
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: ET,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    weekday: 'short',
  }).formatToParts(ipchun)
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const ipchunEtDate = `${get('year')}-${get('month')}-${get('day')}`
  const time = `${get('hour')}:${get('minute')}${get('dayPeriod').toLowerCase()}`
  const lunar = lunarToSolar(SERIES_YEAR, 1, 1)
  if (!lunar.ok) throw new Error('series: no Seollal date for 2027')
  const seollal = `${lunar.solar.year}-${String(lunar.solar.month).padStart(2, '0')}-${String(
    lunar.solar.day
  ).padStart(2, '0')}`
  cachedFacts = {
    pillar,
    ipchunUtc: ipchun.toISOString(),
    ipchunEtDate,
    ipchunEtLabel: `${dayLabel(ipchunEtDate)}, ${time} ET`,
    seollal,
  }
  return cachedFacts
}

/** y2027 마지막 날 = 설날 (엔진). */
export function y2027End(): string {
  return seriesYearFacts().seollal
}

/** 그 소셜 하루의 시리즈 (없으면 null). 순수 — env 는 보지 않는다. */
export function activeSeries(date: string): SocialSeries | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  if (date >= Y2027_START && date <= y2027End()) return 'y2027'
  if (date >= WEEK12_WARMUP_START && date < Y2027_START) return 'week12'
  if (date > y2027End()) return 'week12'
  return null
}

/* ===================== 관계 문구 (해 × 내 띠) ===================== */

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

const RELATION_SHORT_EN: Record<DailyRelation, string> = {
  chung: 'direct clash (chung)',
  xing: 'friction pairing (hyeong)',
  hai: 'quiet-friction pairing (hae)',
  pa: 'breaking pairing (pa)',
  yukhap: 'six-harmony pairing (yukhap)',
  samhap: 'three-harmony pairing (samhap)',
  same: 'same sign: your own year',
  'seng-in': 'the year feeds your sign',
  'seng-out': 'your sign feeds the year',
  'geuk-in': 'the year presses on your sign',
  'geuk-out': 'your sign holds the year in check',
  bihwa: 'same element as the year',
}

/** 연지 未 × 띠 — 쉬운 말 한 줄 (처음 보는 사람용). */
function relationPlainEn(
  relation: DailyRelation,
  animal: ZodiacAnimal,
  yearBranch: string
): string {
  const yearEl = ELEMENT_NAME[BRANCH_TO_ELEMENT_EN[yearBranch]] ?? ''
  const el = ELEMENT_NAME[BRANCH_TO_ELEMENT_EN[animal.branch]] ?? ''
  const name = animalNameEn(animal)
  switch (relation) {
    case 'chung':
      return `the Goat sits directly opposite the ${name} on the zodiac wheel, so plans get tested and changes come faster`
    case 'xing':
      return `a friction pairing: small rule-bending situations ask for patience and clear agreements`
    case 'hai':
      return `a quiet-friction pairing: misunderstandings creep in quietly, so say things plainly`
    case 'pa':
      return `a breaking pairing: some plans crack and need repair`
    case 'yukhap':
      return `a six-harmony pairing: the year and the ${name} pull in the same direction`
    case 'samhap':
      return `a three-harmony pairing: the ${name} is part of the Goat year's team`
    case 'same':
      return `the Goat's own year: it doubles the Goat's nature, the good and the stubborn`
    case 'seng-in':
      return `Goat (${yearEl}) feeds ${name} (${el}): support flows toward you`
    case 'seng-out':
      return `${name} (${el}) feeds Goat (${yearEl}): you give more than you get, so pace yourself`
    case 'geuk-in':
      return `Goat (${yearEl}) presses on ${name} (${el}): pressure to tighten routines`
    case 'geuk-out':
      return `${name} (${el}) holds Goat (${yearEl}) in check: you set the terms`
    case 'bihwa':
      return `${name} and Goat are both ${el}: steady, familiar ground`
  }
}

export interface YearRelation {
  animal: ZodiacAnimal
  relation: DailyRelation
  grade: number
  gradeLabelEn: string
}

/** 2027 연지(未) × 12띠 — 엔진 관계·등급. */
export function yearRelations(): YearRelation[] {
  const yearBranch = seriesYearFacts().pillar.branch
  return ZODIAC_ANIMALS.map((animal) => {
    const relation = relationForDay(yearBranch, animal.branch)
    const grade = relationGrade(relation)
    return { animal, relation, grade, gradeLabelEn: gradeLabelOf(grade).en }
  })
}

/* ===================== 소재 ===================== */

/** 월요일 12띠 한눈에 캐러셀 구조 — 상세 4장 × 띠 3개 (visuals.ts 가 쓴다). */
export const SERIES_ALL_ANIMALS_CAROUSEL =
  "exactly 4 detail slides, each covering 3 birth-year animals in wheel order (Rat, Ox, Tiger / Rabbit, Dragon, Snake / Horse, Goat, Monkey / Rooster, Dog, Pig) with each animal's best day from the details, one short line per animal; the cover says it is this week's best day for every animal."

export interface SeriesTopic {
  series: SocialSeries
  /** 동물 엔진 slug 또는 'all' (12띠 한눈에 / 고정 소재). */
  slug: string
  subject: Subject
  /** 콘텐츠 각도 한 줄 — 카테고리 각도 대신 브리프에 들어간다. */
  angleEn: string
  /** 비주얼(캐러셀) 구조 힌트 — 12띠 한눈에일 때만. */
  carouselHint?: string
}

const YEAR_FRAME_EN =
  'Series "2027 Fire Goat year, for your birth-year animal". Frame it ONLY as the year vs the reader\'s own birth-year animal: what the Goat year brings to people born in this animal\'s years, using the relation from the details verbatim and explaining it in plain everyday words. Say "Goat" and mention once that some charts call it Sheep. Never compare two animals with each other, never say which animals match, suit or clash with each other, never use the words compatible, soulmate or match.'
const WEEK_FRAME_EN =
  'Series "Week ahead for your birth-year animal". Frame it as the coming 7 days for people born in this animal\'s years: name the best day and the careful day from the details with their weekday, plus one plain action for each. Never compare two animals with each other or say which animals match or clash with each other.'
const ALL_WEEK_FRAME_EN =
  'Series "This week\'s best day for each of the 12 animals". A quick-scan list of all 12 birth-year animals with their best day from the details (weekday + date) so every reader finds their own line. Never compare animals with each other or say which animals match.'

const FIXED_FRAME_EN =
  'Series "2027 Fire Goat year". One clear, plain explainer of the date in the details for someone who has never heard of Saju: what it is, when it happens in US Eastern time, and which birth-year animals the Goat year treats warmly or asks to take care, from the details. Never say which animals match or clash with each other.'

function countdownLines(date: string): string[] {
  const f = seriesYearFacts()
  const toIpchun = daysBetween(date, f.ipchunEtDate)
  const toSeollal = daysBetween(date, f.seollal)
  const ipchun =
    toIpchun > 1
      ? `Ipchun (start of spring, the Saju new year) begins the Goat year ${f.ipchunEtLabel}: ${toIpchun} days away`
      : toIpchun === 1
        ? `Ipchun (the Saju new year) begins the Goat year tomorrow, ${f.ipchunEtLabel}`
        : toIpchun === 0
          ? `Ipchun (the Saju new year) begins the Goat year tonight, ${f.ipchunEtLabel}`
          : `the Goat year began at Ipchun, ${f.ipchunEtLabel}`
  const seollal =
    toSeollal > 0
      ? `Seollal (Korean Lunar New Year): ${dayLabel(f.seollal)}, ${toSeollal} day${toSeollal === 1 ? '' : 's'} away`
      : `Seollal (Korean Lunar New Year) is today, ${dayLabel(f.seollal)}`
  return [ipchun, seollal]
}

function yearPillarLine(): string {
  const { stem, branch } = seriesYearFacts().pillar
  return `2027 year pillar: Fire Goat (${stem}${branch}), called Sheep in some charts`
}

function y2027AnimalTopic(date: string, animal: ZodiacAnimal): SeriesTopic {
  const facts = seriesYearFacts()
  const yearBranch = facts.pillar.branch
  const relation = relationForDay(yearBranch, animal.branch)
  const grade = relationGrade(relation)
  const name = animalNameEn(animal)
  const [ipchunLine, seollalLine] = countdownLines(date)
  return {
    series: 'y2027',
    slug: animal.slug,
    angleEn: YEAR_FRAME_EN,
    subject: {
      nameKo: `2027 정미년 × ${animal.ko}`,
      nameEn: `2027 Fire Goat year for ${name}-year people`,
      keywordsKo: [
        `2027 세운 ${facts.pillar.stem}${facts.pillar.branch}`,
        `${animal.ko} ${animal.branch} × 연지 ${yearBranch}: ${RELATION_SHORT_EN[relation]}`,
      ],
      keywordsEn: [
        yearPillarLine(),
        `${name} branch ${animal.branch} meets the year branch ${yearBranch}: ${RELATION_SHORT_EN[relation]}`,
        relationPlainEn(relation, animal, yearBranch),
        `Year mood for ${name}-year people: ${gradeLabelOf(grade).en}`,
        ipchunLine,
        seollalLine,
      ],
      glyph: animal.branch,
      ctaPath: `/fortune/${animal.slug}`,
      tagsEn: [animalTagEn(animal), '#lunarnewyear'],
    },
  }
}

function groupLine(label: string, rows: YearRelation[]): string {
  return `${label}: ${rows.map((r) => `${animalNameEn(r.animal)} (${RELATION_SHORT_EN[r.relation]})`).join(', ')}`
}

function y2027FixedTopic(date: string, kind: 'ipchun' | 'seollal'): SeriesTopic {
  const facts = seriesYearFacts()
  const rel = yearRelations()
  const warm = rel.filter((r) => r.grade >= 5)
  const support = rel.filter((r) => r.grade === 4)
  const care = rel.filter((r) => r.grade <= 2)
  const [ipchunLine, seollalLine] = countdownLines(date)
  const nameEn =
    kind === 'ipchun'
      ? `The Fire Goat year starts tonight, ${facts.ipchunEtLabel.split(', ')[1]}`
      : `Seollal: Korean Lunar New Year of the Fire Goat`
  return {
    series: 'y2027',
    slug: 'all',
    angleEn: FIXED_FRAME_EN,
    subject: {
      nameKo: kind === 'ipchun' ? '입춘 — 정미년 시작' : '설날 — 정미년',
      nameEn,
      keywordsKo: [`2027 세운 ${facts.pillar.stem}${facts.pillar.branch}`],
      keywordsEn: [
        yearPillarLine(),
        kind === 'ipchun' ? ipchunLine : seollalLine,
        kind === 'ipchun' ? seollalLine : ipchunLine,
        groupLine('Warmest years', warm),
        groupLine('Support comes in', support),
        groupLine('Take-care years', care),
      ],
      glyph: facts.pillar.branch,
      ctaPath: '/fortune',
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

function bestAndCareful(week: WeekDay[]): { best: WeekDay; careful: WeekDay } {
  let best = week[0]
  let careful = week[0]
  for (const w of week) {
    if (w.fortune.grade > best.fortune.grade) best = w
    if (w.fortune.grade < careful.fortune.grade) careful = w
  }
  return { best, careful }
}

function week12AnimalTopic(date: string, animal: ZodiacAnimal): SeriesTopic {
  const week = weekFor(animal, date)
  const { best, careful } = bestAndCareful(week)
  const name = animalNameEn(animal)
  const range = rangeLabel(date, addDays(date, 6))
  const even = best.fortune.grade === careful.fortune.grade
  return {
    series: 'week12',
    slug: animal.slug,
    angleEn: WEEK_FRAME_EN,
    subject: {
      nameKo: `${animal.ko} 다음 7일`,
      nameEn: `Week ahead for ${name}-year people (${range})`,
      keywordsKo: [`${animal.ko} ${range}`],
      keywordsEn: [
        `${name}-year people, ${range}`,
        `Best day: ${dayLabel(best.date)}, ${best.fortune.dayGanzhi.hanja} day (${best.fortune.gradeLabel.en}): ${best.fortune.message.en}`,
        `Best-day tip: ${best.fortune.advice.en}`,
        even
          ? `No rough day this week: every day reads ${careful.fortune.gradeLabel.en}`
          : `Careful day: ${dayLabel(careful.date)}, ${careful.fortune.dayGanzhi.hanja} day (${careful.fortune.gradeLabel.en}): ${careful.fortune.message.en}`,
        even ? `Keep the routine steady` : `Careful-day tip: ${careful.fortune.advice.en}`,
      ],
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
  const lines: string[] = []
  for (let i = 0; i < bests.length; i += 2) {
    lines.push(
      bests
        .slice(i, i + 2)
        .map((b) => `${animalNameEn(b.animal)}: ${dayLabel(b.best.date)}`)
        .join(' · ')
    )
  }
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

/**
 * 그 소셜 하루의 시리즈 소재 (없으면 null). 순수 — env 는 보지 않는다(호출자가
 * socialSeriesEnabled 로 거른다).
 */
export function seriesTopic(date: string): SeriesTopic | null {
  const series = activeSeries(date)
  if (!series) return null
  if (series === 'y2027') {
    const facts = seriesYearFacts()
    if (date === facts.ipchunEtDate) return y2027FixedTopic(date, 'ipchun')
    if (date === facts.seollal) return y2027FixedTopic(date, 'seollal')
    const idx = (((daysBetween(Y2027_START, date) % 12) + 12) % 12) as number
    return y2027AnimalTopic(date, ZODIAC_ANIMALS[idx])
  }
  if (isMonday(date)) return week12AllTopic(date)
  return week12AnimalTopic(date, ZODIAC_ANIMALS[jdnOf(date) % 12])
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
