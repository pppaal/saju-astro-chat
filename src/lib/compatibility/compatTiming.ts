/**
 * 궁합 상담사 == Timing == 블록(LEAN+ C2–C7) — 두 사람의 날짜 달린 원자료를 *한 시계*로.
 *
 *  - 시계 하나: 보는 사람 tz(resolveViewerTimezone). 세운·월운 창(절입 순간), 식·트랜짓·정지
 *    순간의 날짜는 모두 이 tz 의 민용 날짜다. 지금 대운이 어느 칸인지는 민용 생일(daeunAge SSOT)이
 *    정하고, 바뀌는 날은 운명 상담사·커플 해마다와 같은 정밀 날짜로 적는다(daeunDates).
 *  - 기간 끝은 쓰지 않는다: 'from <시작>' 과 'next X from <다음 시작>'.
 *  - 대운·세운·지금 월운·식·트랜짓 줄은 원자료: 운 간지 × 각자 본명의 관계 토큰(표 조회), 십성, 공망,
 *    식 접촉 orb, 트랜짓 orb·날짜.
 *  - 다음 12개월은 맨 끝 == COUPLE MONTHS ==(coupleTimeline) — 달마다 두 사람 칸(들어오는 오행과 역할·
 *    십성·원국 관계·연애 신호·그달의 느린 행성)과 찾아보기 줄. 여기에도 판정은 없다.
 *  - 하늘 사실(정지·식 위치)은 한 번, 본명 접촉은 사람마다(critic gap 8).
 *  - 둘 다 볼 때 행성만의 자세한 줄(식 · 네 번째부터의 느린 트랜짓 · 12개월 정확각 · ~달 창)은 text 가 아니라
 *    skyDetail 로 돌려준다 — 달마다의 칸이 그달의 느린 행성을 이미 싣고 있어, 행성을 묻는 턴에만 싣는다.
 *  - 마스킹(R6): 시간 미상 → 시주 관계 없음·달은 대상 아님·빠른 점 '~'; 시간 또는 도시 미상 →
 *    앵글·하우스·앵글 파생점 없음.
 *
 * 순수 조립 — '지금'은 호출자가 넘긴 now 하나만 쓴다(오늘 = now 의 viewerTz 날짜).
 */
import type { Chart, PlanetBase } from '@/lib/astrology/foundation/types'
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import { daeunWindows, yearWindows, type PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import { detectLuckRelationsAll, type NatalStemBranchPillars } from '@/lib/saju/currentUnse'
import { addDaysYmd, weekdayOf, ymdInTz } from '@/lib/destiny/fullDate'
import { currentDaeunFrom, nextDaeunFrom, preciseDaeunDate } from '@/lib/destiny/daeunDates'
import { formatRelationTokens, noRelationLabel, tenGodsPair } from '@/lib/destiny/relationTokens'
import { monthRelations, monthTimelineWindows } from '@/lib/destiny/monthTimeline'
import { formatDaeunStartAlt, natalPillarStability } from '@/lib/destiny/natalStability'
import {
  eclipseContacts,
  eclipseHouseOf,
  eclipseKindLabel,
  eclipseWindow,
  expandChartWithPoints,
  formatEclipseContact,
} from '@/lib/destiny/eclipseRows'
import {
  dropPrintedExacts,
  formatMoonArcLines,
  formatStationsLine,
  formatTransitRows,
  moonArcHits,
  printedExactKeys,
  skyExactsFor,
  slowExactRowsByBody,
  transitRowsFor,
} from '@/lib/destiny/counselorTiming'
import { timingLabels } from '@/lib/destiny/astroSlim'
import { SIGN_KO_TO_EN } from '@/lib/astrology/signLabels'
import { slowExactsIn, type ExactHit } from '@/lib/destiny/skyScan'
import { logger } from '@/lib/logger'
import { buildCoupleMonths, coupleNatalOf, formatCoupleMonths } from './coupleTimeline'

type Lang = 'ko' | 'en'

export interface CompatTimingPerson {
  /** 'A' | 'B' — 참여자 줄의 라벨. */
  label: string
  birthDate: string
  /** 출생 tz — 대운 생일 경계·기둥 안정성 계산용. */
  birthTz: string
  gender: 'male' | 'female'
  /** 사주 기둥 경도(평균태양시) — 본명과 같은 값. */
  sajuLongitude: number
  timeUnknown: boolean
  /** 시간 또는 도시 미상 — 앵글·하우스 마스크(placeMask). */
  placeUnreliable: boolean
  /** collectCompatSajuFacts(...).x.base — 사주 소스가 꺼졌으면 null. */
  saju: SajuFacts | null
  /** collectCompatAstroFacts(...).x — 점성 소스가 꺼졌거나 계산 실패면 null. */
  astro: { chart: Chart; latitude: number; longitude: number } | null
}

export interface CompatTimingInput {
  persons: readonly [CompatTimingPerson, CompatTimingPerson]
  viewerTz: string
  now: Date
  lang: Lang
  /** 커플 달마다에 연애 신호를 싣나(연인·부부 같은 사이) — 기본 싣는다. 캐시 키에도 들어간다. */
  love?: boolean
}

export interface CompatTimingResult {
  text: string
  /** 행성만의 자세한 줄(둘 다 볼 때만) — 없으면 필드 없음. */
  skyDetail?: string
  /** 한 섹션이라도 예외로 빠졌으면 true — 캐시는 짧게(60 s). */
  degraded: boolean
}

type DaeunSource = Parameters<typeof daeunWindows>[0]

interface SajuSide {
  label: string
  facts: SajuFacts
  natal: NatalStemBranchPillars
  includeHour: boolean
  voidBranches: string[]
  dayStem: string
  daeunSrc: DaeunSource
  preDaeun: { startsAtAge: number } | null
  timeUnknown: boolean
  birthDate: string
  birthTz: string
  gender: 'male' | 'female'
  sajuLongitude: number
}

/** 둘 다 볼 때 늘 싣는 느린 트랜짓 줄 수(한 사람당, 오브가 좁은 순). */
const CLOSEST_TRANSITS = 3

const EXTRA_POINT_NAMES = new Set(['Chiron', 'Lilith', 'PartOfFortune', 'Vertex'])

/** 운 간지 × 운 간지(대운×세운, A 대운×B 대운) 관계 종류 — 기둥 이름·반합 빠진 지지 없이. */
const PAIR_KIND: Record<Lang, Record<string, string>> = {
  en: {
    천간합: 'combine',
    천간충: 'clash',
    지지충: 'clash',
    지지육합: 'union',
    지지형: 'punishment',
    지지파: 'break',
    지지해: 'harm',
    원진: 'resentment',
    반합: 'half-trine',
    동일천간: 'same stem',
    동일지지: 'same branch',
    복음: 'same pillar',
  },
  ko: {
    천간합: '합',
    천간충: '충',
    지지충: '충',
    지지육합: '육합',
    지지형: '형',
    지지파: '파',
    지지해: '해',
    원진: '원진',
    반합: '반합',
    동일천간: '같은 천간',
    동일지지: '같은 지지',
    복음: '같은 간지',
  },
}

/** 운 간지 luck 이 다른 운 간지 other 와 이루는 관계 토큰 — '丙壬 clash' · '午午 same branch'. */
export function luckPairTokens(
  luck: { stem: string; branch: string },
  other: { stem: string; branch: string },
  lang: Lang
): string[] {
  const rels = detectLuckRelationsAll(
    { year: other, month: other, day: other, time: null },
    luck.stem,
    luck.branch,
    { includeHour: false, includeRepeats: true }
  ).filter((r) => r.natalPillar === 'year' && r.kind !== '반음' && r.kind !== '지지삼합')
  const groups = new Map<string, string[]>()
  for (const r of rels) {
    const label = PAIR_KIND[lang][r.kind]
    if (!label) continue
    const chars = r.kind === '복음' ? '' : `${r.luckChar}${r.natalChar}`
    const g = groups.get(chars) ?? []
    if (!g.includes(label)) g.push(label)
    groups.set(chars, g)
  }
  return [...groups].map(([chars, kinds]) => `${chars ? `${chars} ` : ''}${kinds.join(',')}`)
}

function sajuSideOf(p: CompatTimingPerson): SajuSide | null {
  const f = p.saju
  if (!f) return null
  const pil = (k: 'year' | 'month' | 'day') => ({
    stem: f.pillars[k].stem,
    branch: f.pillars[k].branch,
  })
  const natal: NatalStemBranchPillars = {
    year: pil('year'),
    month: pil('month'),
    day: pil('day'),
    time: f.pillars.time ? { stem: f.pillars.time.stem, branch: f.pillars.time.branch } : null,
  }
  const [bY, bM, bD] = p.birthDate.split('-').map(Number)
  return {
    label: p.label,
    facts: f,
    natal,
    includeHour: !!f.pillars.time,
    voidBranches: f.gongmang.length === 2 ? f.gongmang : [],
    dayStem: f.pillars.day.stem,
    daeunSrc: {
      input: { year: bY, month: bM, date: bD },
      saju: {
        daeun: f.daeun.list.map((d) => ({
          startAge: d.age,
          stem: d.heavenlyStem,
          branch: d.earthlyBranch,
        })),
      },
    },
    preDaeun: f.daeun.preDaeun,
    timeUnknown: p.timeUnknown,
    birthDate: p.birthDate,
    birthTz: p.birthTz,
    gender: p.gender,
    sajuLongitude: p.sajuLongitude,
  }
}

/**
 * 한 사람의 느린 행성 정확각(C6) — 운명 상담사 slow exacts 와 같은 문법·같은 함수
 * (counselorTiming.slowExactRowsByBody): 천체마다 한 줄, (각·대상)별 정확 날짜 전부(역행 통과 R).
 *   '  Jupiter(t): [square] Fortune 2027-02-01 R, 2027-06-20 · [sextile] MC 2027-02-05 R, 2027-06-17'
 */
export function formatSlowExactsByBody(hits: ExactHit[], lang: Lang): string[] {
  return slowExactRowsByBody(hits, lang)
}

const oneDay = (d: string) => ({ start: d, end: d })
const contains = (w: { startDate: string; endDate: string }, d: string) =>
  w.startDate <= d && d <= w.endDate

/** date 가 든 창과 바로 다음 창. */
function windowAt<T extends { startDate: string; endDate: string }>(
  windowsOf: (range: { start: string; end: string }) => T[],
  date: string
): { w: T; next?: T } | null {
  const w = windowsOf(oneDay(date)).find((x) => contains(x, date))
  if (!w) return null
  const after = addDaysYmd(w.endDate, 1)
  return { w, next: windowsOf(oneDay(after)).find((x) => x.startDate === after) }
}

export async function buildCompatTiming(input: CompatTimingInput): Promise<CompatTimingResult> {
  const { viewerTz: tz, now, lang } = input
  const en = lang === 'en'
  const L = (ko: string, e: string) => (en ? e : ko)
  const today = ymdInTz(now, tz)
  const from = (d: string) => L(` ${d}부터`, ` from ${d}`)
  const next = (label: string, d: string) =>
    L(` · 다음 ${label} ${d}부터`, ` · next ${label} from ${d}`)
  let degraded = false
  const guard = <T>(what: string, fn: () => T, fallback: T): T => {
    try {
      return fn()
    } catch (err) {
      degraded = true
      logger.warn(`[compatTiming] ${what} failed`, {
        err: err instanceof Error ? err.message : String(err),
      })
      return fallback
    }
  }

  // 12월 하순 질문의 '올해'는 대개 다가오는 해다 — 운명 상담사의 `# 오늘` 줄과 같은 사실, 같은 날짜 기준.
  const lateDecember = today.slice(5, 7) === '12' && Number(today.slice(8, 10)) >= 15
  const yearNote = lateDecember
    ? L(
        `; 연말: 질문의 '올해'는 대개 다가오는 해`,
        `; late December: "this year" in a question usually means the coming one`
      )
    : ''
  // 요일까지 적는다 — 답은 이번 주에 할 일과 그 요일로 끝나는데, 커플 자료에는 요일이 여기밖에 없다.
  const day = weekdayOf(today, lang)
  const out: string[] = [
    L(
      `== 시기 (기준 시계 하나: ${tz}; 오늘 ${today} ${day}요일${yearNote}) ==`,
      `== Timing (one clock: ${tz}; today ${today} ${day}${yearNote}) ==`
    ),
  ]
  const detail: string[] = []
  // 행성만의 자세한 줄이 가는 곳 — 점성만이면 본문 그대로.
  let sky = out

  // ── 사주: 대운(C2) · 세운(C3) · 월운(C4) · 향후 월운(C7) ──
  const sides = input.persons.map(sajuSideOf)
  if (sides[0] && sides[1]) {
    const S = sides as [SajuSide, SajuSide]
    const relTokens = (s: SajuSide, stem: string, branch: string): string[] =>
      formatRelationTokens(
        monthRelations(
          s.natal,
          { stem, branch },
          {
            includeHour: s.includeHour,
            voidBranches: s.voidBranches,
          }
        ),
        lang,
        s.includeHour
      )
    const relTail = (s: SajuSide, stem: string, branch: string) => {
      const t = relTokens(s, stem, branch)
      return t.length ? t.join(' · ') : noRelationLabel(lang)
    }
    const tg = (s: SajuSide, stem: string, branch: string) =>
      tenGodsPair(s.dayStem, stem, branch, lang, { honjap: true })
    const daeunAt = (s: SajuSide, date: string) =>
      daeunWindows(s.daeunSrc, oneDay(date)).find((x) => contains(x, date)) ?? null

    // C2 — 대운: 지금 칸(나이 범위·시작일) + 다음 칸 시작일. 첫 대운 전이면 첫 칸 시작일.
    guard(
      'daeun',
      () => {
        const items = S.map((s) => {
          const at = windowAt((r) => daeunWindows(s.daeunSrc, r), today)
          let startAlt = ''
          if (s.timeUnknown) {
            const d = natalPillarStability({
              birthDate: s.birthDate,
              gender: s.gender,
              timeZone: s.birthTz,
              longitude: s.sajuLongitude,
            }).daeunStartAge
            if (d) startAlt = ` (${formatDaeunStartAlt(d, lang)})`
          }
          if (at) {
            const endAge = at.next ? at.next.startAge - 1 : at.w.startAge + 9
            // 바뀌는 날은 정밀 날짜로 — 커플 해마다의 대운 줄·운명 상담사와 같은 날짜(daeunDates).
            const cur = currentDaeunFrom(
              at.w.startDate,
              preciseDaeunDate(s.facts, at.w.startAge, s.birthTz),
              today,
              lang
            )
            const nxPart = at.next
              ? nextDaeunFrom(
                  at.next,
                  preciseDaeunDate(s.facts, at.next.startAge, s.birthTz),
                  today,
                  lang
                )
              : ''
            return `${s.label} ${at.w.startAge}~${endAge}${L('세', '')} ${at.w.stem}${at.w.branch}${cur}${startAlt}${nxPart}`
          }
          if (s.preDaeun) {
            const first = daeunWindows(s.daeunSrc, {
              start: today,
              end: addDaysYmd(today, (s.preDaeun.startsAtAge + 1) * 366),
            }).find((x) => x.startDate > today)
            if (!first) return null
            const exact = preciseDaeunDate(s.facts, s.preDaeun.startsAtAge, s.birthTz)
            const d = exact && exact > today ? exact : first.startDate
            return L(
              `${s.label} 첫 대운 전 · 첫 ${first.stem}${first.branch} ${d}쯤부터${startAlt}`,
              `${s.label} before first daeun · first ${first.stem}${first.branch} from around ${d}${startAlt}`
            )
          }
          return null
        })
        if (!items[0] && !items[1]) return
        const dA = daeunAt(S[0], today)
        const dB = daeunAt(S[1], today)
        const cross = dA && dB ? luckPairTokens(dA, dB, lang) : []
        const crossTag = cross.length ? ` | ${L('A×B 대운', 'A×B daeun')}: ${cross.join(', ')}` : ''
        out.push(`${L('대운', 'daeun')}: ${items.filter(Boolean).join(' | ')}${crossTag}`)
      },
      undefined
    )

    // C3 — 세운(지금 + 다음): 그 간지 × 각자 본명 관계 + 그 해 시작일의 각자 대운과의 관계.
    guard(
      'annual',
      () => {
        const at = windowAt((r) => yearWindows(r, tz), today)
        if (!at) return
        const yearsOf: PeriodWindow[] = [at.w, ...(at.next ? [at.next] : [])]
        out.push(
          `${L('세운', 'annual')} ${at.w.sajuYear} ${at.w.stem}${at.w.branch}${from(at.w.startDate)}${at.next ? next(`${at.next.sajuYear} ${at.next.stem}${at.next.branch}`, at.next.startDate) : ''}`
        )
        for (const y of yearsOf) {
          const ref = y === at.w ? today : y.startDate
          const parts = S.map((s) => {
            const dae = daeunAt(s, ref)
            const dTok = dae ? luckPairTokens(y, dae, lang) : []
            const dTail = dTok.length
              ? ` · ${L('대운', 'daeun')} ${dae!.stem}${dae!.branch}: ${dTok.join(', ')}`
              : ''
            return `${s.label} (${tg(s, y.stem, y.branch)}): ${relTail(s, y.stem, y.branch)}${dTail}`
          })
          out.push(`  ${y.stem}${y.branch} ${parts.join(' | ')}`)
        }
      },
      undefined
    )

    // C4 + C7 — 월운: 지금 월(시작일·다음 월) + 관계, 그 뒤 12개월 타임라인(첫 줄 = 다음 월).
    guard(
      'months',
      () => {
        const ws = monthTimelineWindows(today, tz, 365)
        const cur = ws.find((w) => w.isCurrent)
        const ahead = ws.filter((w) => !w.isCurrent)
        if (cur) {
          const nx = ahead[0]
          const began = cur.startDate === today ? L(' (오늘 시작)', ' (began today)') : ''
          out.push(
            `${L('월운', 'month')} ${cur.stem}${cur.branch}${from(cur.startDate)}${began}${nx ? next(`${nx.stem}${nx.branch}`, nx.startDate) : ''}`
          )
          out.push(
            `  ${cur.stem}${cur.branch} ${S.map((s) => `${s.label} (${tg(s, cur.stem, cur.branch)}): ${relTail(s, cur.stem, cur.branch)}`).join(' | ')}`
          )
        }
        // 향후 12개월은 맨 끝 == COUPLE MONTHS == 가 두 사람 칸을 나란히 싣는다.
      },
      undefined
    )
  }

  // ── 점성: 식(C5) · 느린 트랜짓(C6) · 정지 ──
  const astroSides = input.persons.map((p) => {
    if (!p.astro) return null
    const expanded = expandChartWithPoints(p.astro.chart, p.astro.latitude, p.astro.longitude)
    return {
      p,
      expanded,
      extraPoints: expanded.planets.filter((x): x is PlanetBase => EXTRA_POINT_NAMES.has(x.name)),
    }
  })
  if (astroSides[0] && astroSides[1]) {
    const A = astroSides as [
      NonNullable<(typeof astroSides)[0]>,
      NonNullable<(typeof astroSides)[0]>,
    ]

    // 사주도 있으면 자세한 줄은 따로 모은다(위 머리말).
    if (input.persons.every((p) => p.saju)) sky = detail

    // C5 — 식: 위치는 한 번, 접촉은 사람마다(eclipseRows 규칙 — 운명상담사와 같은 마스크).
    guard(
      'eclipses',
      () => {
        const inWindow = eclipseWindow(now, tz)
        if (!inWindow.length) return
        const contactsBy = A.map((a) =>
          eclipseContacts(
            a.expanded,
            inWindow.map(({ e }) => e),
            { placeUnreliable: a.p.placeUnreliable, timeUnknown: a.p.timeUnknown }
          )
        )
        sky.push(
          L(
            '일·월식 (향후 12개월; 본명 접촉 ≤3°; 식점 H = 그 사람 하우스):',
            "eclipses (next 12 months; natal contacts ≤3°; eclipse@H = that person's house):"
          )
        )
        for (const { e, day } of inWindow) {
          const sign = timingLabels.sign(SIGN_KO_TO_EN[e.sign] ?? e.sign, lang)
          const per = A.map((a, i) => {
            const cs = (contactsBy[i].get(e) ?? []).map((c) => formatEclipseContact(c, lang))
            const house = eclipseHouseOf(e, a.expanded, a.p.placeUnreliable)
            const houseTag = house > 0 ? ` (${L(`식점 H${house}`, `eclipse@H${house}`)})` : ''
            return `${a.p.label} ${cs.length ? cs.join(', ') : L('없음', 'none')}${houseTag}`
          })
          sky.push(`  ${day} ${eclipseKindLabel(e, lang)} ${sign} ${e.degree}°: ${per.join(' | ')}`)
        }
      },
      undefined
    )

    // C6 — 사람마다 느린 천체(목성~명왕성·교점) 오브 ≤3° 줄 + 12개월 정확 날짜. 정지는 한 번.
    let stationsLine: string | null = null
    for (const a of A) {
      const base = {
        chart: a.p.astro!.chart,
        extraPoints: a.extraPoints,
        timeZone: tz,
        today,
        placeUnreliable: a.p.placeUnreliable,
        timeUnknown: a.p.timeUnknown,
      }
      let rows: Awaited<ReturnType<typeof transitRowsFor>> = []
      try {
        rows = await transitRowsFor(
          { ...base, latitude: a.p.astro!.latitude, longitude: a.p.astro!.longitude },
          { slowOnly: true }
        )
      } catch (err) {
        degraded = true
        logger.warn('[compatTiming] slow transit rows failed', {
          err: err instanceof Error ? err.message : String(err),
        })
      }
      const tr = formatTransitRows(rows, lang, today).slice(1)
      const closest = sky === out ? tr : tr.slice(0, CLOSEST_TRANSITS)
      const further = tr.slice(closest.length)
      if (closest.length)
        out.push(
          further.length
            ? L(
                `${a.p.label} 느린 트랜짓 (오늘 오브가 가장 좁은 ${closest.length}개):`,
                `${a.p.label} slow transits (today's ${closest.length} closest):`
              )
            : L(
                `${a.p.label} 느린 트랜짓 (오브≤3° 오늘):`,
                `${a.p.label} slow transits (orb≤3° today):`
              ),
          ...closest
        )
      if (further.length)
        sky.push(
          L(
            `${a.p.label} 나머지 느린 트랜짓 (오브≤3° 오늘):`,
            `${a.p.label} other slow transits (orb≤3° today):`
          ),
          ...further
        )
      guard(
        'slow exacts',
        () => {
          const exacts = skyExactsFor(base, {
            slow: true,
            stations: stationsLine === null,
          })
          const ex = formatSlowExactsByBody(
            dropPrintedExacts(exacts.slow, printedExactKeys(rows, today)),
            lang
          )
          if (ex.length)
            sky.push(
              L(
                `${a.p.label} 느린 행성 정확각 (12개월, 천체별; R = 역행 통과):`,
                `${a.p.label} slow exacts (12 months, by body; R = retrograde pass):`
              ),
              ...ex
            )
          if (stationsLine === null) stationsLine = formatStationsLine(exacts.stations, lang) ?? ''
        },
        undefined
      )
      // 시간 미상 쪽 — ~달은 정확각 목록에서 빠지므로 범위 창으로(F2, 운명상담사와 같은 줄).
      // 범위는 그 사람 출생 tz 의 출생일 하루, 날짜는 궁합의 시계 하나(tz).
      if (a.p.timeUnknown)
        guard(
          '~Moon range windows',
          () => {
            const lines = formatMoonArcLines(
              moonArcHits({
                birthDate: a.p.birthDate,
                latitude: a.p.astro!.latitude,
                longitude: a.p.astro!.longitude,
                birthTz: a.p.birthTz,
                rowTz: tz,
                today,
              }),
              lang,
              a.p.label
            )
            if (lines.length) sky.push(...lines)
          },
          undefined
        )
    }
    if (stationsLine) out.push(stationsLine)
  }

  // ── 커플 달마다 — 지금 달 + 다음 12개월, 두 사람 칸(사주 사실 + 그달의 느린 행성) ──
  const [pa, pb] = input.persons
  if (pa.saju && pb.saju) {
    const rows = buildCoupleMonths(today, tz)
    const skyOf = (p: CompatTimingPerson) => {
      const { astro, placeUnreliable, timeUnknown } = p
      if (!astro) return undefined
      return guard(
        'couple months sky',
        () => slowExactsIn({ chart: astro.chart, placeUnreliable, timeUnknown }, rows, tz),
        undefined
      )
    }
    const natal = {
      a: { facts: pa.saju, gender: pa.gender },
      b: { facts: pb.saju, gender: pb.gender },
    }
    const block = guard(
      'couple months',
      () =>
        formatCoupleMonths(
          {
            rows,
            a: coupleNatalOf(natal.a),
            b: coupleNatalOf(natal.b),
            skyA: skyOf(pa),
            skyB: skyOf(pb),
          },
          lang,
          { love: input.love !== false, today }
        ),
      ''
    )
    if (block && out.length > 1) out.push(block)
  }

  return {
    text: out.length > 1 ? out.join('\n') : '',
    ...(detail.length ? { skyDetail: detail.join('\n') } : {}),
    degraded,
  }
}
