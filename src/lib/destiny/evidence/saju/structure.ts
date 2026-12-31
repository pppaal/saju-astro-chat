/**
 * 격국의 판정 — 무엇을 보고 정했고 얼마나 확실한지, 성격 · 파격, 일간이 끼인 합이 화하는지. 엔진(geokguk.ts)이 내린
 * 답만 읽는다. 엔진의 까닭 글은 그대로 쓰지 않는다: 좋고 나쁨이 섞였고, 없는 비겁을 '제어'한다고 적기도 한다. 그 요인이
 * 실제로 본 글자만 적는다(FACTORS).
 */
import { layerName, shownFromMonth } from '@/lib/destiny/evidence/saju/links'
import { elementNameOfKo, L, structureName, tenGodName } from '@/lib/destiny/rawTables/words'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import { mainStem, wordOf, type SheetLang } from '@/lib/destiny/sheetWords'
import { determineGeokgukAdvanced, evaluateHwagiGeokguk } from '@/lib/saju/geokguk'
import { STEM_COMBINE } from '@/lib/saju/relationTables'
import { presentPillars } from '@/lib/saju/stemBranchUtils'

type Pillars = SajuFacts['pillars']
type Structure = ReturnType<typeof determineGeokgukAdvanced>
type Words = readonly [en: string, ko: string]
const say = ([en, ko]: Words, lang: SheetLang) => L(lang, en, ko)

/** 십신의 무리 — 강약의 항목 이름과 같은 말. */
const GROUP: Readonly<Record<string, Words>> = {
  인성: ['Resource', '인성'],
  비겁: ['Companions', '비겁'],
  식상: ['Output', '식상'],
  재성: ['Wealth', '재성'],
  관성: ['Officers', '관성'],
}
export const groupName = (ko: string, lang: SheetLang) =>
  say(wordOf(GROUP, ko, 'ten god group'), lang)

const SURE: Readonly<Record<string, Words>> = {
  high: ['certainty high', '확신 높음'],
  medium: ['certainty medium', '확신 중간'],
  low: ['certainty low', '확신 낮음'],
}
const STATUS: Readonly<Record<string, Words>> = {
  성격: ['formed', '성격(이뤄짐)'],
  파격: ['broken', '파격(깨짐)'],
  반성반파: ['partly formed', '반성반파(일부만 이뤄짐)'],
}

/** 요인 하나가 본 것 — 어느 십신이 몇 개 이상인가(0 은 하나도 없음). 십신 둘이면 어느 하나가. */
interface Factor {
  gods: readonly string[]
  least: number
}
const factor = (gods: string, least: number): Factor => ({ gods: gods.split(' '), least })
const FACTORS: Readonly<Record<string, Factor>> = {
  '편인(도식) 없음': factor('편인', 0),
  '편인(도식)이 식신을 극함': factor('편인', 1),
  '편관 과다로 식신 소모': factor('편관', 2),
  '편인 없어 상관 보존': factor('편인', 0),
  '상관견관 - 관성 손상': factor('정관', 1),
  '비겁 과다로 재성 분탈': factor('비견 겁재', 2),
  '겁재 과다로 재성 분탈': factor('겁재', 2),
  '관성이 비겁 제어': factor('관성', 1),
  '식신이 편관 제어(식신제살)': factor('식신', 1),
  '칠살 과다, 제어 없음': factor('편관', 3),
  '편인이 식신 파괴': factor('편인', 1),
  관살혼잡: factor('편관', 1),
  상관견관: factor('상관', 1),
  '인성 보호': factor('정인', 1),
  '재성이 인성 파괴': factor('편재 정재', 2),
  '편인도식 - 식신 손상': factor('식신', 1),
  관인상생: factor('정관', 1),
  '재성으로 설기': factor('재성', 1),
  '비겁 과다로 재성 분탈 위험': factor('비겁', 4),
}
/** 격의 이름과 같은 말이라 적지 않는다('식신격'에 '식신 존재'). */
const OWN_NAME = / 존재$/
function factorText(engine: string, lang: SheetLang): string {
  const { gods, least } = wordOf(FACTORS, engine, 'structure factor')
  const name = gods
    .map((g) => (Object.hasOwn(GROUP, g) ? groupName(g, lang) : tenGodName(g, lang)))
    .join(L(lang, ' or ', '이나 '))
  if (!least) return L(lang, `no ${name}`, `${name} 없음`)
  if (least === 1) return L(lang, `${name} present`, `${name} 있음`)
  return L(lang, `${least} or more ${name}`, `${name} ${least} 이상`)
}

/** 종격은 이름이 무엇을 따르는지 말한다. */
const FOLLOWS: Readonly<Record<string, string>> = {
  종강격: '인성',
  종왕격: '비겁',
  종아격: '식상',
  종재격: '재성',
  종살격: '관성',
}
/** 월지 자체로 정해지는 격 — 戊 · 己 는 화의 자리(巳 · 午)를 쓰므로 '같은 오행의 달'이라 적지 않는다. */
const OWN_MONTH: Readonly<Record<string, Words>> = {
  건록격: ["the month branch is the Day Master's Lu seat", '월지가 일간의 건록 자리'],
  양인격: ["the month branch is the Day Master's Blade seat", '월지가 일간의 양인 자리'],
  월겁격: ['the main stem of the month branch is Rob Wealth', '월지 본기가 겁재'],
}
/** 무엇을 보고 그 격으로 정했나. */
function basis(g: Structure, pillars: Pillars, lang: SheetLang): string {
  const main = mainStem(pillars.month.branch)
  if (g.primary === '잡기격')
    return L(lang, 'only Companions show from the month branch', '월지에서 투출한 것이 비겁뿐')
  switch (g.category) {
    case '정격': {
      if (g.fallback)
        return L(
          lang,
          `only from ${main} (main) in the month branch, nothing shown sets it`,
          `월지 본기 ${main}만 보고 정함(격이 될 투출 없음)`
        )
      const god = g.primary.replace(/격$/, '')
      const hit = shownFromMonth(pillars).find((x) => sibsinOf(pillars.day.stem, x.stem) === god)
      if (!hit) throw new Error(`structure without its stem: ${g.primary}`)
      return L(
        lang,
        `${hit.stem} (${layerName(hit.layer, lang)}) of the month branch is shown`,
        `월지 ${hit.stem}(${layerName(hit.layer, lang)}) 투출`
      )
    }
    case '비격':
      return say(wordOf(OWN_MONTH, g.primary, 'own month'), lang)
    case '종격': {
      const group = groupName(wordOf(FOLLOWS, g.primary, 'followed group'), lang)
      return L(
        lang,
        `the chart leans far enough to follow ${group}`,
        `${group} 쪽을 따를 만큼 치우침`
      )
    }
    case '화기격국':
      return L(lang, 'every condition of transformation is met', '합화 조건을 다 갖춤')
    default:
      return L(
        lang,
        "six or more letters of the Day Master's element",
        '일간의 오행이 여섯 글자 이상'
      )
  }
}

export function structureLine(pillars: Pillars, lang: SheetLang): string {
  const g = determineGeokgukAdvanced(pillars)
  const label = L(lang, 'Structure', '격국')
  if (g.primary === '미정')
    return `${label}: ${L(lang, 'the rules give none', '규칙으로 정해지지 않음')}`
  // 잡기격의 성패는 엔진에 규칙이 없다(어느 사주든 같은 값이 나온다).
  const status = g.primary === '잡기격' ? undefined : g.statusResult
  const factors = (xs: readonly string[]) =>
    xs
      .filter((x) => !OWN_NAME.test(x))
      .map((x) => factorText(x, lang))
      .join(', ')
  const sides = (['positive', 'negative'] as const).flatMap((side) => {
    const got = status ? factors(status.factors[side]) : ''
    const name = side === 'positive' ? L(lang, 'for', '받침') : L(lang, 'against', '걸림')
    return got ? [`${name}: ${got}`] : []
  })
  const state = status
    ? [
        say(wordOf(STATUS, status.status, 'structure state'), lang),
        ...(sides.length ? sides : [L(lang, 'nothing for or against found', '받침도 걸림도 없음')]),
      ].join('; ')
    : L(lang, 'no rule for formed or broken', '성패 규칙 없음')
  return [
    `${label}: ${structureName(g.primary, lang)}`,
    `${say(wordOf(SURE, g.confidence, 'certainty'), lang)}, ${basis(g, pillars, lang)}`,
    state,
  ].join(' | ')
}

/** 월지의 투출이 아니라 사주 전체가 치우쳐 정해지는 격인가 — 엔진의 용신은 이 격을 보지 않고 정해진다. */
export const isOuter = (pillars: Pillars): boolean =>
  ['종격', '화기격국', '특수격국'].includes(determineGeokgukAdvanced(pillars).category)

/** 일간이 끼인 천간합 — 화하는 조건을 엔진이 다 보는 것은 이것뿐이다. 합이 없으면 ''. */
export function transformLine(pillars: Pillars, lang: SheetLang): string {
  const { stem } = pillars.day
  const hap = STEM_COMBINE.find(({ pair }) => pair.includes(stem))!
  const partner = hap.pair.find((s) => s !== stem)!
  if (!presentPillars(pillars).some(([, x]) => x.stem === partner)) return ''
  const { possible, conditions: c } = evaluateHwagiGeokguk(pillars)
  const el = elementNameOfKo(hap.element, lang)
  const missing = [
    ...(c.adjacentPartner ? [] : [L(lang, 'the partner next to it', '바로 옆의 짝')]),
    ...(c.monthSupport ? [] : [L(lang, `a month of ${el}`, `${el}의 달`)]),
    ...(c.noBreaker ? [] : [L(lang, 'fewer stems controlling it', '극하는 천간 하나까지')]),
    ...(c.dominant
      ? []
      : [L(lang, `five ${el} letters counting hidden stems`, `지장간까지 ${el} 다섯`)]),
  ]
  const lacks = missing.join(L(lang, '; ', ', '))
  return L(
    lang,
    `Day Master's combination ${hap.pair.join('')} (${el}): ${possible ? 'every condition to transform is met' : `does not transform, lacking: ${lacks}`}`,
    `일간의 합 ${hap.pair.join('')}(${el}): ${possible ? '합화 조건을 다 갖춤' : `합화 아님, 모자란 조건: ${lacks}`}`
  )
}
