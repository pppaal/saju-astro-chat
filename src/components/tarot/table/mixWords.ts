// src/components/tarot/table/mixWords.ts
//
// 섞고 놓는 동안 리더가 하는 말. 카드는 서버가 뽑으므로 "당신이 고른 카드"라고 하지 않는다 —
// 누르는 것은 뒷면의 자리일 뿐이다.

import { ackFor } from '@/lib/tarot/table/askBack'
import { nextSeat, type TableState } from '@/lib/tarot/table/machine'
import type { Pair } from '@/lib/tarot/table/types'

export interface MixLines {
  readonly say: Pair
  readonly how: Pair
}

/** 무엇으로 만지고 있나. calm = 움직임을 줄인 사람이라 섞기는 없고 고르기만 한다. */
export interface Hand {
  readonly mouse: boolean
  readonly calm: boolean
}

const CUT: MixLines = {
  say: { en: 'Cut the deck.', ko: '덱을 떼 주세요.' },
  how: {
    en: 'Lift some off the top, as many as you like.',
    ko: '위에서 원하는 만큼 들어 옮기세요.',
  },
}

const FIRST_CALM: Pair = {
  en: 'All 78 are here. Take any one.',
  ko: '78장이 다 있어요. 아무거나 한 장 고르세요.',
}
const FIRST_MOUSE: Pair = {
  en: 'Stir them around, then click one.',
  ko: '마우스로 섞은 다음 한 장을 누르세요.',
}
const FIRST: Pair = {
  en: 'Mix them with a finger, then tap one.',
  ko: '손가락으로 섞은 다음 한 장을 누르세요.',
}

const FAN_MOUSE: Pair = {
  en: 'Move along the fan, then click the one you want.',
  ko: '카드를 따라 움직이다가 마음 가는 한 장을 누르세요.',
}
const FAN: Pair = {
  en: 'Slide your finger along. Lift one out, or tap it.',
  ko: '손가락으로 쓸어 보다가 한 장을 뽑거나 누르세요.',
}

const tapOrClick = (en: (verb: string) => string, ko: string, { mouse }: Hand): Pair => ({
  en: en(mouse ? 'Click' : 'Tap'),
  ko,
})
const keepOn = (hand: Hand): Pair =>
  hand.calm
    ? FIRST_CALM
    : tapOrClick(
        (tap) => `${tap} any card, or keep mixing.`,
        '아무 카드나 누르거나, 더 섞어도 돼요.',
        hand
      )
const canSwap = (hand: Hand): Pair =>
  tapOrClick(
    (tap) => `${tap} a card you’ve placed to swap it.`,
    '놓은 카드를 누르면 바꿀 수 있어요.',
    hand
  )

const swapping = (hand: Hand): MixLines => ({
  say: { en: 'Which one instead?', ko: '어느 걸로 바꿀까요?' },
  how: tapOrClick(
    (tap) => `${tap} any card, and this one goes back.`,
    '아무 카드나 누르면 이 카드는 더미로 돌아가요.',
    hand
  ),
})

const allSet = (count: number, hand: Hand): MixLines =>
  count === 1
    ? {
        say: { en: 'There it is.', ko: '놓았어요.' },
        how: tapOrClick((tap) => `${tap} it if you’d like to swap it.`, '바꾸려면 누르세요.', hand),
      }
    : {
        say: { en: 'They’re all in place.', ko: '다 놓았어요.' },
        how: tapOrClick(
          (tap) => `${tap} one if you’d like to swap it.`,
          '바꾸고 싶은 카드가 있으면 누르세요.',
          hand
        ),
      }

const first = ({ told }: TableState, { calm, mouse }: Hand): MixLines => ({
  say: ackFor(told),
  how: calm ? FIRST_CALM : mouse ? FIRST_MOUSE : FIRST,
})

/** mixed = 이미 섞었거나 떼어 봤다. 그 전에는 방금 들은 말에 대꾸부터 한다. */
export function mixLines(state: TableState, mixed: boolean, hand: Hand): MixLines {
  if (state.deck === 'cut') return CUT
  if (state.swap !== null) return swapping(hand)
  const seat = nextSeat(state)
  if (seat === null) return allSet(state.count, hand)
  const say = state.seats[seat].pick
  if (state.deck === 'fan') return { say, how: hand.mouse ? FAN_MOUSE : FAN }
  if (seat > 0) return { say, how: canSwap(hand) }
  return mixed ? { say, how: keepOn(hand) } : first(state, hand)
}

const longest = (pairs: readonly Pair[]): Pair => ({
  en: pairs.reduce((a, b) => (b.en.length > a.length ? b.en : a), ''),
  ko: pairs.reduce((a, b) => (b.ko.length > a.length ? b.ko : a), ''),
})

/** 이 화면에서 나올 수 있는 가장 긴 말들. 이만큼 자리를 비워 두면 말이 바뀌어도 더미가 밀리지 않는다. */
export const roomFor = (state: TableState, hand: Hand): readonly MixLines[] => [
  first(state, hand),
  {
    say: longest(state.seats.map((seat) => seat.pick)),
    how: longest([keepOn(hand), canSwap(hand), hand.mouse ? FAN_MOUSE : FAN]),
  },
  swapping(hand),
  allSet(state.count, hand),
]
