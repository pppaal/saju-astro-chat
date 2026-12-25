/**
 * 계산 원본 표의 서양 점성술 쪽 — 출생 차트(행성, 앵글, 하우스, 각도)와 시기(프로그레션, 프로펙션, 솔라 리턴,
 * 일생의 회귀, 느린 행성이 태어난 자리에 정확히 닿는 날). 값만 적는다.
 *
 * 태어난 시간을 모르면 행성은 그날 정오의 자리고 달은 그날 0시부터 23시 59분까지의 범위다. 시간이나 곳을 모르면
 * 상승점, 중천점, 하우스와 거기에 기대는 표가 없다(재료에부터 없다 — load.ts).
 */
import type { ReturnChart } from '@/lib/astrology/foundation/types'
import type { DayRange } from '@/lib/destiny/askedSpan'
import {
  eclipseContacts,
  eclipseHouseOf,
  eclipseKindLabel,
  eclipseWindow,
} from '@/lib/destiny/eclipseRows'
import { dayStartUtcMs } from '@/lib/destiny/fullDate'
import { milestoneName, type LifeMilestone } from '@/lib/destiny/lifeMap'
import { moonRangeOverBirthDay } from '@/lib/destiny/natalMoonRange'
import { hasHouses, type ProgressedRow, type RawPerson } from '@/lib/destiny/rawTables/load'
import {
  aspectName,
  bodyName,
  dignityName,
  houseName,
  houseSystemName,
  isRawAspect,
  isRawBody,
  L,
  NONE,
  placeName,
} from '@/lib/destiny/rawTables/words'
import { sheetLine, type SheetView } from '@/lib/destiny/sheetRows'
import { signWords, type SheetLang } from '@/lib/destiny/sheetWords'
import { FAST_BODIES, SLOW_PLANETS, type ExactHit } from '@/lib/destiny/skyScan'

const rangeName = ([from, to]: readonly [number, number], lang: SheetLang) =>
  `${placeName(from, lang)} ~ ${placeName(to, lang)}`

/** 북교점은 늘 거꾸로 간다 — 역행이라고 적지 않는다. */
const isBackward = (p: { name: string; retrograde?: boolean }) =>
  !!p.retrograde && p.name !== 'True Node'

/** 그날의 달 — 태어난 시간을 알면 null. */
function moonOfBirthDay(v: SheetView): readonly [number, number] | null {
  const { birthDate, birthTimeUnknown, latitude, longitude, timeZone } = v.person
  if (!birthTimeUnknown) return null
  const [year, month, date] = birthDate.split('-').map(Number)
  const got = moonRangeOverBirthDay({ year, month, date, latitude, longitude, timeZone })
  return got && [got.start.longitude, got.end.longitude]
}

/** 출생 차트. */
export function chartTable(v: SheetView, lang: SheetLang): string[] {
  const { sky } = v
  if (!sky) return []
  const { natal, _natalRaw: raw } = sky
  const housed = hasHouses(v)
  const moon = moonOfBirthDay(v)
  const rows = raw.planets.flatMap((p) =>
    sheetLine(`chart ${p.name}`, () => {
      const dignity = natal.planets.find((x) => x.name === p.name)?.dignity
      const turn = natal.signChanges?.[p.name]
      const unsure = p.name === 'Moon' && v.person.birthTimeUnknown
      // 달이 별자리를 넘는 날에는 품위도 하나가 아니다.
      const state = [
        isBackward(p) ? L(lang, 'retrograde', '역행') : '',
        dignity && !turn ? dignityName(dignity, lang) : '',
        turn
          ? L(
              lang,
              `in ${signWords(turn.to, lang)} from ${turn.at} that day`,
              `그날 ${turn.at}부터 ${signWords(turn.to, lang)}`
            )
          : '',
      ]
      return [
        `${bodyName(p.name, lang)}: ${unsure && moon ? rangeName(moon, lang) : placeName(p.longitude, lang)}`,
        ...(housed ? [houseName(p.house, lang)] : []),
        state.filter(Boolean).join(', ') || NONE,
      ].join(' | ')
    })
  )
  const aspects = [...sky.aspects.strong, ...sky.aspects.mid]
    .filter(
      (a) => isRawAspect(a.type) && !(v.person.birthTimeUnknown && [a.from, a.to].includes('Moon'))
    )
    .sort((a, b) => a.orb - b.orb)
    .flatMap((a) =>
      sheetLine(
        'chart aspect',
        () =>
          `${bodyName(a.from, lang)}-${bodyName(a.to, lang)} ${aspectName(a.type, lang)} ${a.orb.toFixed(1)}`
      )
    )
  const system = (raw.meta as { houseSystem?: string } | undefined)?.houseSystem ?? 'Placidus'
  return [
    L(
      lang,
      `[WESTERN BIRTH CHART] planet: sign and degree | ${housed ? 'house | ' : ''}state${v.person.birthTimeUnknown ? ' (places at noon of that day, the Moon from 0:00 to 23:59)' : ''}`,
      `[서양 점성술 출생 차트] 행성: 별자리 도수 | ${housed ? '하우스 | ' : ''}상태${v.person.birthTimeUnknown ? ' (그날 정오의 자리, 달은 0시부터 23시 59분까지)' : ''}`
    ),
    ...rows,
    ...(housed
      ? [
          `${bodyName('Ascendant', lang)}: ${placeName(raw.ascendant.longitude, lang)} | ${bodyName('MC', lang)}: ${placeName(raw.mc.longitude, lang)}`,
          `${L(lang, `House cusps (${houseSystemName(system, lang)})`, `하우스 시작(${houseSystemName(system, lang)})`)}: ${raw.houses.map((h, i) => `${i + 1} ${placeName(h.cusp, lang)}`).join(', ')}`,
        ]
      : []),
    ...(aspects.length
      ? [
          `${L(lang, 'Aspects (degrees from exact, smaller is stronger)', '각도(정확한 각에서 벗어난 도수, 작을수록 강함)')}: ${aspects.join(', ')}`,
        ]
      : []),
  ]
}

// ─── 시기 ─────────────────────────────────────────────────────────────────────────────

const progressedLine = (r: ProgressedRow, lang: SheetLang): string => {
  const at = (place: string, house: number | undefined) =>
    house ? `${place}, ${houseName(house, lang)}` : place
  const moon = typeof r.moon === 'number' ? placeName(r.moon, lang) : rangeName(r.moon, lang)
  return [
    L(lang, `${r.age}`, `${r.age}세`),
    at(moon, r.houses?.moon),
    at(placeName(r.sun, lang), r.houses?.sun),
  ].join(' | ')
}
/** 하루를 한 해로 센 자리. now = 지난 생일과 다음 생일의 것. */
export function progressedTable(raw: RawPerson, lang: SheetLang, now = false): string[] {
  const rows = (now ? raw.progressedNow : raw.progressed).map((r) => progressedLine(r, lang))
  const place = hasHouses(raw.view) ? L(lang, ', birth house', ', 출생 하우스') : ''
  return rows.length
    ? [
        L(
          lang,
          `[PROGRESSIONS${now ? ' AROUND NOW' : ''}, one day for one year] age on the birthday | Moon${place} | Sun${place}`,
          `[${now ? '지금 앞뒤의 ' : ''}프로그레션, 하루를 한 해로] 생일의 만 나이 | 달${place} | 태양${place}`
        ),
        ...rows,
      ]
    : []
}

/** 일생의 회귀 — 정확한 날, 여러 번이면 첫날과 끝날. */
export function returnsTable(v: SheetView, lang: SheetLang): string[] {
  const row = (m: LifeMilestone) =>
    `${milestoneName(m, lang)} ${m.exact}${m.lastExact === m.exact ? '' : `~${m.lastExact}`}`
  const rows = (v.map?.milestones ?? []).map(row)
  return rows.length
    ? [
        `${L(lang, '[RETURNS OF A LIFETIME] exact date, or first and last exact date', '[일생의 회귀] 정확한 날, 여러 번이면 첫날~끝날')}: ${rows.join(', ')}`,
      ]
    : []
}

/** 프로펙션 — 생일부터 한 해의 하우스와 그 별자리의 주인 행성. */
export function lordsTable({ lords }: Pick<RawPerson, 'lords'>, lang: SheetLang): string[] {
  return lords.length
    ? [
        L(
          lang,
          '[YEARLY HOUSE (PROFECTION)] age, from that birthday for a year | house | its sign | ruling planet',
          '[연주(프로펙션)] 만 나이, 그 생일부터 한 해 | 하우스 | 별자리 | 주인 행성'
        ),
        ...lords.map((x) =>
          [
            L(lang, `${x.age}`, `${x.age}세`),
            houseName(x.activatedHouse, lang),
            signWords(x.activatedSign, lang),
            bodyName(x.lordOfYear, lang),
          ].join(' | ')
        ),
      ]
    : []
}

/** 솔라 리턴 — 해마다 한 줄. */
export function solarReturnTable(charts: readonly ReturnChart[], lang: SheetLang): string[] {
  const rows = charts.flatMap((c) =>
    sheetLine('solar return', () => {
      const planets = c.planets
        .filter((p) => p.name !== 'True Node')
        .map(
          (p) =>
            `${bodyName(p.name, lang)} ${signWords(p.sign, lang)} ${houseName(p.house, lang)}${isBackward(p) ? L(lang, ' retrograde', ' 역행') : ''}`
        )
      return `${c.returnYear}${L(lang, '', '년')} | ${[
        ...(['Ascendant', 'MC'] as const).map(
          (k) =>
            `${bodyName(k, lang)} ${placeName((k === 'MC' ? c.mc : c.ascendant).longitude, lang)}`
        ),
        ...planets,
      ].join(', ')}`
    })
  )
  return rows.length
    ? [
        L(
          lang,
          '[SOLAR RETURN] from the birthday of that year for a year | its chart, with its own houses',
          '[솔라 리턴] 그해 생일부터 한 해 | 그 차트(하우스도 그 차트의 것)'
        ),
        ...rows,
      ]
    : []
}

/**
 * 정확히 닿는 날 — 지나는 행성마다 한 줄, 같은 자리와 각은 한 번만 적고 날짜를 잇는다. 닿지 않는 행성은 '-':
 * 줄이 없으면 없는 것인지 못 센 것인지 모른다(manifest 가 행성마다 한 줄을 찾는다).
 */
function contactRows(
  hits: readonly ExactHit[],
  bodies: readonly string[],
  lang: SheetLang
): string[] {
  return bodies.flatMap((body) =>
    sheetLine('exact days', () => {
      const by = new Map<string, string[]>()
      for (const h of hits.filter((x) => x.body === body && isRawAspect(x.aspect))) {
        const key = `${bodyName(h.target, lang)} ${aspectName(h.aspect, lang)}`
        by.set(key, [...(by.get(key) ?? []), h.ymd])
      }
      const days = [...by].map(([k, xs]) => `${k} ${xs.join(', ')}`).join(' / ')
      return `${bodyName(body, lang)}: ${days || NONE}`
    })
  )
}
/** 태어난 시간을 모르면 출생 행성의 자리가 그만큼 다르다 — 빠른 행성은 하루 이틀, 느린 행성은 몇 주까지. */
const contactHead = (
  { from, through }: DayRange,
  lang: SheetLang,
  { fast, noTime }: { fast: boolean; noTime: boolean }
) => {
  const off = fast
    ? L(lang, 'by a day or two', '하루 이틀')
    : L(lang, 'by days or a few weeks', '며칠에서 몇 주까지')
  const may = noTime
    ? L(
        lang,
        ` (birth time unknown: can differ ${off})`,
        `(태어난 시간을 몰라 ${off} 다를 수 있음)`
      )
    : ''
  return L(
    lang,
    `[TRANSITS${fast ? ' OF THE FAST PLANETS' : ''}, exact days ${from}~${through}] moving planet: birth planet, aspect, dates${may}`,
    `[${fast ? '빠른 행성의 ' : ''}트랜짓, 정확한 날 ${from}~${through}] 지나는 행성: 출생 행성 각도 날짜${may}`
  )
}
/** 느린 행성(fast 면 해, 수성, 금성, 화성)이 출생 행성에 정확히 닿는 날 — 하늘이 없거나 세지 못했으면 표도 없다. */
export function contactTable(
  { view: v }: Pick<RawPerson, 'view'>,
  hits: readonly ExactHit[] | null,
  span: DayRange,
  lang: SheetLang,
  fast = false
): string[] {
  if (!v.sky || !hits) return []
  const noTime = v.person.birthTimeUnknown
  return [
    contactHead(span, lang, { fast, noTime }),
    ...contactRows(hits, fast ? FAST_BODIES : SLOW_PLANETS, lang),
  ]
}

/** 앞으로 열두 달의 일식과 월식 — 자리, 출생 하우스, 3도 안으로 닿는 출생 행성. */
export function eclipseTable(
  { view: v, timeZone }: Pick<RawPerson, 'view' | 'timeZone'>,
  lang: SheetLang
): string[] {
  if (!v.sky) return []
  const { _chart: chart, natal } = v.sky
  const { placeUnreliable } = natal
  const window = eclipseWindow(new Date(dayStartUtcMs(v.today, timeZone)), timeZone)
  const touched = eclipseContacts(
    chart,
    window.map((w) => w.e),
    { placeUnreliable, timeUnknown: v.person.birthTimeUnknown }
  )
  const housed = hasHouses(v)
  const rows = window.flatMap(({ e, day }) =>
    sheetLine('eclipse', () =>
      [
        day,
        `${eclipseKindLabel(e, lang)}${L(lang, ' eclipse', '')}`,
        placeName(e.longitude, lang),
        ...(housed ? [houseName(eclipseHouseOf(e, chart, placeUnreliable), lang)] : []),
        (touched.get(e) ?? [])
          .filter((c) => isRawBody(c.point))
          .map(
            (c) => `${bodyName(c.point, lang)} ${aspectName(c.aspect, lang)} ${c.orb.toFixed(1)}`
          )
          .join(', ') || NONE,
      ].join(' | ')
    )
  )
  const house = housed ? L(lang, 'birth house | ', '출생 하우스 | ') : ''
  return rows.length
    ? [
        L(
          lang,
          `[ECLIPSES, next 12 months] date | kind | sign and degree | ${house}birth planets within 3 degrees (degrees from exact)`,
          `[일식과 월식, 앞으로 열두 달] 날짜 | 종류 | 별자리 도수 | ${house}3도 안의 출생 행성(정확한 각에서 벗어난 도수)`
        ),
        ...rows,
      ]
    : []
}
