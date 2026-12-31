/**
 * 때와 때가 만나는 글자 — 대운 안에서 그 대운과 만나는 해, 해 안에서 그 해와 만나는 달. 대운 · 세운 · 월운 표는 저마다
 * 원국과의 만남만 싣는다: 여기서는 그 표들에 없는 것만 적는다. 만나지 않는 때는 적지 않는다.
 *
 * 해는 입춘부터, 달은 절기부터다(표의 기간 그대로). 대운은 그 사람의 날에 바뀌므로 한 해가 두 대운에 걸치면 양쪽에
 * 별표와 함께 적는다. 말의 뜻은 '사주 관계' 표가 한 번 적는다.
 */
import { metTogether, natalExtraTexts, type Pair } from '@/lib/destiny/evidence/saju/meetings'
import type { LifeCycle, LifeYear } from '@/lib/destiny/lifeMap'
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import { ageOn } from '@/lib/destiny/rawTables/saju'
import { L } from '@/lib/destiny/rawTables/words'
import { sheetLine } from '@/lib/destiny/sheetRows'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { yearPillarOfSajuYear } from '@/lib/saju/datePillars'

const none = (lang: SheetLang) => L(lang, 'none', '없음')
const filled = (head: string, rows: string[]) => (rows.length ? [head, ...rows] : [])
/** 만나는 때만 — '2028 형·파, 2030 천간합'. */
const listOf = (hits: ReadonlyArray<readonly [when: string, names: readonly string[]]>) =>
  hits.flatMap(([when, names]) => (names.length ? [`${when} ${names.join('·')}`] : [])).join(', ')

const hasPair = (y: LifeYear): y is LifeYear & Pair => !!y.stem && !!y.branch
/** 표에 있는 해. 점성만이면 간지가 없다. */
export const pairedYears = (raw: Pick<RawPerson, 'view'>) =>
  (raw.view.map?.years ?? []).filter(hasPair)

export function cyclesWithYears(raw: RawPerson, lang: SheetLang): string[] {
  const { person, saju, map } = raw.view
  const { natal } = saju!
  const years = pairedYears(raw)
  const row = (c: LifeCycle, own: ReadonlyArray<LifeYear & Pair>) => {
    const met = listOf(
      own.map((y) => {
        const part = y.from < c.from || y.through > c.through
        return [`${y.year}${part ? '*' : ''}`, metTogether(natal, c, y, lang)]
      })
    )
    const ages = `${ageOn(person.birthDate, c.from)}~${ageOn(person.birthDate, c.through)}`
    return [
      `${ages}${L(lang, '', '세')} ${c.stem}${c.branch}`,
      ...natalExtraTexts(natal, c, lang),
      met || none(lang),
    ].join(' | ')
  }
  return filled(
    L(
      lang,
      '[TEN-YEAR CYCLES WITH YEARS, only the years that meet their cycle] * = the cycle changes during that year',
      '[대운과 세운, 그 대운과 만나는 해만] * = 대운이 바뀌는 해라 일부만'
    ),
    (map?.cycles ?? []).flatMap((c) => {
      const own = years.filter((y) => y.from <= c.through && y.through >= c.from)
      return own.length ? sheetLine('cycle with years', () => row(c, own)) : []
    })
  )
}

const MONTHS_EN = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
/** 그 절기월이 시작하는 달력의 달 — 해가 바뀐 뒤(소한부터 입춘 전)는 해까지. */
function monthLabel(startDate: string, sajuYear: number, lang: SheetLang): string {
  const [year, month] = startDate.split('-').map(Number)
  const name = L(lang, MONTHS_EN[month - 1], `${month}월`)
  if (year === sajuYear) return name
  return L(lang, `${name} ${year}`, `${year}년 ${name}`)
}

export function yearsWithMonths(raw: RawPerson, lang: SheetLang): string[] {
  const { natal } = raw.view.saju!
  const row = (year: number) => {
    const months = raw.months.filter((m) => m.sajuYear === year)
    const pair = yearPillarOfSajuYear(year)
    const met = listOf(
      months.map((m) => [
        monthLabel(m.startDate, year, lang),
        [...metTogether(natal, pair, m, lang), ...natalExtraTexts(natal, m, lang)],
      ])
    )
    return `${year} ${pair.stem}${pair.branch} | ${met || none(lang)}`
  }
  return filled(
    L(
      lang,
      '[YEARS WITH MONTHS, only the months that meet their year] a month is named by the month it starts in (dates: MONTHS table); a meeting with the birth chart is one that table leaves out',
      '[세운과 월운, 그해와 만나는 달만] 달은 절기월이 시작하는 달(날짜는 월운 표). 원국이라 적은 것은 월운 표에 없는 만남'
    ),
    [...new Set(raw.months.map((m) => m.sajuYear))].flatMap((year) =>
      sheetLine('year with months', () => row(year))
    )
  )
}
