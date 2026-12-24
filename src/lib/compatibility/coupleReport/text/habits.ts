/** Money, family and who goes first: the last row of "A normal week", whichever is rarest. */
import type { MoneyType } from '../facts/habits'
import type { Row } from './fill'

export interface MoneyRow {
  lines: readonly Row[]
  /** Both have this habit. */
  both: readonly Row[]
}

export const MONEY: Readonly<Record<MoneyType, MoneyRow>> = {
  steady: {
    lines: [
      [
        '{N} knows what the trip costs before it’s booked.',
        '{N}은 예약도 하기 전에 여행 경비를 다 알아요.',
      ],
      ['{N} has the spreadsheet. It has tabs.', '{N}에게는 엑셀 표가 있어요. 탭도 여러 개예요.'],
      [
        '{N} still has the receipt from two years ago, in the right folder.',
        '{N}은 이 년 전 영수증도 갖고 있어요. 제 폴더에 딱 들어 있고요.',
      ],
      [
        '{N} splits the bill in two seconds, tip included.',
        '{N}은 이 초 만에 계산을 나눠요. 팁까지요.',
      ],
    ],
    both: [
      [
        'You both know what the trip costs before it’s booked. The numbers match.',
        '둘 다 예약도 하기 전에 여행 경비를 알아요. 숫자도 똑같고요.',
      ],
      [
        'You both have a folder for receipts. Yes, with labels.',
        '둘 다 영수증 폴더가 있어요. 네, 이름표까지 붙어 있어요.',
      ],
      [
        'You both check the bill. It’s right, and now you both feel better.',
        '둘 다 계산서를 확인해요. 맞게 나왔고, 이제 둘 다 마음이 편해요.',
      ],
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
      [
        '{N} brings lunch from home and buys the expensive dessert.',
        '{N}은 도시락을 싸 오고 디저트는 비싼 걸 사요.',
      ],
      [
        '{N} compares prices for an hour and takes the one in the nice box.',
        '{N}은 한 시간 동안 가격을 비교하고, 상자가 예쁜 걸 사요.',
      ],
    ],
    both: [
      [
        'You agree on the budget and break it on the same dinner.',
        '둘이 예산을 정해 놓고, 같은 저녁 한 끼에서 같이 어겨요.',
      ],
      [
        'Lunch from home for five days, both of you. Then Saturday happens.',
        '둘 다 닷새는 도시락이에요. 그러다 토요일이 와요.',
      ],
      [
        'You both saved for months. Then you both saw the nicer one.',
        '둘 다 몇 달을 모았어요. 그러고는 둘 다 더 좋은 걸 봤어요.',
      ],
    ],
  },
  quick: {
    lines: [
      ['{N} always knows somebody who gets it cheaper.', '{N}은 늘 더 싸게 구해 줄 사람을 알아요.'],
      [
        '{N} comes home with a great deal nobody was looking for.',
        '{N}은 아무도 안 찾던 물건을 아주 싸게 사 들고 와요.',
      ],
      ['{N} bought it because there was only one left.', '{N}은 하나 남았다길래 샀어요.'],
      [
        '{N} sold the old one before the new one arrived.',
        '{N}은 새것이 오기도 전에 쓰던 걸 팔았어요.',
      ],
    ],
    both: [
      [
        'Neither of you has a budget. Both of you have a story about a great deal.',
        '둘 다 예산은 없어요. 대신 둘 다 싸게 잘 산 얘기가 하나씩 있어요.',
      ],
      [
        'You both bought it because there was only one left. Now there are two.',
        '하나 남았다길래 둘 다 샀어요. 이제 두 개예요.',
      ],
      [
        'One of you sold the old bike in an hour. The other one already found the next deal.',
        '한 사람은 쓰던 자전거를 한 시간 만에 팔았어요. 다른 한 사람은 벌써 다음 물건을 찾았고요.',
      ],
    ],
  },
  shares: {
    lines: [
      [
        '{N} has already paid for the table and says don’t worry about it.',
        '{N}은 벌써 계산하고 신경 쓰지 말래요.',
      ],
      ['{N} lends it and forgets who to.', '{N}은 빌려주고 누구에게 빌려줬는지 잊어버려요.'],
      [
        '{N} goes to wash up and pays for everybody on the way back.',
        '{N}은 손 씻으러 간다더니 오는 길에 다 계산하고 와요.',
      ],
      [
        '{N} finds something good and buys three, two to give away.',
        '{N}은 좋은 걸 찾으면 세 개를 사요. 두 개는 나눠 주려고요.',
      ],
    ],
    both: [
      [
        'You both reach for the check. The waiter has seen this before.',
        '둘 다 계산서로 손을 뻗어요. 종업원은 늘 보던 장면이래요.',
      ],
      [
        'You both got up to wash your hands. The waiter got paid twice.',
        '둘 다 손 씻으러 간다고 일어났어요. 종업원은 계산을 두 번 받았고요.',
      ],
      [
        'A friend asked for fifty dollars. You both lent it, and neither of you knew.',
        '친구가 오만 원을 빌려 달래요. 둘 다 빌려줬고, 서로는 몰랐어요.',
      ],
    ],
  },
  none: {
    lines: [
      ['{N} finds out what it cost from the receipt.', '{N}은 얼마였는지 영수증을 보고 알아요.'],
      ['{N} asks what it cost the day after.', '{N}은 얼마였는지 다음 날 물어봐요.'],
      [
        '{N} says, “It was on sale,” and has no idea how much it was.',
        '{N}은 “세일이었어” 하는데, 얼마였는지는 몰라요.',
      ],
      [
        '{N} finds a twenty in last year’s coat and is thrilled.',
        '{N}은 작년 외투에서 만 원을 찾고 신나 해요.',
      ],
    ],
    both: [
      [
        'Neither of you knows what it cost. The receipt is in a coat somewhere.',
        '얼마였는지 둘 다 몰라요. 영수증은 어느 외투 주머니에 있어요.',
      ],
      [
        'One of you asks, “Did we pay for that?” The other one was about to ask.',
        '한 사람이 “우리 그거 냈나?” 해요. 다른 사람도 막 물어보려던 참이었고요.',
      ],
      [
        'You both say it was on sale. Neither of you remembers how much.',
        '둘 다 세일이었대요. 얼마였는지는 둘 다 기억을 못 하고요.',
      ],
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

type StartRows = Readonly<Record<StartKind, readonly [Row, Row, Row, ...Row[]]>>

/** Who goes first. {G} goes, {W} waits, {S} sometimes goes. */
export const START: StartRows = {
  goBoth: [
    [
      '{A} booked it. So did {B}. One of you calls to cancel.',
      '{A}이 예약했어요. {B}도요. 한 사람이 취소 전화를 해요.',
    ],
    [
      'Two people are holding the map, and it’s you two.',
      '지도를 든 사람이 둘이에요. 바로 두 분이요.',
    ],
    [
      'You both said yes before anybody asked where.',
      '어디 가는지 묻기도 전에 둘 다 간다고 했어요.',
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
    [
      'Dinner is on the table. You’re each waiting for the other one to start eating.',
      '밥이 식어 가요. 서로 상대가 먼저 먹기를 기다려요.',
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
    [
      'At a party {G} says hello to everybody first. {W} is glad somebody does.',
      '모임에 가면 {G}이 먼저 다 인사하고 다녀요. {W}은 그래 줘서 다행이래요.',
    ],
    [
      '{G} sings first at karaoke. {W} had the song picked since Tuesday.',
      '노래방에서는 {G}이 먼저 불러요. {W}은 화요일부터 곡을 정해 놨고요.',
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
    [
      '{G} jumps in the pool first. {S} is still testing the water with one foot.',
      '수영장에는 {G}이 먼저 뛰어들어요. {S}은 아직 발끝만 담가 보고 있고요.',
    ],
    [
      '{G} says, “I’m in.” {S} asks who else is coming.',
      '{G}은 바로 “갈래” 해요. {S}은 누가 또 가는지부터 물어요.',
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
    [
      '{S} gets up off the couch first. {W} was waiting for exactly that.',
      '소파에서 먼저 일어나는 건 {S}이에요. {W}은 딱 그걸 기다리고 있었고요.',
    ],
    [
      '{S} calls on a whim. {W} picks up on the first ring and says, “I was about to ask you.”',
      '{S}이 문득 전화해요. {W}은 바로 받아서 “나도 물어보려던 참이야” 해요.',
    ],
  ],
}

/** For pairs whose row about who decides has its own order: these say nothing about deciding. */
export const START_BESIDE: StartRows = {
  goBoth: [
    [
      '{A} is at the door. {B} is already holding the elevator.',
      '{A}은 벌써 문 앞이에요. {B}은 엘리베이터를 잡고 있고요.',
    ],
    [
      'Two fingers on one doorbell. Neither of you likes to wait.',
      '초인종 하나에 손가락이 둘이에요. 둘 다 기다리는 걸 싫어해요.',
    ],
    [
      'Nobody says, “After you.” You’re both already inside.',
      '“먼저 들어가”라는 말은 아무도 안 해요. 둘 다 벌써 들어가 있어요.',
    ],
  ],
  waitBoth: [
    [
      'You both hold the door for each other. A line is forming behind you.',
      '서로 먼저 들어가라고 문을 잡고 있어요. 뒤에는 줄이 생겼고요.',
    ],
    [
      'The doorbell rang. You’re each waiting for the other one to get up.',
      '초인종이 울렸어요. 서로 상대가 일어나기를 기다려요.',
    ],
    [
      '“You first.” “No, you first.” The elevator leaves without you.',
      '“먼저 타.” “아니, 먼저 타.” 엘리베이터는 두 분을 두고 가 버려요.',
    ],
  ],
  goWait: [
    [
      '{W} says where. {G} has already called them.',
      '{W}이 어디로 갈지 말해요. {G}은 벌써 그 집에 전화했고요.',
    ],
    [
      '{G} rings the bell. {W} stands behind {G} and holds the cake.',
      '{G}이 벨을 눌러요. {W}은 케이크를 들고 뒤에 서 있어요.',
    ],
    [
      '{G} tries the cold water first. {W} watches {G}’s face.',
      '찬물에는 {G}이 먼저 들어가 봐요. {W}은 {G}의 표정부터 봐요.',
    ],
    [
      '{G} waves the waiter over. {W} has known what to order since the door.',
      '주문하려고 손은 {G}이 들어요. {W}은 문에서부터 뭘 시킬지 정해 놨고요.',
    ],
  ],
  goSometimes: [
    [
      '{G} is out the door first. {S} finishes the last bite and catches up.',
      '{G}이 먼저 나서요. {S}은 마지막 한 입을 먹고 따라잡아요.',
    ],
    [
      '{G} tries the new dish first. {S} watches and then asks for a bite.',
      '새 음식은 {G}이 먼저 먹어 봐요. {S}은 보고 있다가 한 입 달라고 해요.',
    ],
    [
      '{G} is on the dance floor first. {S} needs one more song.',
      '춤은 {G}이 먼저 춰요. {S}은 노래 한 곡이 더 필요해요.',
    ],
    [
      '{G} is first in line for the roller coaster. {S} is still reading the sign.',
      '롤러코스터 줄은 {G}이 먼저 서요. {S}은 아직 안내판을 읽고 있고요.',
    ],
  ],
  waitSometimes: [
    [
      '{S} rings the bell. {W} is checking the address one more time.',
      '벨은 {S}이 눌러요. {W}은 주소를 한 번 더 확인하고 있고요.',
    ],
    [
      '{S} talks to the next table first. {W} had been listening in for a while.',
      '옆자리에는 {S}이 먼저 말을 걸어요. {W}은 아까부터 듣고 있었고요.',
    ],
    [
      '{S} is in the water. {W} is still folding the towel.',
      '{S}은 벌써 물에 들어갔어요. {W}은 아직 수건을 개고 있고요.',
    ],
    [
      '{S} has already said hi to the new neighbor. {W} waved from the window.',
      '새로 온 이웃에게는 {S}이 벌써 인사했어요. {W}은 창문에서 손을 흔들었고요.',
    ],
  ],
}
