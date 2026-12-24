/**
 * What to do on the days, in the light stretch and in the months. The dates and the marks come from
 * the calendar engine. In here is only what two people could do with them, and the reasons.
 */
import type { SajuElement } from '../facts/letters'
import type { Animal } from '../facts/letters'
import type { Row } from './fill'

export interface ToDo {
  /** What it is about, where another table has something like it. Never twice in one report. */
  about?:
    | 'cooking'
    | 'dinnerOut'
    | 'dishes'
    | 'moving'
    | 'party'
    | 'phones'
    | 'sleepIn'
    | 'sofa'
    | 'start'
  any: Row
  /** It needs a home they share. */
  married?: Row
  friends?: Row
  young?: Row
}

/** Which side of life the letters of the day touch in a kind way, as the monthly reading says it. */
export type DayArea = 'people' | 'home' | 'work' | 'making' | 'you'
export type WeekPart = 'week' | 'friday' | 'weekend'

export const GOOD_FOR: Readonly<Record<DayArea, Readonly<Record<WeekPart, readonly ToDo[]>>>> = {
  people: {
    week: [
      {
        about: 'phones',
        any: [
          'Phones in a drawer. Ask the question you keep saving.',
          '저녁에는 휴대폰을 서랍에 넣고, 아껴 둔 질문을 하세요.',
        ],
      },
      {
        any: [
          'Call the friend you both miss, and put it on speaker.',
          '둘 다 보고 싶던 그 친구에게 전화하세요. 스피커폰으로요.',
        ],
      },
      {
        any: [
          'Write one postcard together, to somebody who won’t expect it.',
          '생각지도 못할 사람에게 둘이 같이 엽서 한 장을 쓰세요.',
        ],
      },
      {
        any: [
          'Teach each other one game from when you were ten.',
          '열 살 때 하던 놀이를 하나씩 가르쳐 주세요.',
        ],
      },
      { any: ['Share one dessert and no news.', '디저트 하나를 나눠 드세요. 뉴스 얘기는 빼고요.'] },
    ],
    friday: [
      {
        about: 'dinnerOut',
        any: [
          'Date night. The good shoes, the place with cloth napkins.',
          '둘만의 저녁. 좋은 신발 신고, 천 냅킨 있는 집으로요.',
        ],
        friends: [
          'Get out of town, the two of you. Back by Sunday.',
          '둘이 훌쩍 떠나세요. 일요일까지 돌아오고요.',
        ],
        young: [
          'Movie night. One of you picks, the other one brings the popcorn.',
          '영화 보는 저녁. 한 사람은 고르고, 한 사람은 팝콘을 가져와요.',
        ],
      },
      {
        about: 'dinnerOut',
        any: [
          'Go back to the first place you ate together. Same table, if it’s free.',
          '처음 같이 먹었던 집에 다시 가세요. 비었으면 같은 자리로요.',
        ],
      },
      {
        about: 'dinnerOut',
        any: [
          'Try the place with the long line. Take turns holding the spot.',
          '늘 줄이 긴 그 집에 가세요. 줄은 번갈아 서고요.',
        ],
      },
      {
        any: ['Karaoke. The first song has to be bad.', '노래방에 가세요. 첫 곡은 꼭 웃긴 걸로요.'],
      },
      { any: ['Two tickets, bad seats, good company.', '표 두 장. 자리는 멀어도 돼요.'] },
    ],
    weekend: [
      { any: ['Say yes to the invitation, together.', '그 초대에 같이 간다고 하세요.'] },
      {
        any: [
          'Brunch with the friends who always ask about you two.',
          '늘 두 분 안부를 묻는 친구들과 브런치를 드세요.',
        ],
        young: [
          'Pancakes with everybody. You two are in charge of the stack.',
          '다 같이 팬케이크. 쌓는 건 두 분 담당이에요.',
        ],
      },
      {
        any: [
          'Introduce two friends who should have met years ago.',
          '진작 만났어야 할 두 친구를 서로 소개해 주세요.',
        ],
      },
      {
        any: [
          'Bring a cake to somebody, for no reason.',
          '아무 이유 없이 누군가에게 케이크를 들고 가세요.',
        ],
      },
      {
        any: [
          'Farmers market. Ask at every stand what they’d take home.',
          '장터에 가세요. 가게마다 뭘 집에 가져갈 거냐고 물어보고요.',
        ],
      },
    ],
  },
  home: {
    week: [
      {
        about: 'cooking',
        any: [
          'Cook at home and pick the summer trip.',
          '집에서 요리하면서 여름 여행지를 고르세요.',
        ],
      },
      {
        any: [
          'Clear the one shelf nobody looks at. Keep what makes you laugh.',
          '아무도 안 보는 그 선반을 같이 비우세요. 웃음 나는 것만 남기고요.',
        ],
      },
      {
        any: [
          'Hang up the picture that’s been leaning on the wall.',
          '벽에 기대 놓기만 한 그 그림을 거세요.',
        ],
        friends: [
          'Look through old photos. Send the worst three around.',
          '옛날 사진을 보세요. 제일 웃긴 세 장은 다 같이 돌려 보고요.',
        ],
      },
      {
        about: 'cooking',
        any: ['Make the soup that takes all evening.', '저녁 내내 끓이는 그 국을 끓이세요.'],
      },
      {
        any: [
          'One drawer, one trash bag, one song on repeat.',
          '서랍 하나, 쓰레기봉투 하나, 노래 한 곡.',
        ],
      },
    ],
    friday: [
      { any: ['Order in and finally hang the shelf.', '배달시키고 그 선반을 드디어 다세요.'] },
      {
        about: 'sofa',
        any: [
          'Soup, thick socks, and the show you stopped halfway.',
          '따뜻한 국물, 두꺼운 양말, 그리고 보다 만 그 드라마.',
        ],
      },
      {
        about: 'cooking',
        any: [
          'Homemade pizza. Everybody does their own half.',
          '집에서 피자를 만드세요. 반쪽씩 각자 알아서요.',
        ],
      },
      {
        about: 'phones',
        any: [
          'Board game, no phones, winner picks breakfast.',
          '보드게임을 하세요. 이긴 사람이 아침 메뉴를 골라요.',
        ],
      },
      {
        about: 'sofa',
        any: ['Build the fort. Yes, with blankets.', '담요로 아지트를 만드세요. 네, 진짜로요.'],
      },
    ],
    weekend: [
      {
        about: 'party',
        any: ['Have people over. Six, not twelve.', '사람들을 부르세요. 열둘 말고 여섯.'],
        young: ['Have people over. Four, not ten.', '친구들을 부르세요. 열 말고 넷.'],
      },
      {
        about: 'moving',
        any: [
          'Move the furniture. Wait a week before you move it back.',
          '가구를 옮겨 보세요. 되돌릴지는 일주일 뒤에 정하고요.',
        ],
        friends: [
          'Help one of you move the heavy thing. The other one gets the pizza.',
          '무거운 것 하나를 같이 옮기세요. 피자는 다른 한 분이 사고요.',
        ],
      },
      { any: ['Plant something. Basil counts.', '뭔가를 심으세요. 바질 하나여도 돼요.'] },
      {
        any: [
          'Fix the bikes, then ride them to get ice cream.',
          '자전거를 고치고, 그걸 타고 아이스크림을 사러 가세요.',
        ],
      },
      {
        about: 'cooking',
        any: [
          'Big breakfast, every pan you own.',
          '아침을 거하게 차리세요. 집에 있는 프라이팬을 다 써서요.',
        ],
      },
    ],
  },
  work: {
    week: [
      {
        any: [
          'Call the cable company. One of you talks, one of you stays on the line.',
          '인터넷 회사에 전화하세요. 한 사람은 말하고, 한 사람은 기다려요.',
        ],
        young: [
          'Do the boring part side by side. It’s half as long.',
          '귀찮은 부분은 나란히 앉아서 하세요. 반으로 줄어요.',
        ],
      },
      {
        any: [
          'Do the boring form side by side. It’s half as long.',
          '귀찮은 서류는 나란히 앉아서 쓰세요. 반으로 줄어요.',
        ],
        married: [
          'Open the mail you’ve both been stepping over.',
          '둘 다 넘어 다니던 그 우편물을 뜯어보세요.',
        ],
        young: [
          'Clean one desk each. Swap what you find.',
          '책상을 하나씩 치우세요. 나온 건 서로 바꾸고요.',
        ],
      },
      {
        any: [
          'Return the thing that’s been by the door for a month.',
          '한 달째 현관에 있는 그 반품을 드디어 보내세요.',
        ],
        young: ['Return the library books. All of them.', '도서관 책을 반납하세요. 전부요.'],
      },
      {
        any: [
          'Clear out one inbox each. Race.',
          '메일함을 하나씩 비우세요. 누가 먼저 끝내나 내기하고요.',
        ],
        young: [
          'Pack the bags the night before. Race.',
          '가방을 전날 밤에 싸 놓으세요. 누가 먼저 끝내나 내기하고요.',
        ],
      },
      {
        any: [
          'Make the one phone call you’ve been passing back and forth.',
          '서로 미루던 그 전화 한 통을 거세요.',
        ],
      },
    ],
    friday: [
      {
        any: [
          'Finish it early and don’t talk about it at dinner.',
          '일찍 끝내고, 저녁 먹을 때는 그 얘기를 하지 마세요.',
        ],
      },
      {
        any: [
          'Send the last email, close the laptop, meet at the corner.',
          '마지막 메일을 보내고, 노트북을 덮고, 그 모퉁이에서 만나세요.',
        ],
        young: [
          'Homework first, then nobody mentions it again.',
          '숙제부터 하고, 그다음엔 아무도 그 얘기를 안 꺼내요.',
        ],
      },
      {
        any: [
          'Write next week’s list, then put it in a drawer.',
          '다음 주 할 일을 적고, 서랍에 넣어 버리세요.',
        ],
      },
      {
        about: 'sofa',
        any: [
          'Whoever finishes first starts the movie.',
          '먼저 끝낸 사람이 영화를 고르기로 하세요.',
        ],
      },
      {
        any: [
          'Do the thing with the deadline before lunch. Then go out.',
          '마감 있는 것부터 점심 전에 끝내고, 그다음엔 나가서 노세요.',
        ],
      },
    ],
    weekend: [
      {
        any: [
          'Do the paperwork in one sitting, with coffee.',
          '커피 한 잔 놓고 서류를 한 번에 끝내세요.',
        ],
        young: [
          'Do the big project in one sitting, with snacks.',
          '간식을 옆에 두고 큰 숙제를 한 번에 끝내세요.',
        ],
      },
      { any: ['Fix the one thing that squeaks.', '삐걱거리는 그것 하나를 고치세요.'] },
      {
        any: [
          'Wash the car, or at least each other’s windshield.',
          '세차를 하세요. 적어도 앞유리는요.',
        ],
        young: [
          'Wash the bikes. Somebody will get wet.',
          '자전거를 닦으세요. 누군가는 물에 젖겠지만요.',
        ],
      },
      {
        any: [
          'Empty the closet, fill two bags, drop them off the same day.',
          '옷장을 비워 두 봉지를 채우고, 그날 바로 갖다 주세요.',
        ],
      },
      {
        any: [
          'Three errands, one trip, lunch in the middle.',
          '볼일 세 개를 한 번에. 중간에 점심도 먹고요.',
        ],
      },
    ],
  },
  making: {
    week: [
      {
        about: 'start',
        any: [
          'Start the thing you keep saying you should do together.',
          '같이 하자고 말만 하던 그걸 시작하세요.',
        ],
      },
      {
        any: [
          'Write down ten places. Cross out nine, together.',
          '가고 싶은 곳 열 군데를 적고, 같이 아홉 군데를 지우세요.',
        ],
      },
      {
        any: [
          'Each of you draws the other one’s kitchen from memory.',
          '서로의 부엌을 기억나는 대로 그려 보세요.',
        ],
        married: [
          'Each of you draws your first kitchen from memory.',
          '처음 살던 집 부엌을 각자 기억나는 대로 그려 보세요.',
        ],
      },
      {
        any: [
          'Make a playlist, one song each, until you run out.',
          '한 곡씩 번갈아 넣어서 노래 목록을 만드세요.',
        ],
      },
      {
        about: 'start',
        any: [
          'Write the first page of something silly.',
          '말도 안 되는 이야기의 첫 장을 같이 쓰세요.',
        ],
      },
    ],
    friday: [
      { any: ['See the show nobody else wanted to see.', '아무도 안 보겠다던 그 공연을 보세요.'] },
      {
        about: 'cooking',
        any: [
          'Cook something neither of you can spell.',
          '둘 다 이름도 제대로 못 쓰는 요리를 해 보세요.',
        ],
      },
      {
        any: [
          'Go to the open mic. Clap for everybody.',
          '누구나 나오는 작은 무대를 보러 가세요. 다들 박수 쳐 주고요.',
        ],
      },
      { any: ['Take photos of nothing but doors.', '동네를 걸으면서 문만 찍으세요.'] },
      {
        any: [
          'Print ten photos. Argue about the best one.',
          '사진 열 장을 뽑으세요. 뭐가 제일 잘 나왔는지는 다퉈도 돼요.',
        ],
      },
    ],
    weekend: [
      {
        any: ['Take the class, the one with the clay.', '그 수업을 들어 보세요. 흙 만지는 그거요.'],
      },
      {
        any: [
          'Get on a train and get off where the name is good.',
          '기차를 타고, 이름이 마음에 드는 역에서 내리세요.',
        ],
        young: [
          'Draw the worst portrait of each other. Hang both.',
          '서로의 얼굴을 최대한 못나게 그리세요. 둘 다 벽에 걸고요.',
        ],
      },
      {
        any: [
          'Visit one museum room, not the whole museum.',
          '박물관에 가서 방 하나만 보세요. 전부 말고요.',
        ],
      },
      {
        any: [
          'Buy the old chair and paint it a color you’d never pick.',
          '낡은 의자를 사서, 평소엔 안 고를 색으로 칠하세요.',
        ],
      },
      {
        about: 'cooking',
        any: [
          'Bake something from a grandmother’s recipe.',
          '할머니가 하시던 대로 뭔가를 구워 보세요.',
        ],
      },
    ],
  },
  you: {
    week: [
      {
        about: 'sofa',
        any: ['Same couch, two books.', '소파는 하나, 책은 두 권.'],
        friends: ['Same table, two books.', '탁자는 하나, 책은 두 권.'],
      },
      { any: ['Take the long way home, both of you.', '두 분 다 집까지 돌아서 가세요.'] },
      {
        any: [
          'A bath for one, a walk for the other. Then swap.',
          '한 사람은 목욕, 한 사람은 산책. 그다음엔 바꾸고요.',
        ],
        friends: [
          'Sit outside with something warm and don’t fix anything.',
          '따뜻한 걸 들고 밖에 앉아 있으세요. 아무것도 해결하지 말고요.',
        ],
      },
      {
        any: [
          'Tea, and nobody asks about the week.',
          '차를 마시세요. 이번 주 얘기는 아무도 안 묻기로 하고요.',
        ],
      },
      {
        any: [
          'Lights out an hour early. Talk in the dark.',
          '한 시간 일찍 불을 끄고, 누워서 얘기하세요.',
        ],
        friends: [
          'Talk on the phone while you both do nothing.',
          '둘 다 아무것도 안 하면서 전화로 수다를 떠세요.',
        ],
      },
    ],
    friday: [
      { any: ['Go home early. Both of you.', '일찍 들어가세요. 두 분 다요.'] },
      {
        any: [
          'No plans. Say it out loud, so it counts.',
          '약속 없는 날. 소리 내서 말해야 진짜 없는 날이에요.',
        ],
      },
      {
        about: 'sofa',
        any: ['Pajamas early, one episode, no guilt.', '일찍 잠옷으로 갈아입고 한 편만 보세요.'],
      },
      {
        any: [
          'Eat dinner outside, even if it’s only the steps.',
          '저녁은 밖에서 드세요. 계단이어도 괜찮아요.',
        ],
      },
      {
        any: [
          'Each of you gets two hours alone. Meet for dessert.',
          '두 시간씩 혼자 보내고, 디저트 먹을 때 만나세요.',
        ],
      },
    ],
    weekend: [
      { about: 'sleepIn', any: ['Sleep in, then a long walk.', '늦잠 자고 길게 걸으세요.'] },
      { any: ['Breakfast twice. Nothing else.', '아침밥을 두 번 드세요. 그게 다예요.'] },
      {
        any: [
          'Go look at some water. A lake, a river, a fountain.',
          '물을 보러 가세요. 호수든, 강이든, 분수든요.',
        ],
      },
      {
        about: 'sleepIn',
        any: ['A nap that nobody apologizes for.', '낮잠을 주무세요. 미안해하지 말고요.'],
      },
      {
        any: [
          'Drive until the houses stop, then have a picnic.',
          '집이 안 보일 때까지 가서 도시락을 드세요.',
        ],
        young: [
          'Take a picnic to the biggest tree you know.',
          '제일 큰 나무 밑에 도시락을 싸 들고 가세요.',
        ],
      },
    ],
  },
}

/** Lines that pick up something the report said about this very pair. At most one per report. */
export const PICKED_UP = {
  dinner: [
    'That one dinner {N} left out of the budget.',
    '{N}이 예산에서 빼 둔 바로 그 저녁 한 끼예요.',
  ],
  van: [
    'The weekend for the cousin’s van. Back by Sunday.',
    '사촌의 밴을 빌리는 주말이에요. 일요일까지 돌아오세요.',
  ],
  numbers: [
    'Cook at home. {N} brings the numbers for the trip.',
    '집에서 요리하세요. 여행 경비는 {N}이 뽑아 와요.',
  ],
  familyLunch: [
    'Lunch with {B}’s family. {A} gets the good chair.',
    '{B}의 가족과 점심 드세요. 좋은 의자는 {A} 차지예요.',
  ],
  waiterSpeaks: [
    '{W} says it first. {G} counts to ten.',
    '이날은 {W}이 먼저 말해요. {G}은 열까지 세고요.',
  ],
  oneBooks: [
    'One of you books it. The other one gets to be surprised.',
    '한 사람이 예약하고, 다른 한 사람은 깜짝 놀라기로 해요.',
  ],
  flipCoin: [
    'One of you says it out loud. Flip a coin.',
    '이날은 한 분이 소리 내서 말하세요. 동전을 던져서 정하고요.',
  ],
} as const satisfies Record<string, Row>

export const PICKED_UP_ABOUT: Partial<Record<keyof typeof PICKED_UP, ToDo['about']>> = {
  dinner: 'dinnerOut',
  numbers: 'cooking',
}

/** A day that everybody plans around. It stands in the list with its name instead of the weekday. */
export interface SpecialDay {
  name: Row
  /** Friends and family: null when the day is only a date for them. */
  nameForFriends?: Row | null
  /** Everybody reads about the same holiday, so each pair gets one of several plans. */
  plans: readonly ToDo[]
}

/**
 * By month and day, by the week of the month, or for one year only: on February 14, 2027 the big
 * game is on the same night.
 */
export const SPECIAL_DAYS: Readonly<Record<string, SpecialDay>> = {
  '12-24': {
    name: ['Christmas Eve', '크리스마스이브'],
    plans: [
      {
        about: 'phones',
        any: [
          'One table, the good plates, and nobody checks a phone.',
          '식탁 하나에 좋은 접시. 휴대폰은 아무도 안 봐요.',
        ],
      },
      {
        any: [
          'Everybody opens one present early. Just one.',
          '선물은 하나씩만 먼저 뜯으세요. 딱 하나요.',
        ],
      },
      {
        any: [
          'Drive around and rate the lights on every porch.',
          '동네를 돌면서 집집마다 전구 장식에 점수를 매기세요.',
        ],
        young: [
          'Walk around and rate the lights on every porch.',
          '동네를 걸으면서 집집마다 전구 장식에 점수를 매기세요.',
        ],
      },
    ],
  },
  '12-25': {
    name: ['Christmas Day', '크리스마스'],
    plans: [
      {
        any: [
          'Pajamas until lunch. Nobody has to be anywhere.',
          '점심때까지 잠옷. 아무 데도 안 가도 돼요.',
        ],
      },
      {
        any: [
          'Call the people who couldn’t come. Put the pie in the picture.',
          '못 온 사람들에게 영상 통화를 하세요. 파이도 보여 주고요.',
        ],
      },
      {
        any: [
          'A walk after the big meal, in somebody else’s boots.',
          '많이 먹었으니 산책 한 바퀴. 남의 장화라도 신고요.',
        ],
      },
    ],
  },
  '12-31': {
    name: ['New Year’s Eve', '한 해의 마지막 날'],
    plans: [
      { any: ['One place, not three.', '세 군데 말고 한 군데에서 보내세요.'] },
      {
        any: [
          'Write down one thing you’ll do in June. Seal the envelope.',
          '유월에 할 일 하나를 적어서 봉투에 넣고 붙이세요.',
        ],
      },
      {
        any: [
          'Say the best day of the year out loud, one each.',
          '올해 제일 좋았던 하루를 하나씩 소리 내서 말하세요.',
        ],
      },
      {
        any: [
          'Celebrate with a city where it’s already midnight. Then go to bed.',
          '벌써 자정이 된 도시에 맞춰 축하하고, 일찍 주무세요.',
        ],
      },
      {
        any: [
          'Dance to three songs in the kitchen, shoes off.',
          '부엌에서 신발 벗고 세 곡만 춤추세요.',
        ],
      },
    ],
  },
  '01-01': {
    name: ['New Year’s Day', '새해 첫날'],
    plans: [
      {
        about: 'sleepIn',
        any: ['Sleep in, then a walk. Nothing else.', '늦잠 자고 산책. 그게 다예요.'],
      },
      {
        any: [
          'Leftovers for breakfast. Pick one thing for the year, not ten.',
          '남은 음식으로 아침을 먹고, 올해 할 일은 열 개 말고 하나만 고르세요.',
        ],
      },
      { any: ['Put all the birthdays in the new calendar.', '새 달력에 생일부터 다 적으세요.'] },
    ],
  },
  '02-14': {
    name: ['Valentine’s Day', '밸런타인데이'],
    nameForFriends: null,
    plans: [
      {
        about: 'cooking',
        any: [
          'Stay in. Cook something slow and skip the restaurant line.',
          '집에서 보내세요. 천천히 끓이는 걸 하고 식당 줄은 건너뛰어요.',
        ],
        friends: [
          'Dinner with the friend who says yes.',
          '가자고 하면 가는 그 친구와 저녁 드세요.',
        ],
      },
      {
        any: [
          'Go on the 13th instead. Stay home on the 14th with cake.',
          '외식은 13일에 하고, 14일에는 집에서 케이크를 드세요.',
        ],
        friends: ['Send one silly card to each other.', '웃긴 카드를 한 장씩 보내세요.'],
      },
      {
        any: [
          'One letter each, by hand. Read them out loud.',
          '손으로 편지 한 장씩. 소리 내서 읽어 주기로 해요.',
        ],
        friends: [
          'Chocolate is half price the day after. Make a plan.',
          '초콜릿은 다음 날 반값이에요. 계획을 세우세요.',
        ],
      },
    ],
  },
  '02-14-2027': {
    name: ['Valentine’s Day', '밸런타인데이'],
    nameForFriends: ['The big game', '미식축구 결승'],
    plans: [
      {
        about: 'cooking',
        any: [
          'The big game is on the same night. Stay in and make chili.',
          '미식축구 결승이 같은 밤이에요. 집에서 칠리를 끓이세요.',
        ],
        friends: ['Make chili for whoever shows up.', '오는 사람 수만큼 칠리를 끓이세요.'],
      },
      {
        any: [
          'The big game is on the same night. Eat early, or eat in front of it.',
          '미식축구 결승이 같은 밤이에요. 저녁을 일찍 먹거나, 보면서 드세요.',
        ],
        friends: [
          'Bet on the halftime show, not on the game.',
          '경기 말고 중간 공연으로 내기하세요.',
        ],
      },
    ],
  },
  memorial: {
    name: ['Memorial Day', '메모리얼 데이'],
    plans: [
      {
        any: [
          'First grill of the year. One of you flips, the other one brings the ice.',
          '올해 첫 바비큐. 한 사람은 굽고, 한 사람은 얼음을 가져와요.',
        ],
      },
      {
        any: [
          'Open every window. First day of iced tea.',
          '창문을 다 여세요. 아이스티 첫날이에요.',
        ],
      },
    ],
  },
  '07-04': {
    name: ['Independence Day', '미국 독립기념일'],
    plans: [
      {
        any: [
          'Fireworks from a blanket. Bring a second one.',
          '담요 깔고 불꽃놀이. 한 장 더 가져가세요.',
        ],
      },
      { any: ['Corn, watermelon, and a chair in the shade.', '옥수수, 수박, 그늘에 의자 하나.'] },
    ],
  },
  labor: {
    name: ['Labor Day', '노동절'],
    plans: [
      {
        any: [
          'Last cookout of the summer. Finish the good mustard.',
          '여름 마지막 바비큐. 아껴 둔 소스를 다 쓰세요.',
        ],
      },
      {
        any: [
          'One last swim, even if the water’s cold.',
          '물이 차도 마지막으로 수영 한 번 하세요.',
        ],
      },
    ],
  },
  '10-31': {
    name: ['Halloween', '핼러윈'],
    plans: [
      {
        any: [
          'Buy twice the candy. Half of it won’t make it to the door.',
          '사탕은 두 배로 사세요. 절반은 문 앞까지 못 가요.',
        ],
      },
      {
        any: [
          'Two people, one costume. Decide who’s the back half.',
          '둘이서 의상 하나. 누가 뒷다리 할지 정하세요.',
        ],
      },
    ],
  },
  thanksgiving: {
    name: ['Thanksgiving', '추수감사절'],
    plans: [
      {
        about: 'dishes',
        any: [
          'Bring one dish and stay to wash them all.',
          '요리 하나 들고 가서, 설거지까지 하고 오세요.',
        ],
      },
      {
        any: [
          'Ask the oldest person at the table for one story.',
          '식탁에서 제일 나이 많은 분께 옛날얘기 하나를 부탁하세요.',
        ],
      },
    ],
  },
}

/** "New Year's Eve, December 31". {M} is the name of the day, {D} the date. */
export const SPECIAL_LABEL: Row = ['{M}, {D}', '{D}, {M}']

export const DATES_TITLE = {
  months: ['Your month', '두 분의 달'],
  ask: ['Days to ask', '물어보기 좋은 날'],
} as const satisfies Record<string, Row>

export const NO_GOOD_DAY: Row = [
  'No day in the next eight weeks is marked good for both of you.',
  '앞으로 8주 안에는 두 분 모두에게 좋은 날로 나온 날이 없어요.',
]

/** The light stretch. First half by the kind of days, second half by the animal of one of the two. */
export const EASY_FIRST: Readonly<Record<'weekend' | 'week', readonly ToDo[]>> = {
  weekend: [
    { about: 'sofa', any: ['Takeout and a movie.', '배달 음식에 영화 한 편.'] },
    { any: ['Leftovers and laundry.', '남은 음식 먹고 빨래하세요.'] },
    { about: 'sofa', any: ['One errand, then the couch.', '볼일은 하나만, 그다음은 소파.'] },
  ],
  week: [
    { any: ['Answer texts, don’t start debates.', '답장은 하되 토론은 시작하지 마세요.'] },
    { any: ['Let the small stuff go.', '작은 일은 그냥 넘어가세요.'] },
    { any: ['Eat early, decide later.', '일찍 먹고, 결정은 나중에요.'] },
    {
      any: [
        'Keep the texts short and save the rest for later.',
        '문자로는 짧게, 나머지는 나중에 얘기하세요.',
      ],
    },
  ],
}

export const EASY_SECOND: Readonly<Record<Animal, ToDo>> = {
  rat: { any: ['The closet can wait.', '옷장은 다음에 해도 돼요.'] },
  ox: { any: ['The project can wait.', '만들던 건 다음에 해도 돼요.'] },
  tiger: { about: 'sleepIn', any: ['Turn off the alarm.', '알람은 꺼 두세요.'] },
  rabbit: { any: ['Let {N} have the quiet morning.', '조용한 아침은 {N}에게 맡겨 두세요.'] },
  dragon: { any: ['The errands can wait.', '볼일은 다음에 봐도 돼요.'] },
  snake: { any: ['No big questions before breakfast.', '아침밥 전에는 큰 질문을 하지 마세요.'] },
  horse: { any: ['Make lunch the big meal.', '점심을 제일 든든하게 드세요.'] },
  goat: { any: ['Leave room for {N}’s nap.', '{N}의 낮잠 시간은 비워 두세요.'] },
  monkey: { any: ['Nothing big in the evening.', '저녁에는 큰일을 잡지 마세요.'] },
  rooster: {
    about: 'dishes',
    any: ['Dishes done, lights low, nothing else.', '설거지하고, 불 낮추고, 그걸로 끝.'],
  },
  dog: { any: ['Fries count as dinner.', '감자튀김도 저녁이에요.'] },
  pig: { any: ['Leave something good in the fridge.', '냉장고에 맛있는 걸 남겨 두세요.'] },
}

/** {Y} is the year. */
export const BEST_MONTH_FRAME = {
  year: ['Your easiest month of {Y}.', '{Y}년에 두 분이 가장 편한 달이에요.'],
  rest: ['Your easiest month left in {Y}.', '{Y}년에 남은 달 중 두 분이 가장 편한 달이에요.'],
} as const satisfies Record<string, Row>

export const BEST_MONTH: readonly ToDo[] = [
  { any: ['Put the trip here.', '여행은 여기에 넣으세요.'] },
  {
    about: 'start',
    any: ['Start the thing that needs both of you.', '둘이 같이 해야 하는 일을 시작하세요.'],
  },
  { about: 'party', any: ['Have the big dinner.', '큰 저녁 모임은 이때 하세요.'] },
  {
    about: 'moving',
    any: ['Move the couch, or the apartment.', '소파를 옮기세요. 집을 옮겨도 좋고요.'],
    friends: ['Get the whole group together.', '날을 잡아서 다 같이 모이세요.'],
  },
  { any: ['Finish the thing from last year.', '작년에 하다 만 걸 끝내세요.'] },
  { any: ['Say yes to the big invitation.', '큰 초대에 가겠다고 하세요.'] },
  { any: ['Take the photo you’ll put on the wall.', '벽에 걸 사진은 이때 찍으세요.'] },
  { any: ['Learn the thing you’d both be bad at.', '둘 다 못할 것 같은 걸 이때 배워 보세요.'] },
  {
    any: ['Take a Monday off together.', '월요일 하루를 같이 쉬세요.'],
    young: ['Plan one whole day with no plan.', '아무 계획 없는 하루를 같이 보내세요.'],
  },
  {
    any: [
      'Meet the people you keep saying you should meet.',
      '한번 보자고 말만 하던 사람들을 이때 만나세요.',
    ],
  },
]

/** Couples who live together do their taxes in April. */
export const BEST_MONTH_APRIL: Row = [
  'The taxes are due in it, so do them at one table.',
  '세금 신고도 이달이니 한 식탁에서 같이 하세요.',
]

/** {M} is the best month, so the slow one points to a kind one. */
export const SLOW_MONTH: readonly ToDo[] = [
  {
    any: [
      'Small plans only. Put the big one in {M}.',
      '작은 약속만 잡으세요. 큰 건 {M}에 넣으시고요.',
    ],
  },
  {
    any: ['Keep plans loose. The big one goes in {M}.', '약속은 느슨하게. 큰 건 {M}에 넣으세요.'],
    married: ['Not the month to renovate. {M} is.', '집수리는 이 달 말고 {M}에요.'],
  },
  { any: ['Leave one weekend empty. Fill {M} instead.', '주말 하나는 비워 두고, {M}을 채우세요.'] },
  {
    any: [
      'Say no twice, so you can say yes in {M}.',
      '거절은 두 번쯤 해도 돼요. {M}에 좋다고 하면 되니까요.',
    ],
  },
  { any: ['Book nothing big before {M}.', '큰 예약은 {M} 전에는 잡지 마세요.'] },
  {
    any: [
      'Good for soup and early nights. Save the big talk for {M}.',
      '국 끓이고 일찍 자기 좋은 달이에요. 큰 얘기는 {M}에 하시고요.',
    ],
  },
]

/** {n} days, {D} a full date. */
export const TOGETHER = {
  passes: [
    'Add up every day the two of you have been alive. On {D}, it passes {n}. Order the cake.',
    '두 분이 살아온 날을 모두 더해 보세요. {D}에 {n}일을 넘어요. 케이크 하나 시키세요.',
  ],
  exact: [
    'Add up every day the two of you have been alive. On {D}, it’s exactly {n}. Order the cake.',
    '두 분이 살아온 날을 모두 더해 보세요. {D}에 딱 {n}일이에요. 케이크 하나 시키세요.',
  ],
} as const satisfies Record<string, Row>

/* ----------------------------------------------------------------- reasons -- */

/* What follows is for a crush: two or three days to ask for, with one reason for all of them. */

/** {W} below: whose picture it is. Without a name the picture itself stands for the person. */
export const PICTURE_OF: Readonly<Record<'named' | 'unnamed', Row>> = {
  named: ['{N}’s {P}', '{N}의 {P}'],
  unnamed: ['{N}', '{N}'],
}

/** What the element of a day does for a picture: "water feeds Ethan's flower". */
export const FEEDS_PICTURE: Readonly<Record<SajuElement, Row>> = {
  목: ['wood feeds {W}', '나무는 {W|을} 키워요'],
  화: ['fire warms {W}', '불은 {W|을} 데워요'],
  토: ['earth holds {W}', '흙은 {W|을} 품어요'],
  금: ['metal feeds {W}', '쇠는 {W|을} 불러요'],
  수: ['water feeds {W}', '물은 {W|을} 키워요'],
}

/** {X} is the animal of the time, {Y} the animal it meets in {N}'s chart. */
export const TIE_CLAUSE = {
  partnerDay: [
    'the {X} is the classic partner of the {Y} of {N}’s birth day',
    '{X|은} {N}이 태어난 날의 {Y|과} 오래된 짝이에요',
  ],
  partnerBoth: [
    'the {X} is the classic partner of the {Y}, the animal of both your birth days',
    '{X|은} 두 분이 태어난 날의 {Y|과} 오래된 짝이에요',
  ],
  partnerYear: [
    'the {X} is the classic partner of the {Y}, {N}’s birth year',
    '{X|은} {N}의 {Y}띠와 오래된 짝이에요',
  ],
  teamDay: [
    'the {X} is on the team of the {Y} of {N}’s birth day',
    '{X|은} {N}이 태어난 날의 {Y|과} 같은 편이에요',
  ],
  helper: ['the {X} is one of {N}’s helper animals', '{X|은} {N}을 돕는 동물이에요'],
} as const satisfies Record<string, Row>

/**
 * {E} is an element or an animal, {c} and {d} are clauses from above. In `all` {E} stands alone, in
 * the others it brings its article: "a Rabbit", "an Ox". {C} and {D} are days: "January 4".
 */
export const WHY_GOOD = {
  one: ['Why: it’s {E} day, and {c}.', '근거: {E}의 날이에요. {c}.'],
  all: ['Why: these are {E} days, and {c}.', '근거: 모두 {E}의 날이에요. {c}.'],
  two: [
    'Why: {C} is {E} day, and {c}. {D} is {F} day, and {d}.',
    '근거: {C}은 {E}의 날이에요. {c}. {D}은 {F}의 날이에요. {d}.',
  ],
  some: ['Why: {C} is {E} day, and {c}.', '근거: {C}은 {E}의 날이에요. {c}.'],
  markGood: [
    'Why: our own calendar marks them good for both of you.',
    '근거: 저희 달력에서 두 분 모두에게 좋은 날이에요.',
  ],
  markFine: [
    'Why: our own calendar marks them good or ordinary for both of you.',
    '근거: 저희 달력에서 두 분 모두에게 좋은 날이거나 보통 날이에요.',
  ],
} as const satisfies Record<string, Row>

export const WHY_MONTHS = {
  best: ['Why: months have animals, too. {c}.', '근거: 달에도 동물이 있어요. {c}.'],
  both: ['Why: months have animals, too. {c}, and {d}.', '근거: 달에도 동물이 있어요. {c}. {d}.'],
  helpsBoth: ['the {X} month helps you both', '{X}의 달은 두 분을 모두 도와요'],
  helpsOne: [
    'the {X} month helps {N} and is hard on neither of you',
    '{X}의 달은 {N}을 돕고, 두 분 누구에게도 힘들지 않아요',
  ],
  light: ['the {X} month is hard on neither of you', '{X}의 달은 두 분 누구에게도 힘들지 않아요'],
  /** What the animal of the month is to the animal of a birth day: {p} and {q} from MONTH_TIE. */
  tied: ['the {X} month is {p}', '{X}의 달은 {p|이에요}'],
  tiedBoth: ['the {X} month is {p} and {q}', '{X}의 달은 {p|이고}, {q|이에요}'],
  presses: ['the {X} month is hard on both of you', '{X}의 달은 두 분 모두에게 힘든 달이에요'],
} as const satisfies Record<string, Row>

export const MONTH_TIE = {
  partner: ['the old partner of {N}’s {Y} day', '{N}이 태어난 {Y}의 날과 오래된 짝'],
  team: ['on the team of {N}’s {Y} day', '{N}이 태어난 {Y}의 날과 한편'],
  partnerBoth: [
    'the old partner of the {Y} day you were both born on',
    '두 분이 태어난 {Y}의 날과 오래된 짝',
  ],
  teamBoth: ['on the team of the {Y} day you were both born on', '두 분이 태어난 {Y}의 날과 한편'],
} as const satisfies Record<string, Row>

/** For a crush: when to write for a day to meet. */
export const ASK_DAY = {
  /** The row about the hours already says at what time. */
  friday: [
    'Ask for this one. Write two days before, then put the phone in your coat.',
    '이날로 물어보세요. 이틀 전에 보내고, 휴대폰은 외투 주머니에 넣어 두세요.',
  ],
  other: ['Write “{D}” instead of “Friday.”', '“금요일” 대신 “{D}”이라고 쓰세요.'],
} as const satisfies Record<string, Row>
