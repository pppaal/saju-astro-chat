// src/lib/tarot/table/seats.ts
//
// 질문에 맞는 자리 이름. 질문과 장수가 같으면 언제나 같은 이름이라, 서버와 화면이 따로 불러도 어긋나지
// 않는다(뽑기 · 재시도 · 저장이 모두 이 함수를 부른다).

import { kindOf, type QuestionKind } from './topic'
import type { Pair, Seat } from './types'

type SeatName = readonly [id: string, en: string, ko: string, forEn: string]

/** 처음 세 자리. 한 장만 뽑으면 마지막 것을 쓴다. */
const FIRST_THREE: Record<QuestionKind, readonly [SeatName, SeatName, SeatName]> = {
  stayOrGo: [
    ['stay', 'If you stay', '그대로 있으면', 'staying'],
    ['look', 'If you look', '움직여 보면', 'looking around'],
    ['tips', 'What tips it', '결정을 가르는 것', 'what tips it'],
  ],
  choice: [
    ['go', 'If you go for it', '해 본다면', 'going for it'],
    ['leave', 'If you leave it', '그냥 둔다면', 'leaving it'],
    ['tips', 'What tips it', '결정을 가르는 것', 'what tips it'],
  ],
  love: [
    ['you', 'Your side', '내 쪽', 'your side'],
    ['between', 'Between you', '둘 사이', 'the space between you'],
    ['helps', 'What helps now', '지금 도움이 되는 것', 'what helps now'],
  ],
  single: [
    ['you', 'Where you are', '지금의 나', 'where you are'],
    ['way', 'What’s in the way', '막고 있는 것', 'what’s in the way'],
    ['opens', 'What opens things up', '문을 여는 것', 'what opens things up'],
  ],
  work: [
    ['stands', 'Where it stands', '지금 상황', 'where it stands'],
    ['way', 'What’s in the way', '막고 있는 것', 'what’s in the way'],
    ['helps', 'What helps now', '지금 도움이 되는 것', 'what helps now'],
  ],
  money: [
    ['pinches', 'Where it pinches', '빠듯한 곳', 'where it pinches'],
    ['behind', 'What’s behind it', '그 뒤에 있는 것', 'what’s behind it'],
    ['loosens', 'What loosens it', '숨통을 틔우는 것', 'what loosens it'],
  ],
  outcome: [
    ['bring', 'What you bring', '내가 가진 것', 'what you bring'],
    ['way', 'What’s in the way', '막고 있는 것', 'what’s in the way'],
    ['leans', 'Where it leans', '기우는 쪽', 'where it leans'],
  ],
  open: [
    ['carry', 'What you carry', '지고 있는 것', 'what you’re carrying'],
    ['shifting', 'What’s shifting', '달라지고 있는 것', 'what’s shifting'],
    ['hear', 'What to hear', '들어야 할 말', 'what you need to hear'],
  ],
}

const UNDER: SeatName = ['under', 'What’s under it', '그 밑에 있는 것', 'what’s underneath it']
const CAN_HELP: SeatName = ['canHelp', 'What can help', '도움이 될 것', 'what can help']
const PUT_DOWN: SeatName = ['putDown', 'What to put down', '내려놓을 것', 'what to put down']
const NO_CHANGE: SeatName = [
  'noChange',
  'If nothing changes',
  '이대로 간다면',
  'if nothing changes',
]
/** 앞의 세 자리와 뜻이 겹치는 이름을 대신한다. */
const HOLD_ON: SeatName = ['holdOn', 'What to hold on to', '붙잡고 갈 것', 'what to hold on to']
const UNSAID: SeatName = [
  'unsaid',
  'What you haven’t said',
  '아직 말 못 한 것',
  'what you haven’t said',
]

/** 4~7번째 자리. */
function extrasFor(kind: QuestionKind): readonly SeatName[] {
  const helpTaken = kind === 'love' || kind === 'work'
  const stayTaken = kind === 'stayOrGo' || kind === 'choice'
  return [UNDER, helpTaken ? HOLD_ON : CAN_HELP, PUT_DOWN, stayTaken ? UNSAID : NO_CHANGE]
}

export const MAX_SEATS = 7

const EVERY_NAME = new Set(
  [
    ...Object.values(FIRST_THREE).flat(),
    UNDER,
    CAN_HELP,
    PUT_DOWN,
    NO_CHANGE,
    HOLD_ON,
    UNSAID,
  ].flatMap(([, en, ko]) => [en, ko])
)
/** 저장된 리딩이 이 상에서 온 것인지는 자리 이름으로 안다. 스프레드 id 와 제목은 예전 화면의 것과 같다. */
export const isTableSeat = (name: string): boolean => EVERY_NAME.has(name)

/** 앞의 두 자리가 서로 다른 길이고, 셋째 카드가 그 사이에서 결정을 가르는 판인가. */
export const isTwoWay = (seats: readonly Pick<Seat, 'id'>[]): boolean =>
  seats.length === 3 && seats[2].id === 'tips'

function pickLine([, en, ko, forEn]: SeatName, at: number, count: number): Pair {
  if (count === 1) return { en: `One card, for ${forEn}.`, ko: `한 장이면 돼요. ‘${ko}’ 자리예요.` }
  if (at === 0) return { en: `First, one for ${forEn}.`, ko: `먼저 한 장, ‘${ko}’ 자리예요.` }
  if (at === count - 1)
    return { en: `Last one, for ${forEn}.`, ko: `마지막 한 장, ‘${ko}’ 자리예요.` }
  return { en: `Now one for ${forEn}.`, ko: `이번엔 ‘${ko}’ 자리예요.` }
}

export function seatsFor(question: string, count: number): Seat[] {
  const n = Math.max(1, Math.min(MAX_SEATS, Math.floor(count) || 1))
  const kind = kindOf(question)
  const three = FIRST_THREE[kind]
  // 두 갈래 질문의 두 장은 두 갈래를, 그 밖의 두 장은 첫 자리와 답을 본다.
  const twoSided = kind === 'stayOrGo' || kind === 'choice'
  const names: readonly SeatName[] =
    n === 1
      ? [three[2]]
      : n === 2
        ? [three[0], three[twoSided ? 1 : 2]]
        : [...three, ...extrasFor(kind)].slice(0, n)
  return names.map((name, i) => ({
    id: name[0],
    name: { en: name[1], ko: name[2] },
    pick: pickLine(name, i, n),
  }))
}
