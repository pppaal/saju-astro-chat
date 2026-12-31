/**
 * 시기 색인의 사실들 — 저마다 자기 첫날과 끝날(또는 그 하루)을 가진다. 표가 쓰는 엔진의 값과 이름을 그대로 읽어 한
 * 줄씩으로 만들 뿐이고, 좋고 나쁨도 점수도 없다.
 *
 * 경계는 저마다의 것이다: 세운은 입춘, 월운은 절기, 유년은 설, 유월은 음력 달, 프로펙션은 생일, 대운과 대한은 그 사람의
 * 날. 어느 것도 다른 것에 맞춰 자르거나 합치지 않는다. 계산할 수 없는 것(시간이나 성별을 모를 때, 켜지 않은 체계)은 없다.
 */
import { sajuTiming } from '@/lib/destiny/evidence/timingSaju'
import { addDaysYmd, civilBirthdayIn } from '@/lib/destiny/fullDate'
import { milestoneName } from '@/lib/destiny/lifeMap'
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import { aspectName, bodyName, houseName, isRawAspect, L } from '@/lib/destiny/rawTables/words'
import {
  changeName,
  palaceName,
  ziweiDecades,
  ziweiMonthsIn,
  ziweiYearsFrom,
} from '@/lib/destiny/rawTables/ziwei'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { ziweiYear, type ZiweiChart, type ZiweiLayer, type ZiweiTransformation } from '@/lib/ziwei'

/** 달의 줄에 서는 칸 셋과, 해의 줄에 서는 긴 것. */
export type TimingCell = 'long' | 'saju' | 'ziwei' | 'sky'
export interface TimingFact {
  from: string
  /** 없으면 하루의 일이다. */
  through?: string
  cell: TimingCell
  text: string
}
/** 이 동안에 하루라도 걸치는 것만. */
export interface TimingSpan {
  since: string
  last: string
}

/** 올해와 열 해 뒤까지 — 유년 표와 같다. */
const YEARS_AHEAD = 10

/** 지난 여섯 달(태어나기 전은 없다)부터, 해마다의 표가 모두 있는 마지막 해까지. */
export function timingSpan({ view, ziwei, monthsFrom }: RawPerson): TimingSpan {
  const ends = [
    Number(view.today.slice(0, 4)) + YEARS_AHEAD,
    ziwei && ziweiYearsFrom(ziwei, view.today).at(-1)?.lunarYear,
    view.saju && view.map?.years.at(-1)?.year,
  ].filter((y): y is number => typeof y === 'number')
  const { birthDate } = view.person
  return {
    since: monthsFrom > birthDate ? monthsFrom : birthDate,
    last: `${Math.min(...ends)}-12-31`,
  }
}

// ─── 자미두수 ───────────────────────────────────────────────────────────────────────────

/** 겹침을 적는 둘 — 화권과 화과의 겹침은 적지 않는다(자미두수 겹침 표와 같다). */
const MEETING: readonly string[] = ['lu', 'ji']
type Under = readonly [name: string, changes: readonly ZiweiTransformation[]]

/** '록' / 'Lu'. */
const shortChange = ({ transformation: t }: ZiweiTransformation, lang: SheetLang) => {
  const name = changeName(t, lang).split(' ')[0]
  return L(lang, name, name.slice(1))
}
/** '천이궁, 록 복덕(유년 기), 권 재백, 과 명, 기 관록' — 넷이 있는 타고난 궁. 괄호는 같은 궁에 이미 있는 록이나 기. */
function layerText(l: ZiweiLayer, under: readonly Under[], lang: SheetLang, love: boolean): string {
  const seat = (t: ZiweiTransformation) =>
    palaceName(t.palace, lang, love).replace(lang === 'ko' ? /궁$/ : / Palace$/, '')
  const changes = l.transformations.map((t) => {
    const shared = MEETING.includes(t.transformation.id)
      ? under.flatMap(([name, all]) =>
          all
            .filter((u) => MEETING.includes(u.transformation.id) && u.palace.id === t.palace.id)
            .map((u) => `${name} ${shortChange(u, lang)}`)
        )
      : []
    return `${shortChange(t, lang)} ${seat(t)}${shared.length ? `${L(lang, ' ', '')}(${shared.join('·')})` : ''}`
  })
  return `${palaceName(l.natalPalace, lang, love)}, ${changes.join(', ')}`
}

function ziweiTiming(raw: RawPerson, c: ZiweiChart, span: TimingSpan, lang: SheetLang) {
  const { view, monthsEnd } = raw
  const decades = ziweiDecades(c, view.person)
  const birth: Under = [L(lang, 'birth', '타고난'), c.transformations]
  const decadeOf = (year: number): Under[] =>
    decades
      .filter(({ decade: { lunarYears: y } }) => y.from <= year && year <= y.to)
      .map((l) => [L(lang, 'ten-year', '대한'), l.transformations])
  const fact = (l: ZiweiLayer, cell: TimingCell, name: string, under: Under[]): TimingFact[] => {
    const { from, to } = l.dates
    if (!from || !to || to < span.since || from > span.last) return []
    return [{ from, through: to, cell, text: `${name}${layerText(l, under, lang, view.who.love)}` }]
  }
  return [
    ...decades.flatMap((l) => fact(l, 'long', L(lang, 'Zi Wei ten years ', '대한 '), [birth])),
    ...ziweiYearsFrom(c, view.today).flatMap((l) =>
      fact(l, 'long', L(lang, 'Zi Wei year ', '유년 '), [birth, ...decadeOf(l.lunarYear)])
    ),
    ...ziweiMonthsIn(c, span.since, monthsEnd).flatMap((l) =>
      fact(l, 'ziwei', '', [
        birth,
        ...decadeOf(l.lunarYear),
        [L(lang, 'year', '유년'), ziweiYear(c, l.lunarYear).transformations],
      ])
    ),
  ]
}

// ─── 점성 ─────────────────────────────────────────────────────────────────────────────

/** 프로펙션 한 해 — 생일부터 다음 생일 전날까지. */
function yearlyHouses({ lords, view }: RawPerson, { since, last }: TimingSpan) {
  const [y, m, d] = view.person.birthDate.split('-').map(Number)
  const birthday = (age: number) => civilBirthdayIn(y + age, m, d)
  return lords
    .map((x) => ({ ...x, from: birthday(x.age), through: addDaysYmd(birthday(x.age + 1), -1) }))
    .filter((x) => x.through >= since && x.from <= last)
}

function skyTiming(raw: RawPerson, span: TimingSpan, lang: SheetLang): TimingFact[] {
  const { contacts, view } = raw
  const houses = yearlyHouses(raw, span)
  const seen = new Set<string>()
  const exact = (contacts ?? [])
    .filter((h) => isRawAspect(h.aspect) && h.ymd >= span.since)
    .map((h): TimingFact => {
      const key = `${h.body}|${h.target}|${h.aspect}`
      const again = seen.has(key) ? L(lang, ' again', ' 다시') : ''
      seen.add(key)
      const ruler = houses.find((x) => x.from <= h.ymd && h.ymd <= x.through)?.lordOfYear
      const [body, target] = [h.body, h.target].map(
        (b) => `${bodyName(b, lang)}${b === ruler ? '*' : ''}`
      )
      const angle = aspectName(h.aspect, lang).replace(/\(.*\)$/, '')
      return {
        from: h.ymd,
        cell: 'sky',
        text: `${L(lang, `${body} ${angle} ${target}`, `${body}-${target} ${angle}`)}${again}`,
      }
    })
  // 일생의 회귀 — 되풀이되면 첫날에 한 번 적고 마지막 날을 붙인다.
  const returns = (view.map?.milestones ?? [])
    .filter((m) => m.lastExact >= span.since && m.exact <= span.last)
    .map(
      (m): TimingFact => ({
        from: m.exact,
        cell: contacts ? 'sky' : 'long',
        text: `${milestoneName(m, lang)}${m.lastExact === m.exact ? '' : L(lang, ` (last ${m.lastExact})`, `(마지막 ${m.lastExact})`)}`,
      })
    )
  return [
    ...houses.map(({ from, through, ...x }) => {
      const [house, ruler] = [houseName(x.activatedHouse, lang), bodyName(x.lordOfYear, lang)]
      const text = L(
        lang,
        `profection ${house}, ruler ${ruler}`,
        `프로펙션 ${house}, 주인 ${ruler}`
      )
      return { from, through, cell: 'long' as const, text }
    }),
    ...exact,
    ...returns,
  ]
}

/** 한 사람의 시기 — 시작하는 날의 차례로. */
export function timingFacts(raw: RawPerson, lang: SheetLang): TimingFact[] {
  const span = timingSpan(raw)
  return [
    ...sajuTiming(raw, span, lang),
    ...(raw.ziwei ? ziweiTiming(raw, raw.ziwei, span, lang) : []),
    ...(raw.view.sky ? skyTiming(raw, span, lang) : []),
  ].sort((a, b) => a.from.localeCompare(b.from))
}
