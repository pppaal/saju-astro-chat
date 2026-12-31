/**
 * 용신의 판정 — 어느 방법으로 골랐고, 조후나 억부 하나만 보면 무엇이며, 희신 · 기신 · 구신이 용신과 어떤 사이인가.
 * 고르는 것은 엔진(yongsin.ts)이다. 억부 하나만의 답은 엔진이 따로 내보내지 않아 같은 규칙으로 다시 읽는다 — 어긋나면
 * 테스트가 말한다(조후로 고른 사주에서는 희신이 곧 억부의 답이다).
 */
import { groupName, isOuter } from '@/lib/destiny/evidence/saju/structure'
import { elementNameOfKo, L, methodName } from '@/lib/destiny/rawTables/words'
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import type { SheetLang } from '@/lib/destiny/sheetWords'
import { FIVE_ELEMENT_RELATIONS } from '@/lib/saju/constants'
import { getStemElement } from '@/lib/saju/stemBranchUtils'
import { strengthClassOf } from '@/lib/saju/strengthScore'
import type { FiveElement } from '@/lib/saju/types'
import type { YongsinResult } from '@/lib/saju/yongsin'

const {
  생하는관계: FEEDS,
  생받는관계: FED_BY,
  극하는관계: CONTROLS,
} = FIVE_ELEMENT_RELATIONS as Record<string, Record<FiveElement, FiveElement>>
/** 조후를 앞세우는 필요도(selectJohuYongsin). */
const SEASON_FIRST = 4

/** 억부만으로 고른 답 — 강하면 식상, 아니면 인성(selectEokbuYongsin). */
export const byStrengthAlone = (day: FiveElement, strong: boolean): FiveElement =>
  (strong ? FEEDS : FED_BY)[day]

/** 그 오행이 일간에게 무엇인가 — 십신의 무리. */
const groupOf = (day: FiveElement, e: FiveElement): string => {
  if (e === day) return '비겁'
  if (FEEDS[day] === e) return '식상'
  if (FEEDS[e] === day) return '인성'
  return CONTROLS[day] === e ? '재성' : '관성'
}
/** 그 오행이 용신과 어떤 사이인가. */
function toUse(e: FiveElement, use: FiveElement, lang: SheetLang): string {
  if (FEEDS[e] === use) return L(lang, 'feeds the helpful element', '용신을 생함')
  if (FEEDS[use] === e) return L(lang, 'fed by the helpful element', '용신이 생함')
  if (CONTROLS[e] === use) return L(lang, 'controls the helpful element', '용신을 극함')
  return L(lang, 'controlled by the helpful element', '용신이 극함')
}

/** 고른 방법과, 그 방법이 본 것. */
function methodText({ yongsinType, primaryYongsin: use, kibsin }: YongsinResult, lang: SheetLang) {
  const name = (e: FiveElement) => elementNameOfKo(e, lang)
  const method = methodName(yongsinType, lang)
  // 통관은 극하는 쪽 → 용신 → 극받는 쪽이라, 부딪치는 둘은 용신의 앞과 뒤다. 병약의 병은 기신이다.
  if (yongsinType === '통관용신')
    return L(
      lang,
      `${method} (${name(FED_BY[use])}, ${name(FEEDS[use])})`,
      `${method}(${name(FED_BY[use])}·${name(FEEDS[use])} 사이)`
    )
  if (yongsinType === '병약용신' && kibsin)
    return L(
      lang,
      `${method} (three or more ${name(kibsin)})`,
      `${method}(${name(kibsin)} 셋 이상)`
    )
  return method
}

export function helpfulLines(facts: SajuFacts, lang: SheetLang): string[] {
  const { pillars, yongsin: y, johuYongsin: season, strengthLevel5 } = facts
  if (!y || !strengthLevel5) return []
  const day = getStemElement(pillars.day.stem)
  const use = y.primaryYongsin
  const name = (e: FiveElement) => elementNameOfKo(e, lang)
  const grouped = (e: FiveElement) => {
    const group = groupName(groupOf(day, e), lang)
    return L(lang, `${name(e)} (${group})`, `${name(e)}(${group})`)
  }
  const alone = byStrengthAlone(day, strengthClassOf(strengthLevel5) === 'strong')
  const need = season && `${L(lang, 'need', '필요도')} ${season.rating}/5`
  const setAside =
    season && season.rating >= SEASON_FIRST
      ? L(lang, 'set aside: it controls a weak Day Master', '약한 일간을 극해 쓰지 않음')
      : L(lang, `goes first from ${SEASON_FIRST}`, `${SEASON_FIRST}부터 우선`)
  const first = y.yongsinType === '조후용신'
  const same = alone === use && (!season || season.primaryYongsin === use)
  const chosen = [
    `${L(lang, 'Helpful element', '용신')} ${grouped(use)}: ${methodText(y, lang)}${first && need ? `, ${need}` : ''}`,
    ...(season && !first
      ? [
          `${L(lang, 'by season alone', '조후로는')} ${name(season.primaryYongsin)}, ${need} (${setAside})`,
        ]
      : []),
    ...(y.yongsinType === '억부용신'
      ? []
      : [`${L(lang, 'by strength alone', '억부로는')} ${name(alone)}`]),
    same ? L(lang, 'the same answer', '답이 같음') : L(lang, 'the answers differ', '답이 다름'),
    ...(isOuter(pillars)
      ? [L(lang, 'chosen without looking at this structure', '이 격국은 보지 않고 고름')]
      : []),
  ]
  // 희신만 용신과의 사이를 적는다 — 생하는 짝도 극하는 짝도 나온다. 기신 · 구신은 무엇에 드는지만.
  const second = y.secondaryYongsin
  const others = [
    second &&
      `${L(lang, 'Second helpful', '희신')} ${grouped(second)}, ${toUse(second, use, lang)}`,
    y.kibsin && `${L(lang, 'unhelpful', '기신')} ${grouped(y.kibsin)}`,
    y.gusin && `${L(lang, 'feeds the unhelpful:', '구신')} ${grouped(y.gusin)}`,
  ]
  return [chosen.join(' | '), others.filter(Boolean).join(' | ')]
}
