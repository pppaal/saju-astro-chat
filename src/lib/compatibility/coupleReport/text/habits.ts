/** Money, family and who goes first: the last row of "A normal week", whichever is rarest. */
import type { MoneyType } from '../facts/habits'
import type { Row } from './fill'

export interface MoneyRow {
  lines: readonly [Row, Row]
  /** Both have this habit. */
  both: Row
}

export const MONEY: Readonly<Record<MoneyType, MoneyRow>> = {
  steady: {
    lines: [
      [
        '{N} knows what the trip costs before it’s booked.',
        '{N}은 예약도 하기 전에 여행 경비를 다 알아요.',
      ],
      ['{N} has the spreadsheet. It has tabs.', '{N}에게는 엑셀 표가 있어요. 탭도 여러 개예요.'],
    ],
    both: [
      'You both know what the trip costs before it’s booked. The numbers match.',
      '둘 다 예약도 하기 전에 여행 경비를 알아요. 숫자도 똑같고요.',
    ],
  },
  mixed: {
    lines: [
      [
        '{N} is fine with the budget, except for that one dinner.',
        '{N}도 그 예산에 찬성이에요. 그 저녁 한 끼만 빼고요.',
      ],
      [
        '{N} saves for months and then buys the good one.',
        '{N}은 몇 달을 모았다가 제일 좋은 걸 사요.',
      ],
    ],
    both: [
      'You agree on the budget and break it on the same dinner.',
      '둘이 예산을 정해 놓고, 같은 저녁 한 끼에서 같이 어겨요.',
    ],
  },
  quick: {
    lines: [
      ['{N} has a cousin with a van.', '{N}에게는 밴을 가진 사촌이 있어요.'],
      [
        '{N} finds a deal in a parking lot and shakes on it.',
        '{N}은 주차장에서 좋은 거래를 찾아 악수까지 하고 와요.',
      ],
    ],
    both: [
      'Neither of you has a budget. Both of you have a story about a great deal.',
      '둘 다 예산은 없어요. 대신 둘 다 싸게 잘 산 얘기가 하나씩 있어요.',
    ],
  },
  shares: {
    lines: [
      [
        '{N} has already paid for the table and says don’t worry about it.',
        '{N}은 벌써 계산하고 신경 쓰지 말래요.',
      ],
      ['{N} lends it and forgets who to.', '{N}은 빌려주고 누구에게 빌려줬는지 잊어버려요.'],
    ],
    both: [
      'You both reach for the check. The waiter has seen this before.',
      '둘 다 계산서로 손을 뻗어요. 종업원은 늘 보던 장면이래요.',
    ],
  },
  none: {
    lines: [
      ['{N} finds out what it cost from the receipt.', '{N}은 얼마였는지 영수증을 보고 알아요.'],
      ['{N} asks what it cost the day after.', '{N}은 얼마였는지 다음 날 물어봐요.'],
    ],
    both: [
      'Neither of you knows what it cost. The receipt is in a coat somewhere.',
      '얼마였는지 둘 다 몰라요. 영수증은 어느 외투 주머니에 있어요.',
    ],
  },
}

/**
 * {A} and the family of {B}: the animal of {A}'s birth day against the animal of {B}'s birth year.
 * Couples only, because friends and family share one answer in the form.
 */
export const FAMILY: Readonly<Record<'partner' | 'team' | 'same', readonly [Row, Row]>> = {
  partner: [
    [
      '{B}’s family calls {B} and ends up talking to {A} for half an hour.',
      '{B}의 가족은 {B}에게 전화를 걸어서 {A}과 삼십 분을 통화해요.',
    ],
    [
      '{B}’s family asks about {A} before they ask about {B}.',
      '{B}의 가족은 {B} 안부보다 {A} 안부를 먼저 물어요.',
    ],
  ],
  team: [
    [
      'At {B}’s family table {A} isn’t company. By the third visit somebody hands {A} a dish towel.',
      '{B}의 가족 밥상에서 {A}은 손님이 아니에요. 세 번째 가면 누가 행주를 건네요.',
    ],
    [
      'There’s a chair at {B}’s family table that everybody calls {A}’s.',
      '{B}의 가족 밥상에는 다들 {A} 자리라고 부르는 의자가 있어요.',
    ],
  ],
  same: [
    [
      '{A} and {B}’s family laugh at the same wrong moment.',
      '{A}과 {B}의 가족은 웃으면 안 될 때 같이 웃어요.',
    ],
    [
      '{A} and {B}’s family tell the same story the same way.',
      '{A}과 {B}의 가족은 같은 얘기를 똑같이 해요.',
    ],
  ],
}

export type StartKind = 'goBoth' | 'waitBoth' | 'goWait' | 'goSometimes' | 'waitSometimes'

/** Who goes first. {G} goes, {W} waits, {S} sometimes goes. */
export const START: Readonly<Record<StartKind, readonly [Row, Row]>> = {
  goBoth: [
    [
      '{A} booked it. So did {B}. One of you calls to cancel.',
      '{A}이 예약했어요. {B}도요. 한 사람이 취소 전화를 해요.',
    ],
    [
      'Two people are holding the map, and it’s you two.',
      '지도를 든 사람이 둘이에요. 바로 두 분이요.',
    ],
  ],
  waitBoth: [
    [
      'The plan is ready. You’re each waiting for the other to say it.',
      '계획은 다 있어요. 서로 상대가 말해 주기를 기다릴 뿐이에요.',
    ],
    [
      'You both typed the message, and you both deleted it.',
      '둘 다 메시지를 썼다가, 둘 다 지웠어요.',
    ],
  ],
  goWait: [
    [
      'If the trip got booked, {G} booked it. {W} had the idea weeks ago and was waiting for the right moment.',
      '여행이 예약돼 있다면 {G}이 한 거예요. {W}은 몇 주 전부터 생각해 놓고 때를 기다리고 있었어요.',
    ],
    [
      '{G} asks. {W} had the answer ready for a week.',
      '{G}이 물어요. {W}의 답은 일주일 전부터 준비돼 있었어요.',
    ],
  ],
  goSometimes: [
    [
      '{G} picks the day. {S} decides whether it’s really happening.',
      '날짜는 {G}이 골라요. 정말 갈지는 {S}이 정하고요.',
    ],
    [
      '{G} is already at the door. {S} asks where you’re going.',
      '{G}은 벌써 문 앞이에요. {S}은 어디 가는지부터 물어요.',
    ],
  ],
  waitSometimes: [
    [
      '{S} books it when {S} feels like it. {W} has been ready since Monday.',
      '{S}은 마음이 내킬 때 예약해요. {W}은 월요일부터 준비돼 있었고요.',
    ],
    [
      '{W} leaves the tab open for a week. One evening {S} presses the button.',
      '{W}은 일주일 동안 창을 열어 둬요. 어느 저녁 {S}이 버튼을 눌러요.',
    ],
  ],
}

/** For pairs whose row about who decides has its own order: these say nothing about deciding. */
export const START_BESIDE: Readonly<Record<StartKind, Row>> = {
  goBoth: [
    '{A} is at the door. {B} is already holding the elevator.',
    '{A}은 벌써 문 앞이에요. {B}은 엘리베이터를 잡고 있고요.',
  ],
  waitBoth: [
    'You both hold the door for each other. A line is forming behind you.',
    '서로 먼저 들어가라고 문을 잡고 있어요. 뒤에는 줄이 생겼고요.',
  ],
  goWait: [
    '{W} says where. {G} has already called them.',
    '{W}이 어디로 갈지 말해요. {G}은 벌써 그 집에 전화했고요.',
  ],
  goSometimes: [
    '{G} is out the door first. {S} finishes the last bite and catches up.',
    '{G}이 먼저 나서요. {S}은 마지막 한 입을 먹고 따라잡아요.',
  ],
  waitSometimes: [
    'Some days {S} rings the bell. Other days you both stand there and check the address.',
    '어떤 날은 {S}이 벨을 눌러요. 어떤 날은 둘 다 문 앞에서 주소를 다시 확인하고요.',
  ],
}
