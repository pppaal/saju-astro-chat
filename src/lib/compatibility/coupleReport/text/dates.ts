/**
 * What to do on the days, in the light stretch and in the months. The dates and the marks come from
 * the calendar engine. In here is only what two people could do with them, and the reasons.
 */
import type { SajuElement } from '../facts/letters'
import type { Animal } from '../facts/letters'
import type { Row } from './fill'

export interface ToDo {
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
        any: [
          'Phones in a drawer tonight. Ask the question you keep saving.',
          '오늘 저녁 휴대폰은 서랍에. 아껴 둔 질문을 하세요.',
        ],
      },
      {
        any: [
          'Call the friend you both miss, and put it on speaker.',
          '둘 다 보고 싶던 그 친구에게 전화하세요. 스피커폰으로요.',
        ],
      },
    ],
    friday: [
      {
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
        any: [
          'Go back to the first place you ate together. Same table, if it’s free.',
          '처음 같이 먹었던 집에 다시 가세요. 비었으면 같은 자리로요.',
        ],
      },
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
    ],
  },
  home: {
    week: [
      {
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
    ],
    friday: [
      { any: ['Order in and finally hang the shelf.', '배달시키고 그 선반을 드디어 다세요.'] },
      {
        any: [
          'Soup, thick socks, and the show you stopped halfway.',
          '따뜻한 국물, 두꺼운 양말, 그리고 보다 만 그 드라마.',
        ],
      },
    ],
    weekend: [
      {
        any: ['Have people over. Six, not twelve.', '사람들을 부르세요. 열둘 말고 여섯.'],
        young: ['Have people over. Four, not ten.', '친구들을 부르세요. 열 말고 넷.'],
      },
      {
        any: [
          'Move the furniture. Wait a week before you move it back.',
          '가구를 옮겨 보세요. 되돌릴지는 일주일 뒤에 정하고요.',
        ],
        friends: [
          'Help one of you move the heavy thing. The other one gets the pizza.',
          '무거운 것 하나를 같이 옮기세요. 피자는 다른 한 분이 사고요.',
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
    ],
  },
  making: {
    week: [
      {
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
    ],
    friday: [
      { any: ['See the show nobody else wanted to see.', '아무도 안 보겠다던 그 공연을 보세요.'] },
      {
        any: [
          'Cook something neither of you can spell.',
          '둘 다 이름도 제대로 못 쓰는 요리를 해 보세요.',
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
    ],
  },
  you: {
    week: [
      {
        any: ['Same couch, two books.', '소파는 하나, 책은 두 권.'],
        friends: ['Same table, two books.', '탁자는 하나, 책은 두 권.'],
      },
      { any: ['Take the long way home, both of you.', '두 분 다 집까지 돌아서 가세요.'] },
    ],
    friday: [
      { any: ['Go home early. Both of you.', '일찍 들어가세요. 두 분 다요.'] },
      {
        any: [
          'No plans. Say it out loud, so it counts.',
          '약속 없는 날. 소리 내서 말해야 진짜 없는 날이에요.',
        ],
      },
    ],
    weekend: [
      { any: ['Sleep in, then a long walk.', '늦잠 자고 길게 걸으세요.'] },
      { any: ['Breakfast twice. Nothing else.', '아침밥을 두 번 드세요. 그게 다예요.'] },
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
    'Today {W} says it first. {G} counts to ten.',
    '오늘은 {W}이 먼저 말해요. {G}은 열까지 세고요.',
  ],
  oneBooks: [
    'One of you books it. The other one gets to be surprised.',
    '한 사람이 예약하고, 다른 한 사람은 깜짝 놀라기로 해요.',
  ],
  flipCoin: [
    'One of you says it out loud today. Flip a coin.',
    '오늘은 한 분이 소리 내서 말하세요. 동전을 던져서 정하고요.',
  ],
} as const satisfies Record<string, Row>

/** Days that everybody plans around. "02-14-2027" has the big game on the same night. */
export const SPECIAL_DAYS: Readonly<Record<string, ToDo>> = {
  '12-24': {
    any: [
      'One table, the good plates, and nobody checks a phone.',
      '식탁 하나에 좋은 접시. 휴대폰은 아무도 안 봐요.',
    ],
  },
  '12-25': {
    any: [
      'Pajamas until lunch. Nobody has to be anywhere.',
      '점심때까지 잠옷. 아무 데도 안 가도 돼요.',
    ],
  },
  '12-31': { any: ['One place, not three.', '세 군데 말고 한 군데에서 보내세요.'] },
  '01-01': { any: ['Sleep in, then a walk. Nothing else.', '늦잠 자고 산책. 그게 다예요.'] },
  '02-14': {
    any: [
      'Stay in. Cook something slow and skip the restaurant line.',
      '집에서 보내세요. 천천히 끓이는 걸 하고 식당 줄은 건너뛰어요.',
    ],
    friends: ['Dinner with the friend who says yes.', '가자고 하면 가는 그 친구와 저녁 드세요.'],
  },
  '02-14-2027': {
    any: [
      'Valentine’s Day and the big game on the same night. Stay in and make chili.',
      '밸런타인데이와 미식축구 결승이 같은 밤이에요. 집에서 칠리를 끓이세요.',
    ],
    friends: [
      'The big game tonight. Make chili for whoever shows up.',
      '오늘 밤은 미식축구 결승이에요. 오는 사람 수만큼 칠리를 끓이세요.',
    ],
  },
  '07-04': {
    any: [
      'Fireworks from a blanket. Bring a second one.',
      '담요 깔고 불꽃놀이. 한 장 더 가져가세요.',
    ],
  },
  thanksgiving: {
    any: [
      'Bring one dish and stay to wash them all.',
      '요리 하나 들고 가서, 설거지까지 하고 오세요.',
    ],
  },
}

export const DATES_TITLE = {
  goodBoth: ['Good for both', '둘 다 좋은 날'],
  fineBoth: ['Fine for both', '둘 다 괜찮은 날'],
  easy: ['Keep it light', '가볍게 보낼 날'],
  months: ['Your month', '두 분의 달'],
  ask: ['Days to ask', '물어보기 좋은 날'],
} as const satisfies Record<string, Row>

export const NO_GOOD_DAY: Row = [
  'No day in the next eight weeks is marked good for both of you.',
  '앞으로 8주 안에는 두 분 모두에게 좋은 날로 나온 날이 없어요.',
]

/** First half by the kind of days, second half by the animal of one of the two. */
export const EASY_FIRST: Readonly<Record<'weekend' | 'week', readonly Row[]>> = {
  weekend: [
    ['Takeout and a movie.', '배달 음식에 영화 한 편.'],
    ['Leftovers and laundry.', '남은 음식 먹고 빨래하세요.'],
    ['One errand, then the couch.', '볼일은 하나만, 그다음은 소파.'],
  ],
  week: [
    ['Answer texts, don’t start debates.', '답장은 하되 토론은 시작하지 마세요.'],
    ['Let the small stuff go.', '작은 일은 그냥 넘어가세요.'],
    ['Eat early, decide later.', '일찍 먹고, 결정은 나중에요.'],
    [
      'Keep the texts short and save the rest for later.',
      '문자로는 짧게, 나머지는 나중에 얘기하세요.',
    ],
  ],
}

export const EASY_SECOND: Readonly<Record<Animal, Row>> = {
  rat: ['The closet can wait.', '옷장은 다음에 해도 돼요.'],
  ox: ['The project can wait.', '만들던 건 다음에 해도 돼요.'],
  tiger: ['Turn off the alarm.', '알람은 꺼 두세요.'],
  rabbit: ['Let {N} have the quiet morning.', '조용한 아침은 {N}에게 맡겨 두세요.'],
  dragon: ['The errands can wait.', '볼일은 다음에 봐도 돼요.'],
  snake: ['No big questions before breakfast.', '아침밥 전에는 큰 질문을 하지 마세요.'],
  horse: ['Make lunch the big meal.', '점심을 제일 든든하게 드세요.'],
  goat: ['Leave room for {N}’s nap.', '{N}의 낮잠 시간은 비워 두세요.'],
  monkey: ['Nothing big in the evening.', '저녁에는 큰일을 잡지 마세요.'],
  rooster: ['Dishes done, lights low, nothing else.', '설거지하고, 불 낮추고, 그걸로 끝.'],
  dog: ['Fries count as dinner.', '감자튀김도 저녁이에요.'],
  pig: ['Leave something good in the fridge.', '냉장고에 맛있는 걸 남겨 두세요.'],
}

/** {Y} is the year. */
export const BEST_MONTH_FRAME = {
  year: ['Your easiest month of {Y}.', '{Y}년에 두 분이 가장 편한 달이에요.'],
  rest: ['Your easiest month left in {Y}.', '{Y}년에 남은 달 중 두 분이 가장 편한 달이에요.'],
} as const satisfies Record<string, Row>

export const BEST_MONTH: readonly ToDo[] = [
  { any: ['Put the trip here.', '여행은 여기에 넣으세요.'] },
  {
    any: ['Start the thing that needs both of you.', '둘이 같이 해야 하는 일을 시작하세요.'],
  },
  { any: ['Have the big dinner.', '큰 저녁 모임은 이때 하세요.'] },
  {
    any: ['Move the couch, or the apartment.', '소파를 옮기세요. 집을 옮겨도 좋고요.'],
    friends: ['Get the whole group together.', '친구들을 전부 모으세요.'],
  },
  { any: ['Finish the thing from last year.', '작년에 하다 만 걸 끝내세요.'] },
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

/**
 * One or two whole sentences about days with something hard in them, told by their names: "Sunday is
 * an Ox day, the opposite of the Goat day Ethan was born on." The rows with `Both` are for one day
 * that is hard on the two of them in the same way, and `also` is for a second thing on one day.
 */
export const WHY_EASY = {
  two: ['Why: {s}. {t}.', '근거: {s}. {t}.'],
  one: ['Why: {s}.', '근거: {s}.'],
  /** Two days in a row often share an element, and it is hard on the same one of the two. */
  sameElement: ['Why: {D} and {E} are {Z} days, {r}.', '근거: {D}과 {E}은 {Z}의 날이라 {r}.'],
  mark: [
    'Why: our own calendar marks these days good for neither of you.',
    '근거: 저희 달력에서 두 분 누구에게도 좋은 날이 아니에요.',
  ],
} as const satisfies Record<string, Row>

export type HardKind = 'day' | 'element' | 'year'

export const HARD_DAY: Readonly<Record<HardKind, Readonly<Record<'one' | 'both' | 'also', Row>>>> =
  {
    /** {X} is the animal of the day with its article, {Y} the animal of the birth day. */
    day: {
      one: [
        '{D} is {X} day, the opposite of the {Y} day {N} was born on',
        '{D}은 {N}이 태어난 {Y}의 날과 정반대인 {Z}의 날이에요',
      ],
      both: [
        '{D} is {X} day, the opposite of the {Y} day you were both born on',
        '{D}은 두 분이 태어난 {Y}의 날과 정반대인 {Z}의 날이에요',
      ],
      also: [
        'It’s also the opposite of the {Y} day {N} was born on',
        '{N}이 태어난 {Y}의 날과도 정반대예요',
      ],
    },
    /** {X} is the element of the day with its article, {r} one of the two lines below. */
    element: {
      one: ['{D} is {X} day, {r}', '{D}은 {Z}의 날이라 {r}'],
      both: ['{D} is {X} day, {r}', '{D}은 {Z}의 날이라 {r}'],
      also: ['It’s also {X} day, {r}', '{Z}의 날이기도 해서 {r}'],
    },
    year: {
      one: [
        '{D} is {X} day, the opposite of {N}’s birth year, the {Y}',
        '{D}은 {N}의 {Y}띠와 정반대인 {Z}의 날이에요',
      ],
      both: [
        '{D} is {X} day, the opposite of the {Y} year you were both born in',
        '{D}은 두 분의 {Y}띠와 정반대인 {Z}의 날이에요',
      ],
      also: ['It’s also the opposite of {N}’s birth year, the {Y}', '{N}의 {Y}띠와도 정반대예요'],
    },
  }

/** {W} and {V} are "Ethan's flower" and "Maya's mountain". */
export const HARD_ON = {
  one: ['hard on {W}', '{W}에게 버거워요'],
  both: ['hard on {W} and on {V}', '{W}에게도, {V}에게도 버거워요'],
} as const satisfies Record<string, Row>

export const WHY_MONTHS = {
  best: ['Our rule: months have animals, too. {c}.', '저희 규칙: 달에도 동물이 있어요. {c}.'],
  both: [
    'Our rule: months have animals, too. {c}, and {d}.',
    '저희 규칙: 달에도 동물이 있어요. {c}. {d}.',
  ],
  helpsBoth: ['the {X} month helps you both', '{X}의 달은 두 분을 모두 도와요'],
  helpsOne: [
    'the {X} month helps {N} and presses on neither of you',
    '{X}의 달은 {N}을 돕고, 두 분 다 누르지 않아요',
  ],
  light: ['the {X} month presses on neither of you', '{X}의 달은 두 분 누구도 누르지 않아요'],
  presses: ['the {X} month presses on both of you', '{X}의 달은 두 분을 모두 눌러요'],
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
