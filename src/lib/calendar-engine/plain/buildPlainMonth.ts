/**
 * 쉬운 달력 한 달 — 엔진이 이미 낸 월 티어(assembleTiers.month) + 월 셀 → PlainMonth.
 *
 * 판단은 하나도 새로 하지 않는다. 표시 · 문장만 고른다:
 *  - 하루 표시(kind)는 그날 화해 톤(cell.tone · flavor)에서만(밴드 마크가 아니라 — 엔진 감사 #2).
 *    최고의 날은 엔진 bestDay 가 좋은 톤일 때만.
 *  - 시트 한 줄은 day cross v2(renderDayCross) — 그날 사실만. 그 아래 'Why this mark' 카드와
 *    접힘의 근거는 그날 점수 상위 8(cell.drivers)을 묶은 것(dayEvidence.ts, cal4 plan §1–3).
 *  - Good for / Try not to / Tip 은 deriveDayActionRefs 의 ref 를 plainCalendar 표로.
 *  - 시간 · 달 위상 · 절기 · 식(蝕)은 엔진 값(시진 신호 창 · 정확한 달 위상 순간 · 절입일 ·
 *    식 정점) 그대로, 출생지 존 시각.
 *
 * 문장의 'today' 는 그대로 둔다 — 오늘이 아닌 날은 화면이 tense()(undateText)로 'that day' 로 바꾼다.
 *
 * 순수 함수 — 시계 · 천체력 · DB 를 읽지 않는다(달 위상 · 본명 안정성은 호출부가 계산해 넘긴다).
 * 같은 입력이면 같은 출력. 오늘에 따라 달라지는 말('in 2 days')은 화면이 todayIso 로 붙인다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { DestinyCalendarCell, DestinyMonth } from '@/types/calendar'
import type { CalendarCell } from '../types'
import type { PhaseBoundary } from '../lunations'
import { deriveDayActionRefs, type DayActionBand } from '../derivers/dayActions'
import { dayPillarOf } from '../dayFacts'
import { getSibsinKo } from '@/lib/saju/cycleRelations'
import { SIBSIN_HANJA } from '@/lib/saju/sibsinLabels'
import { SIGN_KO } from '@/lib/astrology/signLabels'
import type { FiveElement } from '@/lib/saju/types'
import { toGanji } from '@/components/calendar/adapters/shared'
import {
  ANIMAL,
  AREA_WORD,
  ELEMENT_WORD,
  STEM_ELEMENT,
  TEN_GOD_EN,
  TEN_GOD_ROMAN,
  THEME_BY_TEN_GOD,
  clock,
  pillarWords,
  renderDayCross,
  stemWords,
  zoneCity,
} from './dayCrossWords'
import { minorInMonth, monthActs, monthKey } from './dayActs'
import { becauseOf } from './dayAnswer'
import { buildDayEvidence, type EvidenceNatal } from './dayEvidence'
import { ASPECT_TECH_EN, POINT_TECH_EN } from './dayEvidenceWords'
import {
  DO_WORDS,
  HOLIDAY_WORDS,
  RUNG_WORDS,
  TERM_BY_BRANCH,
  TIP_WORDS,
  TRY_NOT_WORDS,
  gradeLine,
} from './plainCalendar'
import { holidaysInMonth, knownDaysInMonth } from './publicHolidays'
import { lunarYearAnimal } from './lunarYearAnimal'
import { smootherHourElements, smootherHours, type SmootherHoursMode } from './smootherHours'
import {
  KIND_WORDS,
  dowOf,
  drawnState,
  monthName,
  monthShort,
  say,
  ui,
  zoneLabel,
} from './plainWords'
import type {
  DayActs,
  DayKind,
  PlainDay,
  PlainEvent,
  PlainGood,
  PlainMonth,
  PlainRow,
  PlainSegment,
} from './plainTypes'
import { sameZone } from '@/lib/datetime/dayBasis'

type NatalPillarKey = 'year' | 'month' | 'day' | 'time'

/**
 * 본명 — 'Why this mark' 카드(EvidenceNatal), 'Your chart in plain words'(달에 한 번),
 * almanac 접힘 의 출생 줄. 서버 glue(plainMonthServer)가 NatalContext 에서 만든다.
 */
export interface PlainNatal {
  evidence: EvidenceNatal
  /** 본명 기둥 간지(한자 '乙亥') — 시각 미상이면 time 없음. */
  pillars: { year: string; month: string; day: string; time?: string }
  /** 본명 태양 · 달 별자리(영어 이름), 상승궁(하우스를 모르면 null). */
  sun: string
  /** false: the birth time is unknown and the Sun changed signs on that day. */
  sunSure?: boolean
  moon: { sign: string; degree: number; speed: number }
  asc: string | null
  /** 출생 날짜 'YYYY-MM-DD' · 시각 'HH:MM'(미상이면 null) — 'Read from Feb 9, 1995, 6:40 AM, Seoul'. */
  birthDate: string
  birthTime: string | null
  /** 출생지 IANA 존 — 출생 차트의 도시 이름. */
  birthZone: string
  /** 시각 미상 — 출생일 안에서 바뀌는 기둥(natalPillarStability). 시각을 알면 []. */
  pillarAlts: ReadonlyArray<{
    pillar: 'year' | 'month' | 'day'
    alt: string
    switchHm: string
    altBefore: boolean
  }>
}

export interface PlainMonthInput {
  locale: AppLocale
  /** assembleTiers 가 낸 월 티어(calendar[] 에 tone · flavor · cross 가 실린 것). */
  month: DestinyMonth
  /** 그 달 월 셀(evidence 를 비운 것 — 시진 창 필드는 남아 있다). 다른 달 셀은 무시한다. */
  cells: readonly CalendarCell[]
  /** 본명 일간 천간(한자 '辛'). */
  dayMasterStem: string
  /** 출생지 IANA 존 — 날짜 · 시각의 기준. */
  timeZone: string
  /** 출생시각 미상 — 시주 · 상승궁 · 하우스 · 달 접촉이 빠진다. */
  timeUnknown: boolean
  /**
   * 출생시각 미상일 때 도움 되는 오행이 모든 출생 시각에서 같은가(natalBalanceStability) —
   * 같으면 수월한 시간을 보이고, 아니면 감춘다(화면이 'Depends on your birth hour'). 기본 true.
   */
  balanceStable?: boolean
  /** 본명 — 없으면 근거 카드(ev) · 'Your chart in plain words' 없이 만든다. */
  natal?: PlainNatal | null
  /** 그 달 근처의 정확한 달 위상 경계(phaseBoundaries) — 삭 · 망만 쓴다. */
  lunations: readonly PhaseBoundary[]
}

const pad = (n: number) => String(n).padStart(2, '0')
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

const YANG = new Set(['甲', '丙', '戊', '庚', '壬'])
const STEM_ROMAN: Readonly<Record<string, string>> = {
  甲: 'gap',
  乙: 'eul',
  丙: 'byeong',
  丁: 'jeong',
  戊: 'mu',
  己: 'gi',
  庚: 'gyeong',
  辛: 'sin',
  壬: 'im',
  癸: 'gye',
}

/** '辛丑' → 'Metal Ox' · '쇠 소'. */
function pillarPlain(hanja: string, locale: AppLocale): string {
  const el = STEM_ELEMENT[hanja[0]]
  const animal = ANIMAL[hanja[1]]
  if (!el || !animal) return ''
  return `${ELEMENT_WORD[el][locale]} ${animal[locale]}`
}

/** '辛' → 'Yin Metal' · '음의 쇠'. */
function stemPlain(stem: string, locale: AppLocale): string {
  const el = STEM_ELEMENT[stem]
  if (!el) return ''
  const yy = YANG.has(stem)
  return locale === 'ko'
    ? `${yy ? '양' : '음'}의 ${ELEMENT_WORD[el].ko}`
    : `${yy ? 'Yang' : 'Yin'} ${ELEMENT_WORD[el].en}`
}

/** 십성 → 'Direct Resource 正印 (jeongin)' · '정인 正印'. */
function tenGodTerm(ko: string, locale: AppLocale): string {
  if (!ko) return ''
  return locale === 'ko'
    ? `${ko} ${SIBSIN_HANJA[ko] ?? ''}`.trim()
    : `${TEN_GOD_EN[ko] ?? ko} ${SIBSIN_HANJA[ko] ?? ''} (${TEN_GOD_ROMAN[ko] ?? ''})`
}

function themeOf(tenGodKo: string, locale: AppLocale): string {
  return THEME_BY_TEN_GOD[tenGodKo]?.[locale] ?? ''
}

/**
 * EN 접힘의 해 · 10년 점성 칩 — 기호를 영어로('Neptune △ Mercury' → 'Neptune trine Mercury'),
 * 계산점 이름('arabic part')처럼 뜻을 못 싣는 칩은 뺀다. 영어로 못 바꾸면 ''.
 */
function astroChipEn(chip: string): string {
  if (/arabic part/i.test(chip)) return ''
  const t = /^(.+?) (\S) (.+)$/u.exec(chip)
  const s =
    t && ASPECT_TECH_EN[t[2]]
      ? `${t[1]} ${ASPECT_TECH_EN[t[2]]} ${POINT_TECH_EN[t[3]] ?? t[3]}`
      : chip
  return /^[\x20-\x7E]+$/.test(s) ? s : ''
}

/** 점성 품위 용어를 쉬운 괄호로(clarity W14) — 'Saturn in Fall (Aries)' → 'Saturn in Aries (a weak sign for Saturn)'. */
export function plainDignity(text: string): string {
  return text.replace(
    /^(\w+) in (Fall|Detriment|Exaltation|Domicile|Rulership) \((\w+)\)$/,
    (_m, planet: string, dig: string, sign: string) =>
      `${planet} in ${sign} (a ${dig === 'Fall' || dig === 'Detriment' ? 'weak' : 'strong'} sign for ${planet})`
  )
}

function kindOf(cell: DestinyCalendarCell, bestD: number | null): DayKind {
  const tone = cell.tone ?? 'mixed'
  if (tone === 'positive') return cell.d === bestD ? 'best' : 'good'
  if (tone === 'caution') return 'easy'
  return cell.flavor === 'volatile' ? 'mixed' : 'ordinary'
}

const BAND_OF_TONE: Record<'positive' | 'mixed' | 'caution', DayActionBand> = {
  positive: 'good',
  mixed: 'mid',
  caution: 'low',
}

interface Rung {
  tenGod: string
  pol: number
  astro: string[]
}

/** 근거 사다리 한 칸 → 십성(한국어 키) · 부호 · 점성 칩(EN 사다리). */
function rungOf(month: DestinyMonth, scale: 'decadal' | 'yearly'): Rung | null {
  const ko = (month.evidenceLadder ?? []).find((r) => r.scale === scale)
  if (!ko) return null
  const tenGod = ko.chips.find((c) => c.source === 'saju')?.text ?? ''
  if (!THEME_BY_TEN_GOD[tenGod]) return null
  const en = (month.evidenceLadderEn ?? []).find((r) => r.scale === scale)
  const astro = (en?.chips ?? [])
    .filter((c) => c.source === 'astro')
    .map((c) => plainDignity(c.text))
    .filter((t) => !/solar arc|ZR|zodiacal|Lot of|profection|planetary-hour/i.test(t))
  return { tenGod, pol: Math.sign(ko.polarity), astro }
}

function rungRow(key: 'decade' | 'year', r: Rung, locale: AppLocale): PlainRow {
  const W = RUNG_WORDS[key]
  const theme = cap(themeOf(r.tenGod, locale))
  const tail = r.pol > 0 ? W.up[locale] : r.pol < 0 ? W.down[locale] : ''
  return {
    label: W.label[locale],
    text: locale === 'ko' ? `${theme}. ${tail}`.trim() : `${theme}. ${tail}`.trim(),
  }
}

interface Ctx {
  locale: AppLocale
  ym: string
  y: number
  m: number
  name: string
  zone: string
  timeZone: string
  timeUnknown: boolean
  dayMasterStem: string
  seed: number
  bestD: number | null
  segs: Array<PlainSegment & { tenGod: string; pillar: string }>
  events: PlainEvent[]
  decade: Rung | null
  year: Rung | null
  engineCellByIso: Map<string, CalendarCell>
  natal: PlainNatal | null
  hoursMode: SmootherHoursMode
}

function segLabel(from: number, to: number, single: boolean, m: number, locale: AppLocale): string {
  const mon = monthShort(m, locale)
  if (single) return locale === 'ko' ? `${m}월 내내` : `All of ${mon}`
  if (from === 1) return locale === 'ko' ? `${m}월 1–${to}일` : `${mon} 1–${to}`
  return locale === 'ko' ? `${m}월 ${from}일부터` : `From ${mon} ${from}`
}

/**
 * EN 접힘의 'Saju month' — 그날이 든 사주 달의 간지를 쉬운 말로. 달 중간에 바뀌면 그 구간과
 * 절기 이름('Yang Water Rat, from Dec 7 (Major Snow)').
 */
function sajuMonthEn(seg: Ctx['segs'][number], ctx: Ctx): string {
  const pw = pillarWords(seg.pillar, 'en')
  if (ctx.segs.length < 2) return pw
  const mon = monthShort(ctx.m, 'en')
  if (seg.from === 1) return `${pw}, to ${mon} ${seg.to}`
  const term = TERM_BY_BRANCH[seg.pillar[1]]
  return `${pw}, from ${mon} ${seg.from}${term ? ` (${term.en})` : ''}`
}

/** 그날의 이달 배경 줄 — 그날이 든 월운 구간의 주제만, 부호 없이(W11). */
function monthRungRow(ctx: Ctx, d: number): PlainRow | null {
  const seg = ctx.segs.find((s) => s.from <= d && d <= s.to)
  if (!seg || !seg.theme) return null
  const L = ctx.locale
  const mon = monthShort(ctx.m, L)
  let label = RUNG_WORDS.month.label[L]
  if (ctx.segs.length > 1) {
    label +=
      seg.from === 1
        ? L === 'ko'
          ? ` (${ctx.m}월 ${seg.to}일까지)`
          : ` (to ${mon} ${seg.to})`
        : L === 'ko'
          ? ` (${ctx.m}월 ${seg.from}일부터)`
          : ` (from ${mon} ${seg.from})`
  }
  return { label, text: `${cap(seg.theme)}.` }
}

function eclipseNote(cell: CalendarCell | undefined, iso: string, ctx: Ctx): string | null {
  const s = cell?.signals.find((x) => x.kind === 'eclipse')
  if (!s) return null
  const L = ctx.locale
  const solar = s.name.startsWith('일식')
  const peak = (s.active.peak ?? s.active.start).slice(0, 10)
  const [, pm, pd] = peak.split('-').map(Number)
  const when = L === 'ko' ? `${pm}월 ${pd}일` : `${monthShort(pm, L)} ${pd}`
  const kindWord = L === 'ko' ? (solar ? '일식' : '월식') : solar ? 'solar' : 'lunar'
  const z = say.zoneTime(ctx.zone, L)
  if (L === 'ko') {
    if (peak > iso)
      return `${when}(${z})에 ${kindWord}이 다가와요. 이날엔 작은 배경 메모 정도로만 들어가요.`
    if (peak === iso) return `이날(${z}) ${kindWord}이 있어요. 작은 배경 메모 정도로만 들어가요.`
    return `${when}(${z})의 ${kindWord}이 아직 가까워서, 이날에도 작은 배경 메모로 들어가요.`
  }
  if (peak > iso)
    return `A ${kindWord} eclipse is coming on ${when} (${z}). It counts as a small background note for this day.`
  if (peak === iso)
    return `A ${kindWord} eclipse peaks on this day (${z}). It counts as a small background note.`
  return `The ${kindWord} eclipse on ${when} (${z}) is still close enough to count as a small background note for this day.`
}

/** 접힘 'How the mark was set' 의 사주 주제 한 줄(W4 · W5). */
function themeLines(theme: string, L: AppLocale): string[] {
  if (!theme) return []
  return [
    L === 'ko'
      ? `하기 좋은 일과 덜 하면 좋은 일은 대부분 오늘 사주의 주제(${theme})에서 나와요.`
      : `Most of the Good for and Try not to ideas come from today's saju theme, ${theme}.`,
  ]
}

function askQuestion(k: DayKind, iso: string, locale: AppLocale): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (locale === 'ko') {
    const date = `${y}년 ${m}월 ${d}일`
    if (k === 'good' || k === 'best') return `${date}은 제 차트로 보면 어떤 일에 좋은 날인가요?`
    if (k === 'easy') return `${date}을 제 차트에 맞게 무리 없이 보내려면 어떻게 하면 좋을까요?`
    return `${date}에 제 차트로 보면 무엇을 염두에 두면 좋을까요?`
  }
  const date = `${monthShort(m, locale)} ${d}, ${y}`
  if (k === 'good' || k === 'best') return `What is ${date} good for, in my chart?`
  if (k === 'easy') return `How can I pace myself on ${date}, given my chart?`
  return `What should I keep in mind on ${date}, in my chart?`
}

/** 'Feb 9, 1995, 6:40 AM, Seoul' · 'Aug 30, 1999, Los Angeles, birth time unknown'. */
function readFromWords(n: PlainNatal, L: AppLocale): string {
  const [y, mo, d] = n.birthDate.split('-').map(Number)
  // The zone is all that is kept of the place: 'New York' would read as a birthplace to somebody from Atlanta.
  const zone = `(${say.zoneTime(zoneCity(n.birthZone, L), L)})`
  if (L === 'ko')
    return `${y}년 ${mo}월 ${d}일${n.birthTime ? ` ${clock(n.birthTime, L)}` : ', 출생 시각 모름'} ${zone}`
  const date = `${monthShort(mo, L)} ${d}, ${y}`
  if (!n.birthTime) return `${date}, birth time unknown ${zone}`
  return `${date}, ${clock(n.birthTime, L).replace(/ (am|pm)$/, (_m, x: string) => ` ${x.toUpperCase()}`)} ${zone}`
}

const PILLAR_AREA_OF: Readonly<Record<NatalPillarKey, keyof typeof AREA_WORD>> = {
  year: 'home',
  month: 'work',
  day: 'people',
  time: 'making',
}
const PILLAR_ADJ: Readonly<Record<NatalPillarKey, { en: string; ko: string }>> = {
  year: { en: 'birth-year', ko: '태어난 해의' },
  month: { en: 'birth-month', ko: '태어난 달의' },
  day: { en: 'birth-day', ko: '태어난 날의' },
  time: { en: 'birth-hour', ko: '태어난 시의' },
}
const PILLAR_NOUN: Readonly<Record<'year' | 'month' | 'day', { en: string; ko: string }>> = {
  year: { en: 'year', ko: '연주' },
  month: { en: 'month', ko: '월주' },
  day: { en: 'day', ko: '일주' },
}

const signWord = (sign: string, L: AppLocale) => (L === 'ko' ? (SIGN_KO[sign] ?? sign) : sign)

/** 'Your chart in plain words' — 본명이라 날마다 같다(달에 한 번). */
function chartPlain(n: PlainNatal, L: AppLocale): NonNullable<PlainMonth['chart']> {
  const el = (e: FiveElement) => ELEMENT_WORD[e][L]
  const ev = n.evidence
  const pill = (['year', 'month', 'day', 'time'] as const).map((k) => {
    const hz = n.pillars[k]
    if (!hz) return L === 'ko' ? '태어난 시는 몰라요' : 'birth hour unknown'
    const a = ANIMAL[hz[1]]?.[L] ?? hz[1]
    const area = AREA_WORD[PILLAR_AREA_OF[k]][L]
    return L === 'ko' ? `${PILLAR_ADJ[k].ko} ${a}(${area})` : `${PILLAR_ADJ[k].en} ${a} (${area})`
  })
  const rows: PlainRow[] = [
    {
      label: L === 'ko' ? '사주' : 'Saju',
      text:
        L === 'ko'
          ? `중심 오행 ${el(ev.dayMasterElement)}(나) · ${pill.join(' · ')}.`
          : `core element ${el(ev.dayMasterElement)} (that's you) · ${pill.join(' · ')}.`,
    },
  ]
  const helps = [ev.yongsin.primary, ev.yongsin.secondary].filter(Boolean) as FiveElement[]
  rows.push({
    label: L === 'ko' ? '내 차트에 도움' : 'Helps your chart',
    text: `${helps.map(el).join(', ')}.`,
  })
  if (ev.yongsin.avoid.length)
    rows.push({
      label: L === 'ko' ? '내 차트가 다루기 어려운 것' : 'Harder for your chart',
      text: `${ev.yongsin.avoid.map(el).join(', ')}.`,
    })
  const sun = signWord(n.sun, L)
  const moon = signWord(n.moon.sign, L)
  let astro: string
  if (ev.timeUnknown)
    astro =
      L === 'ko'
        ? `태양 ${sun}. 상승궁 · 하우스 · 달의 정확한 자리는 출생 시각이 있어야 해요.`
        : `Sun in ${sun}. Your rising sign, houses and the Moon's exact spot need a birth time.`
  else if (!n.asc)
    astro =
      L === 'ko'
        ? `태양 ${sun} · 달 ${moon}. 상승궁과 하우스는 출생지가 있어야 해요.`
        : `Sun in ${sun} · Moon in ${moon}. Your rising sign and houses need a birth place.`
  else
    astro =
      L === 'ko'
        ? `태양 ${sun} · 달 ${moon} · 상승궁 ${signWord(n.asc, L)}.`
        : `Sun in ${sun} · Moon in ${moon} · rising sign ${n.asc}.`
  rows.push({ label: L === 'ko' ? '점성' : 'Astrology', text: astro })
  const from = readFromWords(n, L)
  return {
    rows,
    note:
      L === 'ko'
        ? `${from} 기준으로 읽었어요. 날마다 같고, 이유마다 내 차트의 어느 부분에 닿는지 적었어요.`
        : `Read from ${from}. These stay the same every day; each reason names the part of your chart it touches.`,
  }
}

/** The reader's own Western signs in one line. Without a birth time only the sign of the Sun is sure. */
function westWords(n: PlainNatal, L: AppLocale): string | undefined {
  if (n.sunSure === false) return undefined
  const sun = signWord(n.sun, L)
  if (n.evidence.timeUnknown) return L === 'ko' ? `태양 ${sun}` : `Sun in ${sun}`
  const moon = signWord(n.moon.sign, L)
  if (!n.asc) return L === 'ko' ? `태양 ${sun}, 달 ${moon}` : `Sun in ${sun} and Moon in ${moon}`
  return L === 'ko'
    ? `태양 ${sun}, 달 ${moon}, 상승궁 ${signWord(n.asc, L)}`
    : `Sun in ${sun}, Moon in ${moon} and ${n.asc} rising`
}

/** 별자리 안 도수 → 초반 · 중반 · 후반. */
function thirdOf(deg: number, L: AppLocale): string {
  const i = deg < 10 ? 0 : deg < 20 ? 1 : 2
  return L === 'ko' ? ['초반', '중반', '후반'][i] : ['early', 'mid', 'late'][i]
}
const SIGNS = [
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
]

/** 시각 미상 — 정오 달 자리와 하루 동안 움직일 수 있는 범위(almanac 접힘 'Birth Moon'). */
function birthMoonRow(n: PlainNatal, L: AppLocale): PlainRow | null {
  const si = SIGNS.indexOf(n.moon.sign)
  if (si < 0) return null
  const lon = si * 30 + n.moon.degree
  const half = Math.round((Math.abs(n.moon.speed || 13.2) / 2) * 10) / 10
  const at = (x: number) => {
    const v = ((x % 360) + 360) % 360
    return { sign: SIGNS[Math.floor(v / 30)], deg: v % 30 }
  }
  const lo = at(lon - half)
  const hi = at(lon + half)
  let range: string
  if (lo.sign === hi.sign) {
    const a = thirdOf(lo.deg, L)
    const b = thirdOf(hi.deg, L)
    const sg = signWord(lo.sign, L)
    range =
      a === b
        ? L === 'ko'
          ? `${sg} ${a}`
          : `${a} ${sg}`
        : L === 'ko'
          ? `${sg} ${a}에서 ${b}`
          : `${a} to ${b} ${sg}`
  } else
    range =
      L === 'ko'
        ? `${signWord(lo.sign, L)} ${thirdOf(lo.deg, L)}에서 ${signWord(hi.sign, L)} ${thirdOf(hi.deg, L)}까지`
        : `${thirdOf(lo.deg, L)} ${lo.sign} to ${thirdOf(hi.deg, L)} ${hi.sign}`
  const deg = n.moon.degree.toFixed(2)
  return {
    label: L === 'ko' ? '출생 달' : 'Birth Moon',
    text:
      L === 'ko'
        ? `정오 기준 약 ${signWord(n.moon.sign, L)} ${deg}°. 출생 시각이 없으면 양쪽으로 ${half}°쯤(${range}) 움직일 수 있어서, 하루 접촉에는 쓰지 않아요.`
        : `About ${n.moon.sign} ${deg}° at noon. Without a birth time it could sit up to about ${half}° either side (${range}), so it isn't used for day contacts.`,
  }
}

/** almanac 접힘 의 출생 줄들 — 기둥 · (시각 미상) 다른 기둥 · 달 범위 · 빠진 것. */
function birthRows(n: PlainNatal, L: AppLocale): PlainRow[] {
  const p = n.pillars
  const rows: PlainRow[] = []
  // EN 은 간지를 쉬운 말로('Year Yang Wood Pig · month …') — 한자 · 로마자 없이.
  const base =
    L === 'ko'
      ? [p.year, p.month, p.day].join(' · ')
      : `Year ${pillarWords(p.year, L)} · month ${pillarWords(p.month, L)} · day ${pillarWords(p.day, L)}`
  if (p.time) {
    rows.push({
      label: L === 'ko' ? '출생 기둥' : 'Birth pillars',
      text: `${base} · ${L === 'ko' ? p.time : `hour ${pillarWords(p.time, L)}`}`,
    })
    return rows
  }
  const alts = n.pillarAlts.map((a, i) => {
    const t = clock(a.switchHm, L)
    const last = i === n.pillarAlts.length - 1
    if (L === 'ko')
      return `${t} ${a.altBefore ? '전' : '이후'}에 태어났다면 ${PILLAR_NOUN[a.pillar].ko}가 ${a.alt}${last ? '가 되고, 이 달력도 다르게 읽혀요.' : '가 돼요.'}`
    return `Born ${a.altBefore ? 'before' : 'after'} ${t}? Then your ${PILLAR_NOUN[a.pillar].en} pillar would be ${pillarWords(a.alt, L)}${last ? ', and this calendar would read differently.' : '.'}`
  })
  rows.push({
    label: L === 'ko' ? '출생 기둥' : 'Birth pillars',
    text: `${base} · ${L === 'ko' ? '시주 모름.' : 'hour unknown.'}${alts.length ? ` ${alts.join(' ')}` : ''}`,
  })
  const moon = birthMoonRow(n, L)
  if (moon) rows.push(moon)
  rows.push({
    label: L === 'ko' ? '빠진 것' : 'Left out',
    text:
      L === 'ko'
        ? '시주, 상승궁, 하우스, 접촉점으로서의 출생 달.'
        : 'Hour pillar, rising sign, houses, the birth Moon as a contact point.',
    link: 'addTime',
  })
  return rows
}

/** 그날 자시(子時) 창 — 사주의 하루가 바뀌는 때(늦은 자시를 먼저). */
function ratHour(cell: CalendarCell | undefined): [string, string] | null {
  const wins = (cell?.signals ?? [])
    .filter((s) => s.kind === 'pillar-sibsin' && s.layer === 'hourly')
    .map((s) => (s.evidence?.detail ?? {}) as Record<string, unknown>)
    .filter((d) => d.hourBranch === '子' && typeof d.clockStart === 'string')
    .map((d) => [String(d.clockStart), String(d.clockEnd ?? '')] as [string, string])
  if (!wins.length) return null
  return wins.find(([a]) => a >= '12:00') ?? wins[0]
}

function buildDay(cell: DestinyCalendarCell, ctx: Ctx): PlainDay {
  const L = ctx.locale
  const iso = cell.iso ?? `${ctx.ym}-${pad(cell.d)}`
  const k = kindOf(cell, ctx.bestD)
  const tone = cell.tone ?? 'mixed'
  const engineCell = ctx.engineCellByIso.get(iso)
  const score = cell.score ?? Math.round(cell.intensity * 100)

  // ── 그날 사주 주제(십성) ──
  const dp = dayPillarOf(iso)
  const tenGod = getSibsinKo(ctx.dayMasterStem, dp.stem)
  const theme = themeOf(tenGod, L)

  // ── 'Why this mark' — 점수 상위 8 을 묶은 근거(카드 · 접힘) ──
  const evr =
    ctx.natal && cell.drivers?.length
      ? buildDayEvidence({
          drivers: cell.drivers,
          signals: engineCell?.signals ?? [],
          facts: engineCell?.dayFacts ?? null,
          cross: cell.cross ?? null,
          natal: ctx.natal.evidence,
          mark: k,
          locale: L,
          hoursMode: ctx.hoursMode,
        })
      : null

  // ── 시트 한 줄 ──
  const rendered = cell.cross
    ? renderDayCross(cell.cross, L, {
        timeZone: ctx.timeZone,
        leadPushPull: evr?.leadPushPull,
        timeUnknown: ctx.timeUnknown,
      })
    : null
  const line =
    rendered?.line ??
    (theme
      ? L === 'ko'
        ? `오늘 사주의 주제: ${theme}.`
        : `Today's saju theme: ${theme}.`
      : KIND_WORDS[k].title[L])

  // ── Good for / Try not to / Tip ──
  const refs = deriveDayActionRefs({
    iljinSibsin: tenGod,
    scoreBand: BAND_OF_TONE[tone],
    seed: ctx.seed,
  })
  const good: PlainGood[] = []
  const tryNot: string[] = []
  let tip: string | null = null
  if (refs) {
    for (const r of refs.do) {
      const w = DO_WORDS[r]
      if (!w) continue
      if (k === 'easy' && w.energy !== 'calm') continue // 쉬어 가는 날엔 차분한 일만
      if (good.some((g) => g.t === w[L])) continue
      good.push({ t: w[L], g: w.group, band: r.startsWith('lead:') })
    }
    for (const r of refs.avoid) {
      const w = TRY_NOT_WORDS[r]
      // 목록 항목은 Good for 처럼 대문자로 시작(review M8) — 'Try not to' 머리 아래 한 줄씩 읽힌다.
      const item = L === 'ko' ? w?.ko : w ? cap(w.en) : undefined
      if (!item || tryNot.includes(item)) continue
      tryNot.push(item)
    }
    tip = TIP_WORDS[refs.tip]?.[L] ?? null
  }

  // ── 시간 · 메모 ──
  const hours = smootherHours(engineCell?.signals ?? [], ctx.hoursMode, L)
  const hoursOf = hours
    ? smootherHourElements(engineCell?.signals ?? [], ctx.hoursMode).map((es) =>
        es.map((e) => ELEMENT_WORD[e][L])
      )
    : []
  const dayEvents = ctx.events.filter((e) => e.d === cell.d)
  const notes = dayEvents.filter((e) => e.kind !== 'holiday' && e.kind !== 'day').map((e) => e.text)
  const ecl = eclipseNote(engineCell, iso, ctx)
  if (ecl) notes.push(ecl)

  // ── 등급 줄(곡선) — 사주 · 점성 몫은 ev.share.text 한 문자열(카드와 접힘이 같다) ──
  const grade = [gradeLine(tone, ctx.name, L, k === 'best')]

  // ── 배경 ──
  const background: PlainRow[] = []
  if (ctx.decade) background.push(rungRow('decade', ctx.decade, L))
  if (ctx.year) background.push(rungRow('year', ctx.year, L))
  const mr = monthRungRow(ctx, cell.d)
  if (mr) background.push(mr)

  // ── 'For checking against an almanac' — EN 은 쉬운 말만(간지는 'Yin Wood Ox', 기호 · 한자 ·
  //    로마자 · 엔진 이름 · 점수 없이). KO 는 사주를 아는 독자용 원래 용어(한자 · 십성)를 그대로 ──
  const g = toGanji(dp.stem, dp.branch)
  const seg = ctx.segs.find((s) => s.from <= cell.d && cell.d <= s.to)
  const details: PlainRow[] = []
  if (L === 'en') {
    details.push({ label: 'Day pillar', text: pillarWords(g.hanja, 'en') })
    details.push({ label: 'Your core element', text: stemWords(ctx.dayMasterStem, 'en') })
    if (seg) details.push({ label: 'Saju month', text: sajuMonthEn(seg, ctx) })
  } else {
    details.push({ label: '일주', text: `${g.hanja} (${g.en}) · ${pillarPlain(g.hanja, L)}` })
    if (tenGod) details.push({ label: '그날 십성', text: `${tenGodTerm(tenGod, L)} · ${theme}` })
    details.push({
      label: '일간',
      text: `${ctx.dayMasterStem} ${stemPlain(ctx.dayMasterStem, L)} (${STEM_ROMAN[ctx.dayMasterStem] ?? ''})`,
    })
    if (seg)
      details.push({
        label: '월주',
        text: `${seg.pillar} (${toGanji(seg.pillar[0], seg.pillar[1]).en}) · ${tenGodTerm(seg.tenGod, L)}`,
      })
  }
  if (evr && L === 'ko') {
    details.push({
      label: '점수에 든 신호',
      text: (cell.drivers ?? [])
        .map((d, i) => {
          const v = Math.sign(d.polarity) * d.importance
          return `${i + 1}. ${d.name} · ${v > 0 ? '올림' : '내림'} ${Math.abs(v).toFixed(1)}`
        })
        .join('\n'),
    })
  } else if (!evr && rendered && cell.cross && L === 'ko') {
    // 엔진 쪽 기술 줄(로마자 · 부호 값) — EN 접힘에는 싣지 않는다.
    let i = 0
    if (cell.cross.saju)
      details.push({ label: L === 'ko' ? '사주 쪽' : 'Saju side', text: rendered.details[i++] })
    if (cell.cross.sky)
      details.push({
        label: L === 'ko' ? '점성 쪽' : 'Astrology side',
        text: rendered.details[i++],
      })
  }
  // 엔진 점수는 EN 에 보이지 않는다(쉬운 말 원칙) — KO 접힘에만.
  if (L === 'ko')
    details.push({
      label: '이달 점수',
      text: `100점 중 ${score}점 — ${ctx.name}의 내 다른 날과 비교했어요(상위 8 신호의 올림에서 내림을 뺀 값을 그 달 안에 펼쳤어요).`,
    })
  if (ctx.natal) {
    details.push(...birthRows(ctx.natal, L))
    const from = readFromWords(ctx.natal, L)
    // 하루를 세는 존이 태어난 곳과 다르면(date basis: 지금 있는 곳) 그 사실을 적는다. 같으면 예전 문장.
    // 시간대는 도시 이름으로만('Chicago time') — 'America/Chicago' 같은 내부 id 는 보이지 않는다.
    const here = !sameZone(ctx.timeZone, ctx.natal.birthZone)
    details.push({
      label: L === 'ko' ? '시계' : 'Clock',
      text: here
        ? L === 'ko'
          ? `날짜와 시각: 지금 있는 곳인 ${zoneLabel(ctx.zone, L)} 시간. 출생 차트: ${from}. 출생 차트는 늘 태어난 곳을 써요.`
          : `Days and hours: ${ctx.zone} time, where you are now. Birth chart: ${from}. Your birth chart always uses where you were born.`
        : L === 'ko'
          ? `날짜와 시각: 태어난 곳인 ${zoneLabel(ctx.zone, L)} 시간. 출생 차트: ${from}.`
          : `Days and hours: ${ctx.zone} time, where you were born. Birth chart: ${from}.`,
    })
  }
  const rat = ratHour(engineCell)
  if (rat)
    details.push({
      label: L === 'ko' ? '하루가 바뀌는 때' : 'Day turn',
      text:
        L === 'ko'
          ? `사주에서는 하루가 자시(子時, 여기서는 ${rat[0]}–${rat[1]})에 바뀌어요. 이 달력은 보통 달력처럼 자정에 하루를 시작해요.`
          : `In saju a day turns at the Rat hour (${clock(rat[0], L)} – ${clock(rat[1], L)} here). This calendar starts each day at midnight, like a normal calendar.`,
    })

  // ── 캘린더 메모 · 상담 질문 ──
  const title = KIND_WORDS[k].title[L]
  const noteLines = [
    L === 'ko'
      ? `${title} — ${ctx.name}의 내 다른 날과 비교했어요.`
      : `${title}, compared with your other days in ${ctx.name}.`,
    line,
  ]
  // 'Why:' 한 문장 — 시트와 같은 말(엔진이 고른 사주 줄 · 점성 줄). 'today' 가 없어 메모에도 그대로.
  if (evr?.ev) noteLines.push(`${ui('whyLine', L)} ${evr.ev.because.text}`)
  if (good.length)
    noteLines.push(
      `${ui('goodFor', L)}: ${good.map((x) => (L === 'ko' ? x.t : x.t.toLowerCase())).join('; ')}.`
    )
  if (tryNot.length)
    noteLines.push(
      `${ui('tryNot', L)}: ${tryNot.map((x) => (L === 'ko' ? x : x.toLowerCase())).join('; ')}.`
    )
  noteLines.push(ui('promise', L))

  return {
    d: cell.d,
    iso,
    k,
    score,
    line,
    // 틀 없는 나머지 글 — 위 line 과 같은 렌더에서(조용한 날 · 테마 대체 줄은 없다).
    ...(rendered?.lineParts ? { lineParts: rendered.lineParts } : {}),
    ev: evr?.ev ?? null,
    good: good.slice(0, 3),
    tryNot: tryNot.slice(0, 3),
    tip,
    hours,
    ...(hoursOf.length > 0 && hoursOf.every((x) => x.length > 0) ? { hoursOf } : {}),
    why: {
      grade,
      theme: themeLines(theme, L),
      background,
      notes,
      details,
    },
    note: { title: `${title} · DestinyPal`, lines: noteLines },
    ask: askQuestion(k, iso, L),
  }
}

/**
 * The calendar-file note of a day with `acts`: how the day compares, why, the one thing to do and the one
 * to leave with their reasons, and the promise line. It is the reader's own file, so the reasons may name
 * their signs. Title and date (the marks of the file) stay as they are.
 */
function noteWithActs(lines: string[], a: DayActs, marked: boolean, L: AppLocale): string[] {
  const row = (side: 'do' | 'leave') => {
    const act = a[side]
    if (!act) return []
    const why = becauseOf(act)
    return [`${ui(side === 'do' ? 'rowDo' : 'rowLeave', L)}: ${act.text}${why ? ` ${why}` : ''}`]
  }
  return [
    lines[0],
    ...(a.mark ? [`${ui(marked ? 'whyLine' : 'whyNoMark', L)} ${a.mark}`] : []),
    ...(a.lead === 'do' ? [...row('do'), ...row('leave')] : [...row('leave'), ...row('do')]),
    lines[lines.length - 1],
  ]
}

/** 엔진 월 티어 → 쉬운 달력 한 달. */
export function buildPlainMonth(input: PlainMonthInput): PlainMonth {
  const { month, locale: L } = input
  const ym = month.ym
  const [y, m] = ym.split('-').map(Number)
  const len = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const name = monthName(m, L)
  const zone = zoneCity(input.timeZone, L)
  const cal = month.calendar.filter((c) => (c.iso ?? `${ym}-${pad(c.d)}`).startsWith(ym))

  // 최고의 날 — 엔진 bestDay 가 좋은 톤인 날일 때만(하루에 표시 하나).
  let bestD: number | null = month.bestDay?.date ? Number(month.bestDay.date.slice(-2)) : null
  if (bestD && cal.find((c) => c.d === bestD)?.tone !== 'positive') bestD = null

  // 월운 구간 — 절입일에 사주 달이 바뀐다.
  const segs: Ctx['segs'] = []
  const sw = month.woolunSwitch
  const pushSeg = (pillar: string, from: number, to: number, single: boolean) => {
    if (from > to || pillar.length < 2) return
    const tenGod = getSibsinKo(input.dayMasterStem, pillar[0])
    segs.push({
      from,
      to,
      label: segLabel(from, to, single, m, L),
      theme: themeOf(tenGod, L),
      tenGod,
      pillar,
    })
  }
  if (sw && sw.day > 1) {
    pushSeg(sw.before.hanja, 1, sw.day - 1, false)
    pushSeg(sw.after.hanja, sw.day, len, false)
  } else {
    pushSeg(month.woolun?.hanja ?? '', 1, len, true)
  }

  // 달력 메모 — 달 위상(정확한 순간의 출생지 날짜) · 절기 · 공휴일.
  const events: PlainEvent[] = []
  const z = say.zoneTime(zone, L)
  for (const b of input.lunations) {
    if (b.phase !== 'new_moon' && b.phase !== 'full_moon') continue
    if (!b.date.startsWith(`${ym}-`)) continue
    const isNew = b.phase === 'new_moon'
    const label = ui(isNew ? 'newMoon' : 'fullMoon', L)
    events.push({
      d: Number(b.date.slice(8, 10)),
      kind: isNew ? 'new' : 'full',
      label,
      text:
        L === 'ko'
          ? `${label} ${clock(b.time, L)} (${z})`
          : `${label} at ${clock(b.time, L)} (${z})`,
    })
  }
  let shift: PlainMonth['shift'] = null
  let termRow: PlainRow | null = null
  if (sw && sw.day > 1) {
    const term = TERM_BY_BRANCH[sw.after.hanja[1]]
    if (term)
      termRow = {
        label: L === 'ko' ? '절기' : 'Solar term',
        text:
          L === 'ko'
            ? `${term.ko} · ${m}월 ${sw.day}일`
            : `${term.en} · ${monthShort(m, L)} ${sw.day}`,
      }
    const after = segs[segs.length - 1]
    if (term) {
      // 로마자 읽기(Daeseol)는 almanac 접힘 쪽 독자용 — 쉬운 문장엔 영어 이름만(review M2).
      const named = L === 'ko' ? `${term.ko}` : term.en
      events.push({
        d: sw.day,
        kind: 'season',
        label: ui('seasonMark', L),
        text:
          L === 'ko'
            ? `절기: 사주 달이 새로 시작돼요(${named}). 이달 주제가 ‘${after?.theme ?? ''}’ 쪽으로 바뀌어요.`
            : `Season shift: a new saju month starts (${named}). The month theme turns to ${after?.theme ?? ''}.`,
      })
      shift = {
        d: sw.day,
        text:
          L === 'ko'
            ? `주제는 절기(24절기)를 따라요. ${m}월 ${sw.day}일에 사주 달이 새로 시작돼요(${named}).`
            : `The theme follows the 24 seasonal markers that saju uses for its months. A new saju month starts on ${monthShort(m, L)} ${sw.day} (${named}).`,
      }
    }
  }
  for (const h of holidaysInMonth(y, m, L)) {
    const w = HOLIDAY_WORDS[h.key]
    if (!w) continue
    events.push({
      d: Number(h.iso.slice(8, 10)),
      kind: 'holiday',
      label: w.short[L],
      text: L === 'ko' ? `${w.full.ko} · 공휴일` : `${w.full.en} · US public holiday`,
    })
  }
  for (const h of knownDaysInMonth(y, m, L)) {
    const w = HOLIDAY_WORDS[h.key]
    if (!w) continue
    events.push({ d: Number(h.iso.slice(8, 10)), kind: 'day', label: w.short[L], text: w.full[L] })
  }
  const KIND_ORDER = { new: 0, full: 1, season: 2, holiday: 3, day: 4 } as const
  events.sort((a, b) => a.d - b.d || KIND_ORDER[a.kind] - KIND_ORDER[b.kind])

  const engineCellByIso = new Map<string, CalendarCell>()
  for (const c of input.cells) {
    const iso = c.datetime.slice(0, 10)
    if (iso.startsWith(ym)) engineCellByIso.set(iso, c)
  }

  const ctx: Ctx = {
    locale: L,
    ym,
    y,
    m,
    name,
    zone,
    timeZone: input.timeZone,
    timeUnknown: input.timeUnknown,
    dayMasterStem: input.dayMasterStem,
    seed: month.seed ?? 0,
    bestD,
    segs,
    events,
    decade: rungOf(month, 'decadal'),
    year: rungOf(month, 'yearly'),
    engineCellByIso,
    natal: input.natal ?? null,
    hoursMode: input.timeUnknown && input.balanceStable === false ? 'dependsOnHour' : 'show',
  }

  const days = cal.map((c) => buildDay(c, ctx))
  // 할 일 · 그만둘 일(dayActs) — 한 달 안에서 같은 줄을 피하므로 하루들이 다 만들어진 뒤에 한 번.
  let key: PlainMonth['key']
  if (input.natal) {
    const n = input.natal
    const actsInput = {
      locale: L,
      ym,
      days,
      factsOf: (iso: string) => engineCellByIso.get(iso)?.dayFacts,
      natal: {
        pillars: n.pillars,
        birthDate: n.birthDate,
        yongsin: n.evidence.yongsin,
        pillarAlts: n.pillarAlts,
        zodiacAnimal: lunarYearAnimal(n.birthDate),
      },
      balanceStable: !input.timeUnknown || input.balanceStable !== false,
    }
    const acts = monthActs(actsInput)
    for (const d of days) {
      const a = acts.get(d.iso)
      if (!a) continue
      d.acts = a
      d.note = { ...d.note, lines: noteWithActs(d.note.lines, a, drawnState(d.k) !== 'none', L) }
    }
    key = { ...monthKey(actsInput, minorInMonth(n.birthDate, ym)), west: westWords(n, L) }
  }
  const counts = { good: 0, mixed: 0, ordinary: 0, easy: 0 }
  for (const dd of days) {
    if (dd.k === 'best' || dd.k === 'good') counts.good++
    else counts[dd.k]++
  }

  // 리포트 '왜' — 배경 줄(10년 · 올해 · 이달 구간들)과 almanac 접힘.
  const background: PlainRow[] = []
  if (ctx.decade) background.push(rungRow('decade', ctx.decade, L))
  if (ctx.year) background.push(rungRow('year', ctx.year, L))
  for (const s of segs) {
    if (!s.theme) continue
    background.push({
      label: segs.length > 1 ? s.label : RUNG_WORDS.month.label[L],
      text: `${cap(s.theme)}.`,
    })
  }
  // 'For checking against an almanac' — EN 은 쉬운 말(간지 'Yang Water Rat', 십성 대신 주제), KO 는 원래 용어.
  const details: PlainRow[] = segs.map((s) =>
    L === 'en'
      ? {
          label: segs.length > 1 ? `Saju month · ${s.label}` : 'Saju month',
          text: `${pillarWords(s.pillar, L)}${s.theme ? ` · theme: ${s.theme}` : ''}`,
        }
      : {
          label: segs.length > 1 ? `월주 · ${s.label}` : '월주',
          text: `${s.pillar} (${toGanji(s.pillar[0], s.pillar[1]).en}) · ${pillarPlain(s.pillar, L)} · ${tenGodTerm(s.tenGod, L)}`,
        }
  )
  if (termRow) details.push(termRow)
  details.push(
    L === 'en'
      ? { label: 'Your core element', text: stemWords(input.dayMasterStem, L) }
      : {
          label: '일간',
          text: `${input.dayMasterStem} ${stemPlain(input.dayMasterStem, L)} (${STEM_ROMAN[input.dayMasterStem] ?? ''})`,
        }
  )
  for (const [key, r] of [
    ['decade', ctx.decade],
    ['year', ctx.year],
  ] as const) {
    if (!r) continue
    const label =
      key === 'decade'
        ? L === 'ko'
          ? '10년 대운'
          : '10-year cycle'
        : L === 'ko'
          ? '올해 세운'
          : 'This year'
    details.push({
      label,
      text:
        L === 'en'
          ? [
              themeOf(r.tenGod, L) ? `Theme: ${themeOf(r.tenGod, L)}` : '',
              ...r.astro.map(astroChipEn),
            ]
              .filter(Boolean)
              .join(' · ')
          : [tenGodTerm(r.tenGod, L), ...r.astro].filter(Boolean).join(' · '),
    })
  }

  return {
    ym,
    y,
    m,
    len,
    firstDow: dowOf(`${ym}-01`),
    name,
    counts,
    best: bestD,
    segs: segs.map(({ from, to, label, theme }) => ({ from, to, label, theme })),
    shift,
    events,
    days,
    background,
    details,
    chart: input.natal ? chartPlain(input.natal, L) : null,
    ...(key ? { key } : {}),
  }
}
