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
import type { DaySky } from '../daySky'
import type { PhaseBoundary } from '../lunations'
import { deriveDayActionRefs, type DayActionBand } from '../derivers/dayActions'
import { dayPillarOf } from '../dayFacts'
import { getSibsinKo } from '@/lib/saju/cycleRelations'
import { SIGN_KO } from '@/lib/astrology/signLabels'
import { eitherSign } from '@/lib/astrology/unknownTimeSign'
import type { FiveElement } from '@/lib/saju/types'
import {
  ANIMAL,
  AREA_WORD,
  ELEMENT_WORD,
  THEME_BY_TEN_GOD,
  clock,
  renderDayCross,
  zoneCity,
} from './dayCrossWords'
import { minorInMonth, monthKey } from './dayActs'
import { monthWithLists } from './dayPurpose'
import { becauseOf } from './dayAnswer'
import { buildDayEvidence, type EvidenceNatal } from './dayEvidence'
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
import { KIND_WORDS, dowOf, drawnState, monthName, monthShort, say, ui } from './plainWords'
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

type NatalPillarKey = 'year' | 'month' | 'day' | 'time'

/**
 * 본명 — 'Why this mark' 카드(EvidenceNatal), 'Your chart in plain words'(달에 한 번). 서버 glue(plainMonthServer)가 NatalContext 에서 만든다.
 */
export interface PlainNatal {
  evidence: EvidenceNatal
  /** 본명 기둥 간지(한자 '乙亥') — 시각 미상이면 time 없음. */
  pillars: { year: string; month: string; day: string; time?: string }
  /** 본명 태양 · 달 별자리(영어 이름), 상승궁(하우스를 모르면 null). */
  sun: string
  /** 시각 미상이고 그날 태양이 사인을 넘었을 때만 — `sun` 대신 두 사인을 말한다(natalSignChange). */
  sunChange?: { from: string; to: string; at: string }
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
  /** 날마다 서양 점성술이 말할 수 있는 것(daySky.monthSky) — 하루의 종류(열세 가지)만 쓴다. 표시와 무관하다. */
  sky?: ReadonlyMap<string, DaySky>
}

const pad = (n: number) => String(n).padStart(2, '0')
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

function themeOf(tenGodKo: string, locale: AppLocale): string {
  return THEME_BY_TEN_GOD[tenGodKo]?.[locale] ?? ''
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
}

/** 근거 사다리 한 칸 → 십성(한국어 키) · 부호. */
function rungOf(month: DestinyMonth, scale: 'decadal' | 'yearly'): Rung | null {
  const ko = (month.evidenceLadder ?? []).find((r) => r.scale === scale)
  if (!ko) return null
  const tenGod = ko.chips.find((c) => c.source === 'saju')?.text ?? ''
  if (!THEME_BY_TEN_GOD[tenGod]) return null
  return { tenGod, pol: Math.sign(ko.polarity) }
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
  segs: PlainSegment[]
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
  if (ev.timeUnknown && n.sunChange) {
    const { from, to, at } = n.sunChange
    const either = eitherSign(from, to, L)
    astro =
      L === 'ko'
        ? `태양 ${either}. 그날 ${clock(at, L)}쯤 별자리가 바뀌어서 태어난 시각에 달렸어요. 상승궁 · 하우스 · 달의 정확한 자리도 출생 시각이 있어야 해요.`
        : `Sun in ${either}. It changed sign at about ${clock(at, L)} that day, so it depends on your birth time. Your rising sign, houses and the Moon's exact spot need a birth time too.`
  } else if (ev.timeUnknown)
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

/**
 * The reader's own Western signs in one line. Without a birth time only the sign of the Sun is sure, and on
 * a day when the Sun changed signs both are named.
 */
function westWords(n: PlainNatal, L: AppLocale): string | undefined {
  const sun = n.sunChange ? eitherSign(n.sunChange.from, n.sunChange.to, L) : signWord(n.sun, L)
  if (n.evidence.timeUnknown) return L === 'ko' ? `태양 ${sun}` : `Sun in ${sun}`
  const moon = signWord(n.moon.sign, L)
  if (!n.asc) return L === 'ko' ? `태양 ${sun}, 달 ${moon}` : `Sun in ${sun} and Moon in ${moon}`
  return L === 'ko'
    ? `태양 ${sun}, 달 ${moon}, 상승궁 ${signWord(n.asc, L)}`
    : `Sun in ${sun}, Moon in ${moon} and ${n.asc} rising`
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
      details: [],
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
    segs.push({
      from,
      to,
      label: segLabel(from, to, single, m, L),
      theme: themeOf(getSibsinKo(input.dayMasterStem, pillar[0]), L),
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
  if (sw && sw.day > 1) {
    const term = TERM_BY_BRANCH[sw.after.hanja[1]]
    const after = segs[segs.length - 1]
    if (term) {
      // 로마자 읽기(Daeseol) 없이 영어 이름만(review M2).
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
  let purposes: PlainMonth['purposes']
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
      skyOf: (iso: string) => input.sky?.get(iso),
    }
    const { acts, purposes: lists } = monthWithLists(actsInput)
    for (const d of days) {
      const a = acts.get(d.iso)
      if (!a) continue
      d.acts = a
      d.note = { ...d.note, lines: noteWithActs(d.note.lines, a, drawnState(d.k) !== 'none', L) }
    }
    key = { ...monthKey(actsInput, minorInMonth(n.birthDate, ym)), west: westWords(n, L) }
    purposes = lists
  }
  const counts = { good: 0, mixed: 0, ordinary: 0, easy: 0 }
  for (const dd of days) {
    if (dd.k === 'best' || dd.k === 'good') counts.good++
    else counts[dd.k]++
  }

  // 리포트 '왜' — 배경 줄(10년 · 올해 · 이달 구간들).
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
  return {
    ym,
    y,
    m,
    len,
    firstDow: dowOf(`${ym}-01`),
    name,
    counts,
    best: bestD,
    segs,
    shift,
    events,
    days,
    background,
    chart: input.natal ? chartPlain(input.natal, L) : null,
    ...(key ? { key } : {}),
    ...(purposes ? { purposes } : {}),
  }
}
