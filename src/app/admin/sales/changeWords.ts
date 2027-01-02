// "AI가 바꾼 것"의 말: 바꾼 뒤 어떻게 됐나, 멈췄던 때. 결과는 코드가 숫자로 정한 것만 쓴다 (verdict.ts).

import { CARD_NAME } from '@/lib/sales/cards'
import { servedValue } from '@/lib/sales/levers'
import { PLACE_NAME, VERDICT_NAME, VERDICT_WHY } from '@/lib/sales/names'
import {
  CARD_PLACES,
  COUNTED_IDS,
  PLACES,
  type CardChange,
  type CardCount,
  type CountedId,
  type Place,
  type SalesReport,
  type SalesState,
  type Side,
  type Span,
} from '@/lib/sales/types'
import { socialDayKey } from '@/lib/social/dayKey'
import { cardCountText, countText, dayText } from './words'

export const WHAT_IT_MAY =
  'AI는 미리 써 둔 것 가운데서만 골라요. 값, 상품, 결제, 크레딧은 못 바꿔요. 하루에 하나, 한 주에 둘까지만 바꿔요. 나빠져서 되돌리는 것은 빼고요.'

/** 여섯 자리 가운데 지금 값이 바뀐 것인 자리와 그 변경. store.ts 의 undoChange 와 같은 규칙. */
export function standingChange(state: SalesState, place: Place): CardChange | undefined {
  const change = state.changes.find((c) => c.place === place && !c.undoneAt)
  return change && state.cards[place] === change.to ? change : undefined
}

export function changesHint(state: SalesState): string {
  const standing = PLACES.filter((place) => standingChange(state, place))
  if (standing.length > 2) return `사이트와 글에서 ${standing.length}곳을 바꿔 뒀어요.`
  if (standing.length > 0) {
    return `바꿔 둔 곳: ${standing.map((place) => PLACE_NAME[place]).join(', ')}.`
  }
  return state.changes.length > 0 ? '지금은 모두 처음 그대로예요.' : '아직 바꾼 게 없어요.'
}

/** 날짜 때문에, 또는 2027 리포트를 안 팔아서 골라 둔 것과 다르게 나갈 때만. */
export function servedInstead(
  state: SalesState,
  place: Place,
  now: string,
  yearOnSale: boolean
): string | null {
  const kept = state.cards[place]
  const served = servedValue(place, kept, socialDayKey(new Date(now)), yearOnSale)
  if (served === kept) return null
  const why = yearOnSale ? '2027 글의 때가 지나서' : '2027 리포트를 지금 안 팔아서'
  return `${why} 지금은 ‘${CARD_NAME[served]}’로 나가요.`
}

const isCounted = (id: string): id is CountedId => (COUNTED_IDS as string[]).includes(id)

/** 본 사람과 누른 사람. 글은 누르는 것이 없어서 세지 않는다. */
export function shownText(report: SalesReport, state: SalesState, place: Place): string | null {
  const value = state.cards[place]
  // 한 줄이 없으면 볼 것도 없다.
  if (!isCounted(value) || value === 'year_none') return null
  return cardCountText(report.cards[value] satisfies CardCount)
}

const sideText = ({ seen, pressed }: Side): string =>
  pressed === 'none'
    ? `온 사람 ${countText(seen, '명')}`
    : `본 사람 ${countText(seen, '명')}, 누른 사람 ${countText(pressed, '명')}`

/** 바꾼 뒤 어떻게 됐나. */
export function verdictText({ verdict, place }: CardChange): string {
  if (!verdict) return '결과는 아직 세는 중이에요.'
  const { is, because, before, after } = verdict
  const what =
    (CARD_PLACES as string[]).includes(place) || place === 'year_top' ? '누른 사람이' : ''
  const head = is === 'more' || is === 'fewer' ? `${what || '온 사람이'} ${VERDICT_NAME[is]}.` : ''
  const numbers = `전: ${sideText(before)}. 뒤: ${sideText(after)}.`
  if (head) return `${head} ${numbers}`
  const why = is === 'cannot_tell' ? ` ${VERDICT_WHY[because]}` : ''
  const sides = because === 'numbers' ? ` ${numbers}` : ''
  return `${VERDICT_NAME[is]}.${why}${sides}`
}

/** 지난 기록 끝에 붙는 말. */
export function endedText(change: CardChange): string | null {
  if (!change.undoneAt) return null
  const day = dayText(change.undoneAt)
  return change.verdict?.is === 'fewer' ? `${day}에 줄어서 스스로 되돌림` : `${day}에 되돌림`
}

export const pauseText = ({ from, to }: Span): string =>
  dayText(from) === dayText(to) ? dayText(from) : `${dayText(from)}~${dayText(to)}`
