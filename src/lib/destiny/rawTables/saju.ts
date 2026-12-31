/**
 * 계산 원본 표의 사주 쪽 — 원국, 대운, 세운, 월운, 일진. 값만 적는다: 뜻풀이, 충고, 좋고 나쁨은 없다.
 *
 * 시기의 줄은 모두 같은 칸이다(간지 · 십신 · 십이운성 · 십이신살 · 원국과 만나는 글자) — 칸 이름은 표의 머리
 * 한 줄이 말하고 줄마다 되풀이하지 않는다. 한 글자에 여러 관계가 겹치면 글자를 한 번만 적는다('월·일 申 육합·형·파').
 */
import { dayPillarOf } from '@/lib/calendar-engine/dayFacts'
import type { PeriodWindow } from '@/lib/calendar-engine/periodPillars'
import type { EvidenceLevel } from '@/lib/config/counselorVariant'
import { lastAndNextCivilBirthday, weekdayOf } from '@/lib/destiny/fullDate'
import type { LifeCycle, LifeYear } from '@/lib/destiny/lifeMap'
import { natalBalanceStability, natalPillarStability } from '@/lib/destiny/natalStability'
import { periodRelations } from '@/lib/destiny/periodFacts'
import {
  elementName,
  elementNameOfKo,
  L,
  letterName,
  methodName,
  NONE,
  pairName,
  PEACH_BLOSSOM,
  pillarName,
  relationName,
  stageName,
  starName,
  strengthName,
  structureName,
  tenGodName,
} from '@/lib/destiny/rawTables/words'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import { sheetLine, type SheetView } from '@/lib/destiny/sheetRows'
import {
  elementOf,
  mainStem,
  SHEET_ELEMENTS,
  SHEET_PILLARS,
  type SheetElement,
  type SheetLang,
  type SheetPillar,
} from '@/lib/destiny/sheetWords'
import {
  annotateShinsal,
  getTwelveStage,
  pickTwelveSingle,
  toSajuPillarsLike,
} from '@/lib/saju/shinsal'

type Pillars = SajuFacts['pillars']

const factsOf = (v: SheetView): SajuFacts => {
  if (!v.saju) throw new Error('raw saju table without saju')
  return v.saju.facts
}
/** 있는 기둥만 — 태어난 시간을 모르면 시주는 없다. */
const present = (pillars: Pillars) =>
  SHEET_PILLARS.flatMap((k) => {
    const x = pillars[k]
    return x ? [{ k, stem: x.stem, branch: x.branch, hidden: x.jijanggan }] : []
  })
const joined = (ks: readonly SheetPillar[], lang: SheetLang) =>
  ks.map((k) => pillarName(k, lang)).join('·')

// ─── 원국 ─────────────────────────────────────────────────────────────────────────────

/** 짝과 결혼에만 관한 신살. 도화는 어른의 다른 사이(친구, 동업)에서는 남는다 — 눈에 띈다는 뜻으로도 쓴다. */
const PARTNER_STARS: ReadonlySet<string> = new Set(['홍염살', '고신살', '과숙살'])
const GROWN_STARS: ReadonlySet<string> = new Set([...PARTNER_STARS, '도화살'])
const STAR_OF_STAGE: Readonly<Record<string, string>> = { 임관: '건록', 왕지: '제왕' }

/** 십이신살 한 칸 — 도화(년살)는 만 18세 미만에게 없다. */
const spiritOf = (v: SheetView, branch: string, lang: SheetLang): string => {
  const spirit = pickTwelveSingle(factsOf(v).pillars.day!.branch, branch)
  return !spirit || (v.who.young && spirit === PEACH_BLOSSOM) ? NONE : starName(spirit, lang)
}

/** 기둥마다의 신살 — 다른 칸에 이미 있는 것(십이운성의 건록·제왕, 년살인 도화, 공망, 원진)은 뺀다. */
export function starsByPillar(v: SheetView): Partial<Record<SheetPillar, string[]>> {
  const { pillars } = factsOf(v)
  const raw = (k: SheetPillar) => {
    const x = pillars[k]
    return x ? { heavenlyStem: { name: x.stem }, earthlyBranch: { name: x.branch } } : null
  }
  const noted = annotateShinsal(
    toSajuPillarsLike({
      yearPillar: raw('year'),
      monthPillar: raw('month'),
      dayPillar: raw('day'),
      timePillar: raw('time'),
    } as Parameters<typeof toSajuPillarsLike>[0])
  )
  return Object.fromEntries(
    present(pillars).map(({ k, branch }) => {
      const at = noted.byPillar?.[k]
      const elsewhere = new Set(['공망살', '원진살', '도화살'])
      const stage = STAR_OF_STAGE[getTwelveStage(pillars.day!.stem, branch)]
      if (stage) elsewhere.add(stage)
      if (pickTwelveSingle(pillars.day!.branch, branch) !== PEACH_BLOSSOM)
        elsewhere.delete('도화살')
      const hidden = v.who.young ? GROWN_STARS : v.who.love ? null : PARTNER_STARS
      const names = [...(at?.lucky ?? []), ...(at?.generalShinsal ?? [])].filter(
        (s) => !elsewhere.has(s) && !hidden?.has(s)
      )
      return [k, [...new Set(names)]]
    })
  )
}

/** 원국 안에서 만나는 글자 하나 — 기둥은 연, 월, 일, 시 차례. */
export interface NatalMeeting {
  kind: string
  at: SheetPillar[]
  letters: string
  /** 합이 되는 오행('목'). */
  element?: string
}
/** 원국 안에서 만나는 글자들. 공망은 따로 적는다. */
export function natalMeetings(v: SheetView): NatalMeeting[] {
  const { relations, pillars } = factsOf(v)
  const stems = new Set(['천간합', '천간충'])
  return relations
    .filter((r) => r.kind !== '공망')
    .map((r) => {
      const at = SHEET_PILLARS.filter((k) => r.pillars?.includes(k) && pillars[k])
      const letters = at.map((k) => (stems.has(r.kind) ? pillars[k]!.stem : pillars[k]!.branch))
      return {
        // 두 글자만 모인 삼합은 반합이다.
        kind: r.kind === '지지삼합' && at.length === 2 ? '반합' : r.kind,
        at,
        letters: letters.join(''),
        element: /(?:합화|\()([목화토금수])\)?$/.exec(r.detail ?? '')?.[1],
      }
    })
}
/** '월·시 庚乙 합(금)'. */
export function natalMeetingText(m: NatalMeeting, lang: SheetLang): string {
  const el = m.element && elementNameOfKo(m.element, lang)
  const into = el ? L(lang, ` (${el})`, `(${el})`) : ''
  return `${joined(m.at, lang)} ${m.letters} ${relationName(m.kind, lang)}${into}`
}

function usefulLine(v: SheetView, lang: SheetLang, evidence?: EvidenceLevel): string {
  const { yongsin: y, johuYongsin: season } = factsOf(v)
  if (!v.saju?.natal.roles)
    return L(
      lang,
      'Helpful element: not known, the hour of birth can make it any of the five',
      '용신: 모름(태어난 시간에 따라 다섯 오행 모두 될 수 있음)'
    )
  if (!y) return ''
  const el = (ko: string) => elementNameOfKo(ko, lang)
  const seasonal = [season?.primaryYongsin, season?.secondaryYongsin].flatMap((x) =>
    x ? [el(x)] : []
  )
  // 구신은 기신을 생하지 않는 사주도 많다 — 지금의 영어 이름은 근거 구성에서만 고친다.
  const rival = evidence === undefined ? 'feeds the unhelpful' : 'second unhelpful'
  return [
    `${L(lang, 'Helpful element', '용신')}: ${el(y.primaryYongsin)}${L(lang, ` (${methodName(y.yongsinType, lang)})`, `(${methodName(y.yongsinType, lang)})`)}`,
    y.secondaryYongsin && `${L(lang, 'second helpful', '희신')}: ${el(y.secondaryYongsin)}`,
    y.kibsin && `${L(lang, 'unhelpful', '기신')}: ${el(y.kibsin)}`,
    y.gusin && `${L(lang, rival, '구신')}: ${el(y.gusin)}`,
    seasonal.length && `${L(lang, 'for the season of birth', '조후용신')}: ${seasonal.join(', ')}`,
  ]
    .filter(Boolean)
    .join(' | ')
}

function voidLine(v: SheetView, lang: SheetLang): string {
  const { gongmang, pillars } = factsOf(v)
  if (!gongmang?.length) return ''
  const hit = present(pillars)
    .filter((x) => x.k !== 'day' && gongmang.includes(x.branch))
    .map((x) => `${pillarName(x.k, lang)} ${x.branch}`)
  const inside = hit.length
    ? L(lang, ` (in the chart: ${hit.join(', ')})`, `(원국: ${hit.join(', ')})`)
    : ''
  return `${L(lang, 'Void letters', '공망')}: ${gongmang.join('')}${inside}`
}

/**
 * 겉의 글자에는 하나도 없는데 지지 안에 숨어 있는 오행 — '금 0'만 적으면 답이 '금이 없다'고 한다. 숨어 있지도 않으면 ''.
 */
export function hiddenElement(v: SheetView, element: SheetElement, lang: SheetLang): string {
  const { pillars, fiveElements } = factsOf(v)
  if (fiveElements[element]) return ''
  const at = present(pillars)
    .filter((x) => x.hidden.some((stem) => elementOf(stem) === element))
    .map((x) => x.k)
  return at.length
    ? L(
        lang,
        ` (hidden inside the ${joined(at, lang)} branch)`,
        `(${joined(at, lang)}지 안에 숨어 있음)`
      )
    : ''
}

/** 원국 — 기둥 넷과 그 아래 몇 줄. */
export function natalTable(v: SheetView, lang: SheetLang, evidence?: EvidenceLevel): string[] {
  const { pillars, dayMaster, strengthLevel5, geokguk, fiveElements } = factsOf(v)
  const day = pillars.day!
  const god = (stem: string) => tenGodName(sibsinOf(day.stem, stem), lang)
  const stars = starsByPillar(v)
  const rows = present(pillars).flatMap(({ k, stem, branch, hidden }) =>
    sheetLine(`pillar ${k}`, () => {
      const up = k === 'day' ? L(lang, 'Day Master', '일간') : god(stem)
      // 이름이 표에 없는 신살은 그것만 빠진다.
      const named = stars[k]?.flatMap((s) => sheetLine('star', () => starName(s, lang)))
      return [
        `${pillarName(k, lang)}${L(lang, '', '주')}: ${pairName(stem, branch, lang, true)}`,
        `${up} / ${god(mainStem(branch))}`,
        hidden.map((h) => `${h} ${god(h)}`).join(', '),
        stageName(getTwelveStage(day.stem, branch), lang),
        spiritOf(v, branch, lang),
        named?.join(', ') || NONE,
      ].join(' | ')
    })
  )
  // 표의 '년살'은 도화를 가리키는 다른 이름이다 — 어른에게만 한 번 적는다.
  const spirit = v.who.young
    ? L(lang, 'twelve spirit', '십이신살')
    : L(lang, 'twelve spirit (Year Star = Peach Blossom)', '십이신살(년살 = 도화)')
  return [
    L(
      lang,
      `[SAJU BIRTH CHART] pillar: pair | ten god of the stem / of the branch | stems hidden in the branch | stage | ${spirit} | stars`,
      `[사주 원국] 기둥: 간지 | 천간 십신 / 지지 십신 | 지장간(십신) | 십이운성 | ${spirit} | 신살`
    ),
    ...rows,
    [
      L(
        lang,
        `Day Master: ${dayMaster.name} ${letterName(dayMaster.name, lang)}`,
        `일간: ${dayMaster.name}(${dayMaster.yinYang}${elementName(elementOf(dayMaster.name), lang)})`
      ),
      ...sheetLine('strength', () =>
        strengthLevel5
          ? `${L(lang, 'strength', '신강약')}: ${strengthName(strengthLevel5, lang)}`
          : ''
      ),
      ...sheetLine('structure', () =>
        geokguk ? `${L(lang, 'structure', '격국')}: ${structureName(geokguk, lang)}` : ''
      ),
    ].join(' | '),
    `${L(lang, 'Elements counted', '오행')}: ${SHEET_ELEMENTS.map((e) => `${elementName(e, lang)} ${fiveElements[e]}${hiddenElement(v, e, lang)}`).join(', ')}`,
    ...sheetLine('helpful element', () => usefulLine(v, lang, evidence)),
    ...sheetLine('void letters', () => voidLine(v, lang)),
    ...sheetLine(
      'relations inside',
      () =>
        `${L(lang, 'Relations inside the chart', '원국 합충')}: ${
          natalMeetings(v)
            .map((m) => natalMeetingText(m, lang))
            .join(', ') || NONE
        }`
    ),
  ]
}

/** 태어난 시간을 몰라 달라질 수 있는 사주의 값 — 바뀌는 시각을 아는 것은 시각과 함께. */
export function hourChanges(v: SheetView, lang: SheetLang): string[] {
  const { birthDate, timeZone, longitude, sex } = v.person
  const input = { birthDate, timeZone, longitude, gender: sex ?? ('male' as const) }
  const { pillars } = natalPillarStability(input)
  const { stable, elements } = natalBalanceStability(input)
  const helpful = stable
    ? L(
        lang,
        'strength and structure may change with the hour, the helpful element stays the same',
        '신강약과 격국은 태어난 시간에 따라 달라질 수 있음(용신은 어느 시간이든 같음)'
      )
    : L(
        lang,
        `strength, structure and the helpful element may change with the hour (helpful elements that come up: ${elements.map((e) => elementNameOfKo(e, lang)).join(', ')})`,
        `신강약, 격국, 용신은 태어난 시간에 따라 달라질 수 있음(나올 수 있는 용신: ${elements.join(', ')})`
      )
  const moved = pillars.map((x) => {
    const [stem, branch] = [...x.alt]
    const alt = pairName(stem, branch, lang)
    return x.altBefore
      ? L(
          lang,
          `the ${pillarName(x.pillar, lang)} pillar is ${alt} if born before ${x.switchHm}`,
          `${x.switchHm} 전에 태어났으면 ${pillarName(x.pillar, lang)}주는 ${alt}`
        )
      : L(
          lang,
          `the ${pillarName(x.pillar, lang)} pillar is ${alt} if born at ${x.switchHm} or later`,
          `${x.switchHm}부터 태어났으면 ${pillarName(x.pillar, lang)}주는 ${alt}`
        )
  })
  return [helpful, ...moved]
}

// ─── 시기의 줄 ─────────────────────────────────────────────────────────────────────────

/** 원국과 만나는 글자 — '월·일 申 육합·형·파, 시 乙 합, 공망'. 없으면 '-'. */
function relationCell(v: SheetView, stem: string, branch: string, lang: SheetLang): string {
  const by = new Map<string, { at: SheetPillar[]; char: string }>()
  let empty = false
  for (const r of periodRelations(v.saju!.natal, stem, branch)) {
    if (r.kind === '공망') {
      empty = true
      continue
    }
    const key = `${r.natalChar}|${r.kind}`
    const hit = by.get(key) ?? { at: [], char: r.natalChar }
    if (!hit.at.includes(r.natalPillar)) hit.at.push(r.natalPillar)
    by.set(key, hit)
  }
  // 같은 글자, 같은 기둥에서 일어나는 관계는 한 번에.
  const letters = new Map<string, string[]>()
  for (const [key, { at, char }] of by) {
    const where = `${joined(at, lang)} ${char}`
    const name = relationName(key.slice(char.length + 1), lang)
    letters.set(where, [...(letters.get(where) ?? []), name])
  }
  return (
    [
      ...[...letters].map(([where, names]) => `${where} ${[...new Set(names)].join('·')}`),
      ...(empty ? [relationName('공망', lang)] : []),
    ].join(', ') || NONE
  )
}

/** 시기 하나의 칸들 — 간지 | 십신 | 십이운성 | 십이신살 | 원국과 만나는 글자. */
function periodCells(
  v: SheetView,
  { stem, branch }: { stem: string; branch: string },
  lang: SheetLang,
  full = false
): string {
  const day = factsOf(v).pillars.day!.stem
  const god = (s: string) => tenGodName(sibsinOf(day, s), lang)
  return [
    pairName(stem, branch, lang, full),
    `${god(stem)}/${god(mainStem(branch))}`,
    stageName(getTwelveStage(day, branch), lang),
    spiritOf(v, branch, lang),
    relationCell(v, stem, branch, lang),
  ].join(' | ')
}
const cellNames = (lang: SheetLang) =>
  L(
    lang,
    'pair | ten god of the stem/of the branch | stage | twelve spirit | relations with the birth pillars',
    '간지 | 천간 십신/지지 십신 | 십이운성 | 십이신살 | 원국과 합충'
  )

/** 태어난 시간을 모르면 날짜가 얼마나 다를 수 있는지 그 칸에 적는다 — 트랜짓 표의 것과 섞이지 않게. */
export const cycleHead = ({ birthTimeUnknown: noTime }: SheetView['person'], lang: SheetLang) =>
  L(
    lang,
    `[TEN-YEAR CYCLES] age on the first and last day | dates${noTime ? ' (birth time unknown: up to two months earlier or later)' : ''} | ${cellNames(lang)}`,
    `[대운] 첫날과 끝날의 만 나이 | 기간${noTime ? '(태어난 시간을 몰라 두 달까지 다를 수 있음)' : ''} | ${cellNames(lang)}`
  )
export function cycleRow(v: SheetView, c: LifeCycle, lang: SheetLang): string {
  const age = (ymd: string) => ageOn(v.person.birthDate, ymd)
  const ages = `${age(c.from)}~${age(c.through)}${L(lang, '', '세')}`
  return `${ages} | ${c.from}~${c.through} | ${periodCells(v, c, lang, true)}`
}
/** 그날의 만 나이. */
export const ageOn = (birthDate: string, ymd: string): number =>
  Number(lastAndNextCivilBirthday(birthDate, ymd).last.slice(0, 4)) - Number(birthDate.slice(0, 4))

/** 목성과 토성이 그해 지나는 하우스 — '목성 2→3, 토성 11→12'(역행으로 되돌아가면 4→3). */
const housesCell = (y: LifeYear, lang: SheetLang): string => {
  const at = (name: string, hs?: readonly number[]) =>
    hs?.length ? [`${name} ${hs.join('→')}`] : []
  return [
    ...at(L(lang, 'Jupiter', '목성'), y.jupiter),
    ...at(L(lang, 'Saturn', '토성'), y.saturn),
  ].join(', ')
}
const hasHouseCells = (years: readonly LifeYear[]) => years.some((y) => y.jupiter?.length)

/** 해마다 — 사주의 해(입춘부터) 한 줄. 점성술만이면 달력의 해와 하우스만. */
export const yearHead = (v: SheetView, years: readonly LifeYear[], lang: SheetLang) => {
  const houses = hasHouseCells(years)
    ? L(lang, 'birth houses Jupiter and Saturn pass through', '목성·토성이 지나는 출생 하우스')
    : ''
  return v.saju
    ? `${L(lang, '[YEARS] year (from early February, about the 4th), age turned that year', '[세운] 해(입춘, 2월 4일쯤부터) 그해 생일에 되는 만 나이')} | ${[cellNames(lang), houses].filter(Boolean).join(' | ')}`
    : `${L(lang, '[YEARS] year, age turned that year', '[해] 해, 그해 생일에 되는 만 나이')} | ${houses}`
}
export function yearRow(v: SheetView, y: LifeYear, lang: SheetLang): string {
  const cells = [
    ...(y.stem && y.branch ? [periodCells(v, { stem: y.stem, branch: y.branch }, lang)] : []),
    housesCell(y, lang),
  ].filter(Boolean)
  return `${y.year} ${L(lang, `age ${y.age}`, `${y.age}세`)} | ${cells.join(' | ')}`
}

export const monthHead = (lang: SheetLang) =>
  L(lang, `[MONTHS] dates | ${cellNames(lang)}`, `[월운] 기간 | ${cellNames(lang)}`)
export const monthRow = (v: SheetView, w: PeriodWindow, lang: SheetLang): string =>
  `${w.startDate}~${w.endDate} | ${periodCells(v, w, lang)}`

export const dayHead = (lang: SheetLang) =>
  L(lang, `[DAYS] date | ${cellNames(lang)}`, `[일진] 날짜 | ${cellNames(lang)}`)
export const dayRow = (v: SheetView, ymd: string, lang: SheetLang): string =>
  `${ymd}${L(lang, ` ${weekdayOf(ymd, lang)}`, `(${weekdayOf(ymd, lang)})`)} | ${periodCells(v, dayPillarOf(ymd), lang)}`
