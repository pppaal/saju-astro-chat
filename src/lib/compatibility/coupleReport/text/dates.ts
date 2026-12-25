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

export type WeekPart = 'week' | 'friday' | 'weekend'

/**
 * Something the two do together on a day that is good for both: no errands, and nothing that needs
 * warm weather, because the same lists serve January and July.
 */
export const GOOD_FOR: Readonly<Record<WeekPart, readonly ToDo[]>> = {
  week: [
    {
      about: 'phones',
      any: [
        'Dinner with the phones in a drawer. Ask the question you keep saving.',
        '휴대폰은 서랍에 넣고 저녁 드세요. 아껴 둔 질문도 하고요.',
      ],
    },
    {
      any: [
        'Teach each other one game from when you were ten.',
        '열 살 때 하던 놀이를 하나씩 가르쳐 주세요.',
      ],
    },
    {
      any: [
        'Share one dessert. No talk about the news.',
        '디저트 하나를 나눠 드세요. 뉴스 얘기는 빼고요.',
      ],
    },
    {
      about: 'cooking',
      any: [
        'Breakfast for dinner. Whoever flips the best pancake picks the movie.',
        '저녁으로 팬케이크를 구우세요. 제일 잘 뒤집은 사람이 영화를 골라요.',
      ],
    },
    {
      any: [
        'Make a playlist, one song each, until you run out.',
        '한 곡씩 번갈아 넣어서 노래 목록을 만드세요.',
      ],
    },
    {
      any: [
        'Write down ten places. Cross out nine, together.',
        '가고 싶은 곳 열 군데를 적고, 같이 아홉 군데를 지우세요.',
      ],
    },
    {
      about: 'dinnerOut',
      any: [
        'Order the thing on the menu neither of you can pronounce.',
        '메뉴에서 둘 다 발음도 못 하는 걸 시키세요.',
      ],
    },
    {
      any: [
        'Show each other your worst school photo.',
        '제일 이상하게 나온 졸업 사진을 서로 보여 주세요.',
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
      about: 'sofa',
      any: ['Same couch, two books.', '소파는 하나, 책은 두 권.'],
      friends: ['Same table, two books.', '탁자는 하나, 책은 두 권.'],
    },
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
    { any: ['Karaoke. The first song has to be bad.', '노래방에 가세요. 첫 곡은 꼭 웃긴 걸로요.'] },
    { any: ['Two tickets, bad seats, good company.', '표 두 장. 자리는 멀어도 돼요.'] },
    {
      any: ['See the show nobody else wanted to see.', '아무도 안 보겠다던 그 공연을 보세요.'],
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
      any: [
        'Go to the open mic. Clap for everybody.',
        '누구나 나오는 작은 무대를 보러 가세요. 다들 박수 쳐 주고요.',
      ],
    },
    {
      about: 'sofa',
      any: ['Build the fort. Yes, with blankets.', '담요로 아지트를 만드세요. 네, 진짜로요.'],
    },
    {
      any: [
        'Each of you picks half of the evening. No complaints allowed.',
        '저녁을 절반씩 나눠서 각자 정하세요. 불평은 금지예요.',
      ],
    },
  ],
  weekend: [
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
        'Brunch with the friends who always ask about you two.',
        '늘 두 분 안부를 묻는 친구들과 브런치를 드세요.',
      ],
      young: [
        'Pancakes with everybody. You two are in charge of the stack.',
        '다 같이 팬케이크. 쌓는 건 두 분 담당이에요.',
      ],
    },
    { any: ['Take the class, the one with the clay.', '그 수업을 들어 보세요. 흙 만지는 그거요.'] },
    {
      any: [
        'Visit one museum room, not the whole museum.',
        '박물관에 가서 방 하나만 보세요. 전부 말고요.',
      ],
    },
    {
      about: 'sleepIn',
      any: ['Sleep in, then a long walk.', '늦잠 자고 길게 걸으세요.'],
      friends: ['Late breakfast, then a long walk.', '늦은 아침 먹고 길게 걸으세요.'],
    },
    {
      any: [
        'Go look at some water. A lake, a river, a fountain.',
        '물을 보러 가세요. 호수든, 강이든, 분수든요.',
      ],
    },
    {
      about: 'cooking',
      any: [
        'Bake something from a grandmother’s recipe.',
        '할머니가 하시던 대로 뭔가를 구워 보세요.',
      ],
    },
    {
      any: [
        'Drive until you see a cow. Have lunch there.',
        '소가 보일 때까지 달리고, 거기서 점심을 드세요.',
      ],
      young: [
        'Find the biggest tree in town. Take a photo with it.',
        '동네에서 제일 큰 나무를 찾아서 같이 사진을 찍으세요.',
      ],
    },
    {
      about: 'party',
      any: ['Have people over. Six, not twelve.', '사람들을 부르세요. 열둘 말고 여섯.'],
      young: ['Have people over. Four, not ten.', '친구들을 부르세요. 열 말고 넷.'],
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
        'Take twenty photos of nothing but doors. Pick the best one.',
        '동네를 걸으면서 문만 스무 장 찍으세요. 제일 멋진 문을 뽑고요.',
      ],
    },
  ],
}

/** For a couple, when a day next to February 14 is good for both. */
export const NEAR_VALENTINE: Readonly<Record<'before' | 'after', readonly ToDo[]>> = {
  before: [
    {
      about: 'dinnerOut',
      any: [
        'Valentine’s dinner, one night early. The 14th gets the leftovers.',
        '밸런타인 저녁을 하루 먼저 드세요. 14일에는 남은 걸 먹고요.',
      ],
    },
    {
      about: 'dinnerOut',
      any: [
        'Valentine’s dinner, one night early. Nobody checks the date on the chocolate.',
        '밸런타인 저녁을 하루 먼저 드세요. 초콜릿 날짜는 아무도 안 봐요.',
      ],
    },
    {
      about: 'dinnerOut',
      any: [
        'Valentine’s dinner, one night early. The 14th is for the couch.',
        '밸런타인 저녁을 하루 먼저 드세요. 14일은 소파에서 보내고요.',
      ],
    },
  ],
  after: [
    {
      about: 'dinnerOut',
      any: [
        'Valentine’s dinner, one night late. The chocolate is on sale by now.',
        '밸런타인 저녁을 하루 늦게 드세요. 초콜릿은 벌써 세일이에요.',
      ],
    },
  ],
}

/** Lines that pick up something the report said about this very pair. At most one per report. */
export const PICKED_UP = {
  dinner: [
    'Go to that one dinner {N} never budgets for.',
    '{N}이 예산에 절대 안 넣는 그 저녁을 먹으러 가세요.',
  ],
  numbers: [
    'Cook at home. {N} brings the numbers for the trip.',
    '집에서 요리하세요. 여행 경비는 {N}이 뽑아 와요.',
  ],
  familyLunch: [
    'Lunch with {B}’s family. {A} gets the good chair.',
    '{B}의 가족과 점심 드세요. 좋은 의자는 {A} 차지예요.',
  ],
  oneBooks: [
    'One of you books it. The other one gets to be surprised.',
    '한 사람이 예약하고, 다른 한 사람은 깜짝 놀라기로 해요.',
  ],
  flipCoin: [
    'Say what you’ve both been waiting to say. Flip a coin for who starts.',
    '둘 다 상대가 말하길 기다리던 그 얘기를 하세요. 누가 먼저 할지는 동전으로 정하고요.',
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
      {
        any: [
          'Bake one batch for the neighbors and keep the broken ones.',
          '이웃에게 줄 쿠키를 굽고, 부서진 건 직접 드세요.',
        ],
      },
      {
        any: [
          'Wrap the last gift together. One of you holds the ribbon.',
          '마지막 선물은 같이 포장하세요. 한 사람은 리본을 잡고요.',
        ],
      },
      {
        any: [
          'Play the one song you both know all the words to.',
          '둘 다 가사를 끝까지 아는 그 노래를 트세요.',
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
      {
        any: [
          'Save one present for the quiet hour after dinner.',
          '선물 하나는 저녁 먹고 조용해졌을 때 뜯으세요.',
        ],
      },
      {
        any: [
          'Play the board game with the missing piece.',
          '조각 하나 없어진 그 보드게임을 하세요.',
        ],
      },
      {
        any: [
          'Pie for breakfast. It’s allowed on Christmas.',
          '아침으로 파이. 크리스마스엔 괜찮아요.',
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
      {
        any: [
          'Order the food early. Later on nobody delivers.',
          '음식은 일찍 시키세요. 늦으면 배달이 안 와요.',
        ],
      },
      {
        any: [
          'Pick the ten best photos of the year, five each.',
          '올해 제일 잘 나온 사진을 다섯 장씩, 열 장 고르세요.',
        ],
      },
      {
        any: [
          'Clean out one drawer, then go out and make some noise.',
          '서랍 하나를 비우고, 나가서 시끄럽게 축하하세요.',
        ],
      },
      {
        any: [
          'Each of you names one thing you’re done with. Then toast.',
          '올해로 끝낼 것을 하나씩 말하고, 잔을 부딪치세요.',
        ],
      },
      {
        any: [
          'Watch the ball drop in socks, with popcorn.',
          '양말 바람으로 팝콘 먹으면서 새해 카운트다운을 보세요.',
        ],
      },
      {
        any: [
          'Call the friend who lives three hours ahead. Celebrate twice.',
          '세 시간 먼저 새해를 맞는 친구에게 전화하세요. 축하는 두 번이에요.',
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
      {
        any: ['Late pancakes, in whatever you slept in.', '느지막이 팬케이크. 자던 옷 그대로요.'],
      },
      {
        any: [
          'Take down one thing from the wall. Put up something new.',
          '벽에서 하나를 떼고, 새것 하나를 거세요.',
        ],
      },
      {
        any: [
          'Write down what you did yesterday. Read it next New Year’s.',
          '어제 한 일을 적어 두세요. 내년 이날 읽어 보고요.',
        ],
      },
      {
        any: [
          'Soup, two blankets, and nobody mentions the gym.',
          '따뜻한 국, 담요 두 장. 운동 얘기는 꺼내지 말고요.',
        ],
      },
      {
        any: [
          'Send one message to somebody you missed all last year.',
          '작년 내내 못 본 사람에게 안부를 보내세요.',
        ],
      },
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
          'Go back to where you had your first date. Order the same thing.',
          '첫 데이트 했던 곳에 다시 가세요. 그때 시킨 걸 또 시키고요.',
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
      {
        any: [
          'Breakfast instead of dinner. No line anywhere.',
          '저녁 말고 아침을 같이 드세요. 어딜 가도 줄이 없어요.',
        ],
        friends: [
          'Pancakes for everybody who’s free that morning.',
          '그날 아침 시간 되는 사람 모두와 팬케이크.',
        ],
      },
      {
        any: ['Each of you plans one hour. No hints.', '한 시간씩 각자 계획하세요. 힌트는 없어요.'],
        friends: ['Send flowers to each other’s mothers.', '서로의 어머니께 꽃을 보내세요.'],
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
      {
        any: [
          'The big game is on the same night. Do breakfast instead of dinner.',
          '미식축구 결승이 같은 밤이에요. 저녁 말고 아침을 같이 드세요.',
        ],
        friends: [
          'Everybody brings one dip. Vote at halftime.',
          '다들 소스를 하나씩 가져와서, 중간 공연 때 투표하세요.',
        ],
      },
      {
        any: [
          'Chocolate for breakfast. The big game gets the evening.',
          '아침으로 초콜릿을 드세요. 저녁은 미식축구 결승 차지예요.',
        ],
        friends: ['Root for the team with the better helmets.', '헬멧이 더 예쁜 팀을 응원하세요.'],
      },
      {
        any: [
          'The restaurants are half empty during the big game. Go then.',
          '미식축구 결승 시간엔 식당이 한산해요. 그때 가세요.',
        ],
        friends: [
          'Watch it for the commercials. Rate every one.',
          '광고 보러 모이세요. 하나하나 점수도 매기고요.',
        ],
      },
      {
        any: [
          'One card, one dessert, and the big game with the sound off.',
          '카드 한 장, 디저트 하나, 결승은 소리 끄고 틀어 두세요.',
        ],
        friends: [
          'Bring the food nobody else brings. Pickles count.',
          '아무도 안 가져올 음식을 가져가세요. 피클도 돼요.',
        ],
      },
      {
        any: [
          'Cook the thing from your first dinner. Eat before kickoff.',
          '처음 같이 먹은 저녁을 다시 만들어, 경기 전에 드세요.',
        ],
        friends: [
          'Pick a team by its colors. Lose with style.',
          '유니폼 색으로 팀을 고르세요. 져도 멋있게요.',
        ],
      },
      {
        any: [
          'Write the card now. That night there will be yelling from next door.',
          '카드는 미리 쓰세요. 그날 밤엔 옆집이 시끄러울 거예요.',
        ],
        friends: [
          'One of you explains the rules. The other one brings the wings.',
          '한 사람은 규칙을 설명하고, 한 사람은 닭 날개를 가져와요.',
        ],
      },
      {
        any: [
          'Heart-shaped pizza, the big game, one blanket.',
          '하트 모양 피자, 미식축구 결승, 담요 한 장.',
        ],
        friends: [
          'Invite the friend who has never seen a game.',
          '한 번도 경기를 안 본 친구를 부르세요.',
        ],
      },
      {
        any: [
          'Whoever’s team loses writes the love letter. Fair is fair.',
          '응원한 팀이 진 사람이 편지를 쓰기로 해요. 공평하게요.',
        ],
        friends: [
          'Two snacks, one couch, and a bet for a coffee.',
          '간식 두 가지, 소파 하나, 커피 한 잔 내기.',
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
      {
        any: [
          'Find the one pool that’s open. Bring towels.',
          '이날도 문 여는 수영장을 찾으세요. 수건 챙기고요.',
        ],
      },
      {
        any: [
          'Potato salad, two spoons, one park bench.',
          '감자샐러드, 숟가락 두 개, 공원 벤치 하나.',
        ],
      },
      {
        any: ['Drive to the small town with the parade.', '행진하는 작은 동네까지 가 보세요.'],
        young: [
          'Go see the parade. Stand where the tubas pass.',
          '행진을 보러 가세요. 튜바가 지나가는 자리에 서고요.',
        ],
      },
      {
        any: ['Plant the tomatoes. Eat them in August.', '토마토를 심으세요. 팔월에 먹을 거예요.'],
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
      {
        any: [
          'Find the roof, the hill, or the parking lot with the best view.',
          '제일 잘 보이는 옥상이나 언덕, 주차장을 찾으세요.',
        ],
        young: [
          'Find the hill with the best view. Get there early.',
          '제일 잘 보이는 언덕을 찾아서 일찍 가세요.',
        ],
      },
      {
        any: [
          'One of you brings the pie. The other one brings the bug spray.',
          '한 사람은 파이, 한 사람은 모기약을 가져가세요.',
        ],
      },
      {
        any: [
          'Skip the traffic. Watch the neighbors’ fireworks from the steps.',
          '막히는 길은 건너뛰고, 계단에 앉아 동네 불꽃놀이를 보세요.',
        ],
      },
      {
        any: [
          'Hot dogs at noon, a nap at three, fireworks at nine.',
          '정오엔 핫도그, 세 시엔 낮잠, 아홉 시엔 불꽃놀이.',
        ],
      },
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
      {
        any: [
          'Pack away the fan. Put it where you’ll find it.',
          '선풍기를 넣으세요. 내년에 찾을 수 있는 데로요.',
        ],
      },
      {
        any: [
          'Ice cream for lunch. Summer is almost over.',
          '점심으로 아이스크림. 여름이 거의 끝났으니까요.',
        ],
      },
      {
        any: [
          'Go to the lake after four, when everybody else leaves.',
          '다들 떠나는 네 시 넘어서 호수에 가세요.',
        ],
      },
      {
        any: [
          'Do nothing on purpose. That’s what the day is for.',
          '일부러 아무것도 하지 마세요. 그러라고 있는 날이에요.',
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
      {
        any: [
          'Carve one pumpkin each. No looking until they’re done.',
          '호박을 하나씩 깎으세요. 다 될 때까지 보여 주지 말고요.',
        ],
      },
      {
        any: [
          'One scary movie, one funny one. In that order.',
          '무서운 영화 하나, 웃긴 영화 하나. 꼭 그 순서로요.',
        ],
      },
      {
        any: [
          'Sit on the steps and rate every costume. All tens.',
          '계단에 앉아서 의상마다 점수를 주세요. 전부 10점으로요.',
        ],
      },
      {
        any: [
          'Go as each other. Swap jackets, keep a straight face.',
          '서로로 분장하세요. 겉옷을 바꿔 입고, 웃지 말고요.',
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
      {
        any: [
          'Bring the good leftovers containers. You’ll be the heroes.',
          '남은 음식 담을 통을 챙겨 가세요. 제일 인기 있을 거예요.',
        ],
      },
      {
        any: [
          'Volunteer for the gravy. Nobody bothers the gravy person.',
          '그레이비 소스를 맡으세요. 그 사람은 아무도 안 건드려요.',
        ],
      },
      {
        any: [
          'Take the walk between dinner and pie. Everybody needs it.',
          '저녁과 파이 사이에 산책하세요. 다들 필요해요.',
        ],
      },
      {
        any: [
          'Say thanks for one small thing each. The smaller, the better.',
          '작은 일 하나씩 고맙다고 말하세요. 작을수록 좋아요.',
        ],
      },
    ],
  },
}

/** "New Year's Eve, December 31". {M} is the name of the day, {D} the date. */
export const SPECIAL_LABEL: Row = ['{M}, {D}', '{D}, {M}']

export const DATES_TITLE = {
  months: ['Save this month', '이 달은 비워 두세요'],
  ask: ['Days to ask', '물어보기 좋은 날'],
} as const satisfies Record<string, Row>

export const NO_GOOD_DAY: Row = [
  'No day in the next eight weeks stands out for both of you.',
  '앞으로 8주 안에는 두 분 모두에게 눈에 띄게 좋은 날이 없어요.',
]

/** On a holiday that the calendar of one of the two marks "take it easy". */
export const HOLIDAY_EASY: readonly ToDo[] = [
  { any: ['Go, but don’t be the last to leave.', '가되, 맨 마지막까지 남지는 마세요.'] },
  { any: ['One plan, not three.', '약속은 셋 말고 하나만 잡으세요.'] },
  { any: ['Let somebody else host this one.', '이번 손님은 다른 집에서 맞게 두세요.'] },
  { any: ['Keep it small and go home early.', '조촐하게 보내고 일찍 들어가세요.'] },
]

/** The day to keep small. First half by the part of the week, second half by one of the animals. */
export const EASY_FIRST: Readonly<Record<'weekend' | 'week', readonly ToDo[]>> = {
  weekend: [
    { about: 'sofa', any: ['Takeout and a movie.', '배달 음식에 영화 한 편.'] },
    { any: ['Leftovers. Nobody cooks.', '남은 음식 드세요. 요리는 아무도 안 해요.'] },
    { about: 'sofa', any: ['A short walk, then the couch.', '잠깐 걷고, 그다음은 소파.'] },
    { any: ['A walk around the block is plenty.', '동네 한 바퀴면 충분해요.'] },
    { any: ['Cereal for dinner is allowed.', '저녁은 시리얼로 때워도 돼요.'] },
    { any: ['Stay in and do the puzzle.', '집에서 퍼즐이나 맞추세요.'] },
    { any: ['Nobody has to get dressed.', '하루 종일 잠옷 차림이어도 돼요.'] },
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
    { any: ['Whatever it is, sleep on it.', '무슨 일이든 하룻밤 자고 정하세요.'] },
    { any: ['Early dinner, early bed.', '일찍 먹고 일찍 주무세요.'] },
  ],
}

export const EASY_SECOND: Readonly<Record<Animal, ToDo>> = {
  rat: { any: ['The closet can wait.', '옷장은 다음에 해도 돼요.'] },
  ox: { any: ['The project can wait.', '만들던 건 다음에 해도 돼요.'] },
  tiger: { about: 'sleepIn', any: ['Turn off the alarm.', '알람은 꺼 두세요.'] },
  rabbit: { any: ['Let {N} have the quiet morning.', '조용한 아침은 {N}에게 맡겨 두세요.'] },
  dragon: { any: ['The inbox can wait.', '메일함은 다음에 봐도 돼요.'] },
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
  yearTied: ['One of your easiest months of {Y}.', '{Y}년에 두 분이 편한 달 가운데 하나예요.'],
  rest: ['Your easiest month left in {Y}.', '{Y}년에 남은 달 중 두 분이 가장 편한 달이에요.'],
  restTied: [
    'One of your easiest months left in {Y}.',
    '{Y}년에 남은 달 중 두 분이 편한 달 가운데 하나예요.',
  ],
} as const satisfies Record<string, Row>

export const BEST_MONTH: readonly ToDo[] = [
  { any: ['Put the trip here.', '여행은 여기에 넣으세요.'] },
  {
    about: 'start',
    any: ['Start the thing that needs both of you.', '둘이 같이 해야 하는 일을 시작하세요.'],
  },
  {
    about: 'party',
    any: ['Throw the party you keep talking about.', '말만 하던 그 파티를 이때 여세요.'],
  },
  {
    about: 'moving',
    any: ['Move the couch, or the apartment.', '소파를 옮기세요. 집을 옮겨도 좋고요.'],
    friends: ['Get the whole group together.', '날을 잡아서 다 같이 모이세요.'],
  },
  {
    any: [
      'Hang the picture that’s been leaning on the wall.',
      '벽에 기대 둔 액자를 드디어 거세요.',
    ],
  },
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

/** The easiest month has days that both calendars mark "take it easy", and it says which. */
export const EASY_IN_MONTH: Row = [
  'But take it easy on {D}.',
  '다만 {D|은} 둘 다 쉬어 가는 날이에요.',
]

/** Couples who live together do their taxes in April. */
export const BEST_MONTH_APRIL: Row = [
  'The taxes are due in it, so do them at one table.',
  '세금 신고도 이달이니 한 식탁에서 같이 하세요.',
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

/** {X} is the animal of the day, {Y} the animal of {N}'s birth day or birth year. */
export const TIE_CLAUSE = {
  partnerDay: [
    'the {X} is the old partner of {N}’s {Y} day',
    '{X|은} {N}이 태어난 {Y}의 날과 오래된 짝이에요',
  ],
  partnerBoth: [
    'the {X} is the old partner of the {Y} day you were both born on',
    '{X|은} 두 분이 태어난 {Y}의 날과 오래된 짝이에요',
  ],
  partnerYear: [
    'the {X} is the old partner of {N}’s {Y} year',
    '{X|은} {N}의 {Y}띠와 오래된 짝이에요',
  ],
  teamDay: ['the {X} is on the team of {N}’s {Y} day', '{X|은} {N}이 태어난 {Y}의 날과 한편이에요'],
  /** {W} is somebody's picture: every picture has two animals that help it. */
  helper: [
    'the {X} is one of the two helpers of {W}',
    '{X|은} {W|을} 돕는 두 동물 가운데 하나예요',
  ],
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
} as const satisfies Record<string, Row>

/** What the animal of the month is to the animals of a birthday: {p} and {q} from MONTH_TIE. */
export const WHY_MONTH = {
  one: ['Why: it’s the month of the {X}, {p}.', '근거: {X}의 달이에요. {p|이에요}.'],
  two: [
    'Why: it’s the month of the {X}, {p} and {q}.',
    '근거: {X}의 달이에요. {p|이고}, {q|이에요}.',
  ],
  /** No tie speaks for it, and all the other months are hard on somebody. */
  only: [
    'Why: it’s the month of the {X}, the only one that’s hard on neither of you.',
    '근거: {X}의 달이에요. 두 분 누구에게도 힘들지 않은 달은 이 달뿐이에요.',
  ],
} as const satisfies Record<string, Row>

/** "…of Ana's Dog day", "…of Ben's Tiger year": which animal of whose birthday. */
export const MONTH_TIE = {
  partner: ['the old partner of {o}', '{o|과} 오래된 짝'],
  team: ['on the team of {o}', '{o|과} 한편'],
  /** {P} is "Ana’s Candle": every picture has two animals that help it. */
  helper: ['one of the two helpers of {P}', '{P|을} 돕는 두 동물 가운데 하나'],
  /** The same animal helps both. */
  helperToo: ['of {P}', '{P|을} 돕는 두 동물 가운데 하나'],
} as const satisfies Record<string, Row>

export const BIRTH_ANIMAL = {
  day: ['{N}’s {Y} day', '{N}이 태어난 {Y}의 날'],
  year: ['{N}’s {Y} year', '{N}의 {Y}띠'],
  month: ['{N}’s {Y} month', '{N}이 태어난 {Y}의 달'],
  dayBoth: ['the {Y} day you were both born on', '두 분이 태어난 {Y}의 날'],
  monthBoth: ['the {Y} month you were both born in', '두 분이 태어난 {Y}의 달'],
  yearBoth: ['the {Y} year you were both born in', '두 분의 {Y}띠'],
} as const satisfies Record<string, Row>

/** For a crush: when to write for a day to meet. */
export const ASK_DAY = {
  /** The row about the hours already says at what time. */
  friday: [
    'Ask for this one. Write two days before, then put the phone in your coat.',
    '이날로 물어보세요. 이틀 전에 보내고, 휴대폰은 외투 주머니에 넣어 두세요.',
  ],
  other: ['Write “{D}” instead of “Friday.”', '“금요일” 대신 “{D}”이라고 쓰세요.'],
  otherToo: ['Or make it “{D}.” Same message.', '아니면 “{D}”이라고 하세요. 나머지 말은 똑같이요.'],
} as const satisfies Record<string, Row>
