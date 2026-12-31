/**
 * 사주 관계 — 원국 표에 따로따로 있는 글자들을 잇는다: 월지 속의 어느 글자가 천간에 나왔나(투출), 천간마다 어느 지지에
 * 뿌리가 있나(통근), 관성이 섞였나, 세 글자 합에서 하나가 빠진 것. 글자에서 센 사실만 적고 판정은 rulings 가 한다.
 *
 * 원국 표의 합충 줄과 공망은 되풀이하지 않는다. 월령은 월지의 본기로만 적는다 — 절입 뒤 며칠째인지로 사령을 가르는
 * 규칙은 엔진에 없다. 태어난 시간을 모르면 있는 세 기둥에서만 센다.
 */
import {
  bothClashName,
  natalExtras,
  natalPairs,
  sameName,
  trioName,
  TRIOS,
  type NatalExtras,
} from '@/lib/destiny/evidence/saju/meetings'
import { pairedYears } from '@/lib/destiny/evidence/saju/times'
import type { RawPerson } from '@/lib/destiny/rawTables/load'
import { L, pillarName, tenGodName } from '@/lib/destiny/rawTables/words'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import { sheetLine } from '@/lib/destiny/sheetRows'
import { elementOf, mainStem, type SheetLang, type SheetPillar } from '@/lib/destiny/sheetWords'
import { JIJANGGAN } from '@/lib/saju/constants'
import { presentPillars } from '@/lib/saju/stemBranchUtils'
import { calculateTonggeun } from '@/lib/saju/tonggeun'

type Layer = '정기' | '중기' | '여기'
/** 본기부터 — 격을 잡는 차례와 같다. */
const LAYERS: readonly Layer[] = ['정기', '중기', '여기']
export function layerName(layer: Layer, lang: SheetLang): string {
  const names = {
    정기: L(lang, 'main', '본기'),
    중기: L(lang, 'middle', '중기'),
    여기: L(lang, 'residual', '여기'),
  }
  return names[layer]
}
/** '시간'은 때로 읽히므로 '시 천간'이라 적는다. */
const stemAt = (k: SheetPillar, lang: SheetLang) =>
  `${pillarName(k, lang)}${L(lang, ' stem', ' 천간')}`
const branchAt = (k: SheetPillar, lang: SheetLang) =>
  `${pillarName(k, lang)}${L(lang, ' branch', '지')}`
const none = (lang: SheetLang) => L(lang, 'none', '없음')

/** 월지 속의 글자 가운데 일간이 아닌 천간에 나온 것 — 본기부터. */
export function shownFromMonth(pillars: SajuFacts['pillars']) {
  return LAYERS.flatMap((layer) => {
    const stem = JIJANGGAN[pillars.month.branch]?.[layer]
    const at = presentPillars(pillars).flatMap(([k, x]) =>
      k !== 'day' && x.stem === stem ? [k] : []
    )
    return stem && at.length ? [{ layer, stem, at }] : []
  })
}

function monthLine({ pillars }: SajuFacts, lang: SheetLang): string {
  const { branch } = pillars.month
  const main = mainStem(branch)
  const god = tenGodName(sibsinOf(pillars.day.stem, main), lang)
  const shown = shownFromMonth(pillars).map(({ stem, layer, at }) => {
    const where = at.map((k) => stemAt(k, lang)).join('·')
    return L(
      lang,
      `${stem} (${layerName(layer, lang)}) ${where}`,
      `${stem}(${layerName(layer, lang)}) ${where}`
    )
  })
  return [
    L(
      lang,
      `Month command: ${branch} (main ${main}, ${god})`,
      `월령: ${branch}(본기 ${main} ${god})`
    ),
    `${L(lang, 'its stems shown on top', '투출')}: ${shown.join(', ') || none(lang)}`,
  ].join(' | ')
}

/** 천간마다의 뿌리 — 엔진(calculateTonggeun)의 것을 본기부터. 글자가 다를 때만 그 글자를 적는다. */
function rootsLine({ pillars }: SajuFacts, lang: SheetLang): string {
  const cells = presentPillars(pillars).map(([k, { stem }]) => {
    const roots = calculateTonggeun(stem, pillars)
      .roots.map((r) => ({ ...r, layer: LAYERS.indexOf(r.type) }))
      .sort((a, b) => a.layer - b.layer)
      .map(({ pillar, type, hiddenStem }) => {
        const other = hiddenStem === stem ? '' : L(lang, ` (${hiddenStem})`, `(${hiddenStem})`)
        return `${branchAt(pillar, lang)} ${layerName(type, lang)}${other}`
      })
    return `${pillarName(k, lang)} ${stem} ${roots.join(', ') || none(lang)}`
  })
  const head = L(
    lang,
    'Roots (same element inside a branch; the letter only if it differs)',
    '통근(지지 속 같은 오행, 글자가 다르면 괄호에)'
  )
  return `${head}: ${cells.join(' | ')}`
}

/** 득지, 득세를 세는 수, 관살혼잡. 득령은 점수와 함께 판정 표에 있다. */
function countsLine({ pillars }: SajuFacts, lang: SheetLang): string {
  const day = pillars.day.stem
  const others = presentPillars(pillars).flatMap(([k, x]) => [
    ...(k === 'day' ? [] : [{ at: stemAt(k, lang), god: sibsinOf(day, x.stem) }]),
    { at: branchAt(k, lang), god: sibsinOf(day, mainStem(x.branch)) },
  ])
  const helps = others.filter(({ god }) => ['비견', '겁재', '편인', '정인'].includes(god))
  const rooted = Object.values(JIJANGGAN[pillars.day.branch] ?? {}).some(
    (s) => elementOf(s) === elementOf(day)
  )
  const officers = (['정관', '편관'] as const).flatMap((god) => {
    const at = others.filter((x) => x.god === god).map((x) => x.at)
    return at.length ? [`${tenGodName(god, lang)} ${at.join('·')}`] : []
  })
  const yes = (is: boolean) => (is ? L(lang, 'yes', '예') : L(lang, 'no', '아님'))
  return [
    `${L(lang, 'Day Master rooted in its own branch', '득지')}: ${yes(rooted)}`,
    L(
      lang,
      `Resource and Companion letters: ${helps.length} of the other ${others.length}`,
      `인성·비겁: 일간 말고 ${others.length}글자 가운데 ${helps.length}`
    ),
    `${L(lang, 'Direct Officer mixed with Seven Killings', '관살혼잡')}: ${[yes(officers.length === 2), ...officers].join(', ')}`,
  ].join(' | ')
}

/**
 * 세 글자 합에서 하나가 없는 것 — 다 모인 것은 원국 표에 있다. 빠진 글자가 오는 해는 방합만 적는다: 삼합이 완성되는
 * 해는 세운 표에 있다.
 */
function missingLine(raw: RawPerson, lang: SheetLang): string {
  const own = new Set(natalPairs(raw.view.saju!.natal).map(([, p]) => p.branch))
  const cells = TRIOS.flatMap((t) => {
    const [lost, more] = t.members.filter((m) => !own.has(m))
    if (!lost || more) return []
    const have = t.members.filter((m) => m !== lost).join('')
    const years =
      t.kind === '지지방합'
        ? pairedYears(raw).flatMap((y) => (y.branch === lost ? [y.year] : []))
        : []
    return [`${trioName(t, lang)} ${have}+${lost}${years.length ? ` ${years.join(', ')}` : ''}`]
  })
  const head = L(
    lang,
    'Combinations one letter short (+ the missing letter; for a season trine its years, for a trine see the YEARS table)',
    '한 글자 빠진 합(+빠진 글자; 방합은 그 글자의 해, 삼합의 해는 세운 표)'
  )
  return `${head}: ${cells.join(' | ') || none(lang)}`
}

/** 해가 원국 기둥과 같거나(복음) 천간과 지지가 함께 충인(반음) 것. 태어난 해가 연주와 같은 것은 당연해서 뺀다. */
function yearsLine(raw: RawPerson, lang: SheetLang): string {
  const { natal } = raw.view.saju!
  const years = pairedYears(raw)
    .filter((y) => y.age)
    .map((y) => ({ year: y.year, ...natalExtras(natal, y) }))
  const cell = (name: string, which: keyof Pick<NatalExtras, 'same' | 'both'>) => {
    const at = natalPairs(natal).flatMap(([k]) => {
      const hit = years.filter((y) => y[which].includes(k)).map((y) => y.year)
      return hit.length ? [`${pillarName(k, lang)}${L(lang, '', '주')} ${hit.join('·')}`] : []
    })
    return `${name} ${at.join(', ') || none(lang)}`
  }
  return `${L(lang, 'Years against a birth pillar', '해와 원국 기둥')}: ${cell(sameName(lang), 'same')} | ${cell(bothClashName(lang), 'both')}`
}

/** 아래 두 표가 함께 쓰는 말 — 성별을 몰라 대운 표가 없어도 달의 표는 이 말을 쓴다. 두 사람이면 앞사람의 표에만 둔다. */
const wordsLine = (lang: SheetLang) =>
  L(
    lang,
    'Terms: without "stem", a meeting is between branches; resentment between two times is not counted | half-trine = two letters of a trine, one of them 子, 午, 卯 or 酉; a trine or season trine needs all three | same pair (fu yin) = the same two letters, both clash (fan yin) = stems and branches clash together | a combination only means letters meet; transformation is checked only where SAJU RULINGS says so',
    '용어: 천간이라 적지 않은 것은 지지끼리, 두 시기 사이의 원진은 세지 않음 | 반합 = 子午卯酉가 낀 삼합의 두 글자, 삼합·방합은 세 글자가 다 모일 때만 | 복음 = 같은 간지, 반음 = 천간과 지지가 함께 충 | 합은 만남일 뿐, 합화는 사주 판정에 적은 것만 확인함'
  )

export function linksTable(raw: RawPerson, lang: SheetLang): string[] {
  const { facts } = raw.view.saju!
  const rows = [
    ...sheetLine('month command', () => monthLine(facts, lang)),
    ...sheetLine('roots', () => rootsLine(facts, lang)),
    ...sheetLine('counts', () => countsLine(facts, lang)),
    ...sheetLine('one letter short', () => missingLine(raw, lang)),
    ...sheetLine('years with the chart', () => yearsLine(raw, lang)),
  ]
  const head = L(
    lang,
    '[SAJU LINKS, facts counted from the letters; a branch counts by its main stem]',
    '[사주 관계, 글자에서 센 사실] 지지의 십신은 본기로 셈'
  )
  return rows.length ? [head, ...rows, ...(raw.second ? [] : [wordsLine(lang)])] : []
}
