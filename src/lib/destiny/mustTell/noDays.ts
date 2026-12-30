/**
 * 날을 하나도 말하지 않는 질문인가 — 병과 수술과 치료, 임신, 투자와 내기, 집에서의 폭력, 헤어질지 말지. 답의 규칙
 * (counselorRules 의 NEVER)이 막는 일이라 코드도 물은 달의 하루하루를 덧붙이지 않는다(rawTables/extras). 다른 질문은 가르지
 * 않는다. 늘 있는 표는 그대로다. 순수.
 */
import type { TimeText } from '@/lib/destiny/lifeYearQuery'
import { isBetting, isParting } from '@/lib/destiny/mustTell/kind'
import { asksOfChildren, isUnwell, isViolent, notOurs } from '@/lib/destiny/mustTell/notOurs'

const isSure = (text: string): boolean =>
  notOurs(text) === 'body' ||
  [isUnwell, asksOfChildren, isBetting, isParting].some((is) => is(text))

/** 바로 앞 질문까지 본다 — '그럼 5월은요?'. 폭력은 앞의 어느 질문에 있었어도 남는다. */
export function getsNoDays(texts: readonly TimeText[]): boolean {
  const said = texts.map((t) => (typeof t === 'string' ? t : t.text))
  return said.some(isViolent) || said.slice(0, 2).some(isSure)
}
