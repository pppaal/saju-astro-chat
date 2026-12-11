/**
 * 쉬운 달력 한 달 — 엔진이 이미 낸 월 티어(assembleTiers.month) + 월 셀 → PlainMonth.
 *
 * 판단은 하나도 새로 하지 않는다. 표시 · 문장만 고른다:
 *  - 하루 표시(kind)는 그날 화해 톤(cell.tone · flavor)에서만(밴드 마크가 아니라 — 엔진 감사 #2).
 *    최고의 날은 엔진 bestDay 가 좋은 톤일 때만.
 *  - 시트 한 줄 · 캡션 · '왜' 첫 블록은 day cross v2(renderDayCross) — 그날 사실만.
 *  - Good for / Try not to / Tip 은 deriveDayActionRefs 의 ref 를 plainCalendar 표로.
 *  - 시간 · 달 위상 · 절기 · 식(蝕)은 엔진 값(시진 신호 창 · 정확한 달 위상 순간 · 절입일 ·
 *    식 정점) 그대로, 출생지 존 시각.
 *
 * 순수 함수 — 시계 · 천체력 · DB 를 읽지 않는다(달 위상은 호출부가 계산해 넘긴다). 같은 입력이면
 * 같은 출력. 오늘에 따라 달라지는 말('in 2 days')은 화면이 todayIso 로 붙인다.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { DestinyCalendarCell, DestinyMonth } from '@/types/calendar'
import type { CalendarCell } from '../types'
import type { PhaseBoundary } from '../lunations'
import { deriveDayActionRefs, type DayActionBand } from '../derivers/dayActions'
import { dayPillarOf } from '../dayFacts'
import { getSibsinKo } from '@/lib/saju/cycleRelations'
import { SIBSIN_HANJA } from '@/lib/saju/sibsinLabels'
import { toGanji } from '@/components/calendar/adapters/shared'
import {
  ANIMAL,
  ELEMENT_WORD,
  STEM_ELEMENT,
  TEN_GOD_EN,
  TEN_GOD_ROMAN,
  THEME_BY_TEN_GOD,
  clock,
  renderDayCross,
  zoneCity,
} from './dayCrossWords'
import {
  DO_WORDS,
  HOLIDAY_WORDS,
  LEAN_WORDS,
  MOSTLY_SAJU,
  READ_WORDS,
  RUNG_WORDS,
  TERM_BY_BRANCH,
  THEME_SOURCE,
  TIP_WORDS,
  TRY_NOT_WORDS,
  gradeLine,
} from './plainCalendar'
import { holidaysInMonth } from './publicHolidays'
import { smootherHours } from './smootherHours'
import { KIND_WORDS, dowOf, monthName, monthShort, ui } from './plainWords'
import type {
  DayKind,
  PlainDay,
  PlainEvent,
  PlainGood,
  PlainMonth,
  PlainRow,
  PlainSegment,
} from './plainTypes'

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
  /** 출생시각 미상 — 시간 줄(시진)을 숨긴다. */
  timeUnknown: boolean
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

function leanOf(cell: DestinyCalendarCell, k: DayKind): PlainDay['lean'] {
  if (k !== 'mixed') return null
  if (cell.mark === 'good' || cell.mark === 'best') return 'bright'
  if (cell.mark === 'caution' || cell.mark === 'avoid') return 'slow'
  return null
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
  const z = L === 'ko' ? `${ctx.zone} 시간` : `${ctx.zone} time`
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

/** '왜' 의 사주 주제 줄(W4 · W5). 사주×점성 블록이 이미 주제를 말했으면 되풀이하지 않는다. */
function themeLines(theme: string, crossWhy: readonly string[], L: AppLocale): string[] {
  if (!theme) return []
  if (crossWhy.some((l) => l.includes(theme))) {
    return [
      L === 'ko'
        ? `하기 좋은 일과 덜 하면 좋은 일은 대부분 오늘 사주의 주제(${theme})에서 나와요.`
        : `Most of the Good for and Try not to ideas come from today's saju theme, ${theme}.`,
    ]
  }
  return [
    L === 'ko' ? `오늘 내 사주의 주제: ${theme}.` : `Today's theme in your saju: ${theme}.`,
    THEME_SOURCE[L],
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

function buildDay(cell: DestinyCalendarCell, ctx: Ctx): PlainDay {
  const L = ctx.locale
  const iso = cell.iso ?? `${ctx.ym}-${pad(cell.d)}`
  const k = kindOf(cell, ctx.bestD)
  const tone = cell.tone ?? 'mixed'
  const engineCell = ctx.engineCellByIso.get(iso)

  // ── 그날 사주 주제(십성) ──
  const dp = dayPillarOf(iso)
  const tenGod = getSibsinKo(ctx.dayMasterStem, dp.stem)
  const theme = themeOf(tenGod, L)

  // ── 시트 한 줄 · 캡션 · 사주×점성 ──
  const rendered = cell.cross ? renderDayCross(cell.cross, L, { timeZone: ctx.timeZone }) : null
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
  const hours = smootherHours(engineCell?.signals ?? [], ctx.timeUnknown, L)
  const dayEvents = ctx.events.filter((e) => e.d === cell.d)
  const notes = dayEvents.filter((e) => e.kind !== 'holiday').map((e) => e.text)
  const ecl = eclipseNote(engineCell, iso, ctx)
  if (ecl) notes.push(ecl)

  // ── 등급 줄 ──
  const grade = [gradeLine(tone, ctx.name, L), MOSTLY_SAJU[L]]
  if (k === 'mixed' || k === 'ordinary') grade.push(READ_WORDS[k][L])
  const lean = leanOf(cell, k)
  if (lean) grade.push(LEAN_WORDS[lean][L])

  // ── 배경 ──
  const background: PlainRow[] = []
  if (ctx.decade) background.push(rungRow('decade', ctx.decade, L))
  if (ctx.year) background.push(rungRow('year', ctx.year, L))
  const mr = monthRungRow(ctx, cell.d)
  if (mr) background.push(mr)

  // ── Chart details ──
  const g = toGanji(dp.stem, dp.branch)
  const details: PlainRow[] = [
    {
      label: L === 'ko' ? '일주' : 'Day pillar',
      text: `${g.hanja} (${g.en}) · ${pillarPlain(g.hanja, L)}`,
    },
  ]
  if (tenGod)
    details.push({
      label: L === 'ko' ? '그날 십성' : "Day's ten god",
      text: `${tenGodTerm(tenGod, L)} · ${theme}`,
    })
  details.push({
    label: L === 'ko' ? '일간' : 'Day master',
    text: `${ctx.dayMasterStem} ${stemPlain(ctx.dayMasterStem, L)} (${STEM_ROMAN[ctx.dayMasterStem] ?? ''})`,
  })
  const seg = ctx.segs.find((s) => s.from <= cell.d && cell.d <= s.to)
  if (seg)
    details.push({
      label: L === 'ko' ? '월주' : 'Month pillar',
      text: `${seg.pillar} (${toGanji(seg.pillar[0], seg.pillar[1]).en}) · ${tenGodTerm(seg.tenGod, L)}`,
    })
  if (rendered && cell.cross) {
    let i = 0
    if (cell.cross.saju)
      details.push({ label: L === 'ko' ? '사주 쪽' : 'Saju side', text: rendered.details[i++] })
    if (cell.cross.sky)
      details.push({
        label: L === 'ko' ? '점성 쪽' : 'Astrology side',
        text: rendered.details[i++],
      })
  }

  // ── 캘린더 메모 · 상담 질문 ──
  const title = KIND_WORDS[k].title[L]
  const noteLines = [
    L === 'ko'
      ? `${title} — ${ctx.name}의 내 다른 날과 비교했어요.`
      : `${title}, compared with your other days in ${ctx.name}.`,
    line,
  ]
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
    lean,
    score: cell.score ?? Math.round(cell.intensity * 100),
    line,
    caption: rendered?.caption ?? '',
    good: good.slice(0, 3),
    tryNot: tryNot.slice(0, 3),
    tip,
    hours,
    why: {
      cross: rendered?.why ?? [],
      crossSky: !!(cell.cross?.sky || cell.cross?.other?.side === 'sky'),
      grade,
      theme: themeLines(theme, rendered?.why ?? [], L),
      background,
      notes,
      details,
    },
    note: { title: `${title} · DestinyPal`, lines: noteLines },
    ask: askQuestion(k, iso, L),
  }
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
  const z = L === 'ko' ? `${zone} 시간` : `${zone} time`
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
            : `${term.en} (${term.roman}) · ${monthShort(m, L)} ${sw.day}`,
      }
    const after = segs[segs.length - 1]
    if (term) {
      // 로마자 읽기(Daeseol)는 Chart details 쪽 독자용 — 쉬운 문장엔 영어 이름만(review M2).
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
  const KIND_ORDER = { new: 0, full: 1, season: 2, holiday: 3 } as const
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
  }

  const days = cal.map((c) => buildDay(c, ctx))
  const counts = { good: 0, mixed: 0, ordinary: 0, easy: 0 }
  for (const dd of days) {
    if (dd.k === 'best' || dd.k === 'good') counts.good++
    else counts[dd.k]++
  }

  // 리포트 '왜' — 배경 줄(10년 · 올해 · 이달 구간들)과 Chart details.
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
  const details: PlainRow[] = segs.map((s) => ({
    label:
      segs.length > 1
        ? `${L === 'ko' ? '월주' : 'Month pillar'} · ${s.label}`
        : L === 'ko'
          ? '월주'
          : 'Month pillar',
    text: `${s.pillar} (${toGanji(s.pillar[0], s.pillar[1]).en}) · ${pillarPlain(s.pillar, L)} · ${tenGodTerm(s.tenGod, L)}`,
  }))
  if (termRow) details.push(termRow)
  details.push({
    label: L === 'ko' ? '일간' : 'Day master',
    text: `${input.dayMasterStem} ${stemPlain(input.dayMasterStem, L)} (${STEM_ROMAN[input.dayMasterStem] ?? ''})`,
  })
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
      text: [tenGodTerm(r.tenGod, L), ...r.astro].filter(Boolean).join(' · '),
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
  }
}
