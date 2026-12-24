/**
 * What wins somebody over, what keeps that person, and the one text that works on them. Only for
 * dating and married: friends, family and everybody under 18 never get to see a line from here.
 *
 * A line says what the person likes. Never what the other one feels or looks like, never
 * "meant for", never a promise. The line on the card and the text to send are always one scene.
 */
import type { Sign } from '../facts/sky'
import type { Row } from './fill'

/**
 * {N} is the person, {O} the other one. A moment, not a kind of person: "somebody who ..." reads as
 * if Ben were still looking, eleven years into a marriage. The Korean ends in 때.
 */
export interface Pull {
  line: Row
  /** Likes to be left alone here. Nobody may say that this one is hurt when nobody asks. */
  quiet?: true
}

/** By Venus. Each one fits the row of the same number in text/notes.ts. */
export const GETS: Readonly<Record<Sign, readonly Pull[]>> = {
  Aries: [
    {
      line: [
        '“On my way,” and never “maybe next week.”',
        '“다음 주쯤?” 말고 “지금 가는 중” 할 때.',
      ],
    },
    {
      line: ['An idea, and out the door ten minutes later.', '생각난 지 십 분 만에 같이 나설 때.'],
    },
    {
      line: [
        '“Come in, it’s warm,” from the middle of a freezing lake.',
        '얼음장 같은 호수에 먼저 들어가서 안 차갑다고 우길 때.',
      ],
    },
    {
      line: [
        'Saying what’s wrong and being done in a minute.',
        '서운한 걸 바로 말하고 일 분 만에 끝낼 때.',
      ],
    },
  ],
  Taurus: [
    {
      line: [
        'The good bread, without having to ask for it.',
        '말 안 했는데 좋아하는 빵을 사 왔을 때.',
      ],
    },
    {
      line: [
        'A home-cooked dinner, and {N} isn’t allowed to help.',
        '저녁을 차려 주면서 {N}은 앉아만 있으라고 할 때.',
      ],
    },
    {
      line: ['The comfortable chair, kept free.', '제일 편한 의자를 비워 놨을 때.'],
    },
    {
      line: ['Dinner with nobody looking at the clock.', '밥을 다 먹고도 아무도 안 일어날 때.'],
    },
  ],
  Gemini: [
    {
      line: [
        'The best story of the day, saved for {N}.',
        '그날 제일 재밌는 얘기를 아껴 뒀다가 해 줄 때.',
      ],
    },
    {
      line: ['A call about nothing much.', '별일 아닌데 전화가 올 때.'],
    },
    {
      line: ['A silly question, asked with a straight face.', '엉뚱한 걸 진지하게 물어볼 때.'],
    },
    {
      line: ['A text from the other side of the party.', '모임 저쪽 끝에서 문자가 올 때.'],
    },
  ],
  Cancer: [
    {
      line: ['The last dumpling, saved without a word.', '말 안 해도 마지막 만두를 남겨 놨을 때.'],
    },
    {
      line: ['Company that asks nothing.', '아무것도 안 묻고 옆에 와서 앉을 때.'],
      quiet: true,
    },
    {
      line: ['A dish {N}’s grandmother used to make.', '{N}의 할머니가 해 주시던 요리가 나올 때.'],
    },
    {
      line: [
        'The ticket from the first movie, still in a drawer.',
        '처음 같이 본 영화 표를 아직 갖고 있을 때.',
      ],
    },
  ],
  Leo: [
    {
      line: [
        'Being bragged about, even when {N} isn’t there.',
        '{N}이 없는 자리에서도 자랑해 줄 때.',
      ],
    },
    {
      line: ['The nice thing, said out loud.', '좋은 말을 소리 내서 해 줄 때.'],
    },
    {
      line: ['Being the picture on the lock screen.', '휴대폰 배경 화면이 {N} 사진일 때.'],
    },
    {
      line: ['Applause before {N} is even done.', '끝내기도 전에 박수부터 나올 때.'],
    },
  ],
  Virgo: [
    {
      line: [
        'The most annoying thing on the list, already done.',
        '할 일 중에 제일 귀찮은 걸 벌써 해 놨을 때.',
      ],
    },
    {
      line: ['The instructions, read by somebody else.', '설명서를 대신 다 읽어 놨을 때.'],
    },
    {
      line: ['A small repair that gets noticed.', '뭘 고쳐 놨는지 말 안 해도 알아볼 때.'],
    },
    {
      line: [
        'The sandwich exactly right, pickles and all.',
        '샌드위치에서 뭘 빼는지까지 기억할 때.',
      ],
    },
  ],
  Libra: [
    {
      line: [
        'A good table, and a hint about what to wear.',
        '좋은 자리를 잡아 두고 뭘 입을지까지 알려 줄 때.',
      ],
    },
    {
      line: ['Two good options instead of twenty.', '스무 개 말고 딱 두 개로 추려 줄 때.'],
    },
    {
      line: ['Being asked about the day first.', '자기 얘기보다 {N}의 하루를 먼저 물을 때.'],
    },
    {
      line: ['The good plates, on a plain Tuesday.', '그냥 화요일인데 좋은 접시가 나올 때.'],
    },
  ],
  Scorpio: [
    {
      line: ['Being told first, and being the only one.', '제일 먼저, 그것도 혼자만 들을 때.'],
    },
    {
      line: [
        'A straight answer to the hard question.',
        '묻기 어려운 질문에 솔직한 대답이 돌아올 때.',
      ],
    },
    {
      line: ['A secret that’s still one ten years later.', '비밀이 십 년 뒤에도 비밀일 때.'],
    },
    { line: ['A phone that’s off, on purpose.', '휴대폰을 일부러 꺼 놨을 때.'] },
  ],
  Sagittarius: [
    {
      line: ['“Get in, I’ll tell you on the way.”', '“일단 타, 가면서 말해 줄게” 할 때.'],
    },
    {
      line: ['A place that’s new to you both.', '둘 다 안 가 본 데로 떠날 때.'],
    },
    { line: ['A packed bag by the door.', '현관에 벌써 가방이 나와 있을 때.'] },
    {
      line: ['A wrong turn that ends up the best part.', '길을 잃었는데 그때부터 재밌을 때.'],
    },
  ],
  Capricorn: [
    {
      line: ['Said on Monday, done on Tuesday.', '월요일에 한 말이 화요일에 벌써 돼 있을 때.'],
    },
    {
      line: ['A plan, and a reservation to go with it.', '계획도 있고 예약까지 돼 있을 때.'],
    },
    {
      line: [
        'Showing up on time and finding {O} already there.',
        '제시간에 갔는데 {O}이 먼저 와 있을 때.',
      ],
    },
    {
      line: ['The puzzle finished, all thousand pieces.', '천 조각 퍼즐을 끝까지 맞출 때.'],
    },
  ],
  Aquarius: [
    {
      line: [
        'Something weird, sent to {N} before anybody else.',
        '이상한 걸 보고 {N}에게 제일 먼저 보낼 때.',
      ],
    },
    {
      line: ['A crazy idea, tried out on {N} first.', '엉뚱한 생각을 {N}에게 제일 먼저 말할 때.'],
    },
    {
      line: [
        'Never hearing, “Nobody does it that way.”',
        '“남들은 그렇게 안 해”라는 말을 안 들을 때.',
      ],
    },
    {
      line: ['A call out of nowhere, about penguins.', '느닷없이 전화해서 펭귄에 대해 물을 때.'],
    },
  ],
  Pisces: [
    {
      line: ['A song, sent for no reason.', '아무 이유 없이 노래 한 곡이 올 때.'],
    },
    {
      line: [
        'Last night’s dream, told with every detail.',
        '간밤에 꾼 꿈을 하나도 안 빼고 얘기해 줄 때.',
      ],
    },
    {
      line: ['Stopping on the way home to look at the moon.', '집에 가다 멈춰서 같이 달을 볼 때.'],
    },
    {
      line: ['Crying at the same dog food commercial.', '개 사료 광고를 보고 같이 울 때.'],
    },
  ],
}

/** What the partner's half of a birth day is to its owner: the ten old names. */
export type Seat =
  | '비견'
  | '겁재'
  | '식신'
  | '상관'
  | '편재'
  | '정재'
  | '편관'
  | '정관'
  | '편인'
  | '정인'

export interface Keep extends Pull {
  /** The text to send when Venus is unsure. The same scene as the line. */
  note: Row
  /** For two people who live together. */
  noteMarried?: Row
}

export interface SeatRow {
  /** The end of "In saju {N} goes for ...". One wording, and every scene shows it. */
  says: Row
  scenes: readonly Keep[]
}

export const KEEPS: Readonly<Record<Seat, SeatRow>> = {
  비견: {
    says: ['an equal', '대등한 사람'],
    scenes: [
      {
        line: [
          'A Saturday apart, then dinner together.',
          '토요일은 따로 보내고 저녁은 같이 먹을 때.',
        ],
        note: [
          'You do your thing today. Dinner at seven?',
          '오늘은 너 할 거 해. 일곱 시에 저녁 먹을래?',
        ],
      },
      {
        line: ['Half the dishes each, half the driving each.', '설거지도 운전도 반반 할 때.'],
        note: [
          'I’ll drive there, you drive back. Deal?',
          '갈 땐 내가 운전할게, 올 땐 네가 해. 어때?',
        ],
      },
      {
        line: ['Taking turns, even with the good seat.', '좋은 자리까지 번갈아 앉을 때.'],
        note: [
          'You had the window last time. My turn.',
          '지난번엔 네가 창가였으니까 이번엔 내 차례야.',
        ],
      },
      {
        line: [
          'Seeing separate friends and comparing stories later.',
          '각자 친구를 만나고 와서 서로 얘기해 줄 때.',
        ],
        note: [
          'Out with my friends tonight. You see yours. Compare later?',
          '오늘은 나는 내 친구들, 너는 네 친구들. 이따 얘기해 줘.',
        ],
      },
    ],
  },
  겁재: {
    says: ['somebody just as stubborn', '똑같이 고집 있는 사람'],
    scenes: [
      {
        line: ['Losing now and then, and laughing about it.', '가끔 지고, 져도 같이 웃을 때.'],
        note: [
          'Race you there. Loser buys lunch.',
          '누가 먼저 도착하나 보자. 진 사람이 점심 사기.',
        ],
      },
      {
        line: ['Never being allowed to win.', '일부러 져 주지 않을 때.'],
        note: ['Rematch tonight. I’ve been practicing.', '오늘 밤 다시 붙자. 나 연습했어.'],
      },
      {
        line: ['“Bet you can’t,” and then a helping hand.', '“못 할걸?” 해 놓고 도와줄 때.'],
        note: ['Bet you can’t finish it this week.', '이번 주 안에는 못 끝낼걸?'],
      },
      {
        line: [
          'A board game, with every point counted out loud.',
          '보드게임 하면서 점수를 소리 내서 셀 때.',
        ],
        note: [
          'That’s four to three for me. Just saying.',
          '지금 사 대 삼으로 내가 이기고 있어. 그냥 그렇다고.',
        ],
      },
    ],
  },
  식신: {
    says: ['somebody who loves to eat', '먹는 걸 좋아하는 사람'],
    scenes: [
      {
        line: [
          'Seconds, and then the recipe, please.',
          '한 그릇 더 달라고 하고 레시피까지 물을 때.',
        ],
        note: ['Save me a plate. I’m starving.', '내 것도 남겨 둬. 나 배고파.'],
      },
      {
        line: [
          'A hungry face whenever {N} feels like cooking.',
          '{N}이 요리하고 싶을 때마다 배고프다고 할 때.',
        ],
        note: ['What are you making? I’ll bring dessert.', '뭐 만들어? 디저트는 내가 사 갈게.'],
      },
      {
        line: ['The menu, read out loud on the way there.', '가는 길에 메뉴를 소리 내서 읽을 때.'],
        note: ['They have dumplings. They have pie. Hurry.', '만두도 있대. 파이도 있대. 빨리 와.'],
      },
      {
        line: [
          'An hour in the car for one good sandwich.',
          '맛있는 샌드위치 하나 먹으러 한 시간을 갈 때.',
        ],
        note: ['It’s an hour away and worth it. Get in.', '한 시간 거리인데 갈 만해. 타.'],
      },
    ],
  },
  상관: {
    says: ['somebody {N} can be honest with', '솔직해질 수 있는 사람'],
    scenes: [
      {
        line: [
          'A laugh at the joke {N} tells nobody else.',
          '{N}이 남들에겐 안 하는 농담에 웃어 줄 때.',
        ],
        note: ['Tell me the joke again. The bad one.', '그 농담 또 해 줘. 남들한텐 안 하는 거.'],
      },
      {
        line: ['Being asked what {N} really thinks.', '{N}의 진짜 생각을 물어볼 때.'],
        note: [
          'What did you really think of it? I can take it.',
          '솔직히 어땠어? 나 들을 준비 됐어.',
        ],
      },
      {
        line: ['“Go on,” when {N} stops halfway.', '{N}이 말하다 멈추면 “계속해 봐” 할 때.'],
        note: [
          'You stopped halfway. I want the rest.',
          '너 아까 말하다 말았잖아. 나머지도 듣고 싶어.',
        ],
      },
      {
        line: [
          'Saying what everybody’s thinking, and getting a laugh.',
          '{N}이 다들 속으로만 하는 말을 했는데 웃어 줄 때.',
        ],
        note: ['You said it. I was only thinking it.', '네가 말했네. 난 속으로만 했는데.'],
      },
    ],
  },
  편재: {
    says: ['somebody who’s up for anything', '뭐든 해 보는 사람'],
    scenes: [
      {
        line: [
          'A plan that changes halfway there, and it’s fine.',
          '가다가 계획이 바뀌어도 괜찮다고 할 때.',
        ],
        note: ['Change of plans. Get your coat.', '계획 바뀌었어. 외투 챙겨.'],
      },
      {
        line: ['A yes before {N} even says where.', '어디 가는지 말하기도 전에 간다고 할 때.'],
        note: [
          'I’m coming along. I don’t need to know where.',
          '나도 같이 갈래. 어딘지는 몰라도 돼.',
        ],
      },
      {
        line: [
          'Going out for milk and finding a flea market.',
          '우유 사러 나갔다가 벼룩시장까지 보고 올 때.',
        ],
        note: [
          'Went for milk. Found a flea market. Come.',
          '우유 사러 나왔다가 벼룩시장 찾았어. 와.',
        ],
      },
      {
        line: ['Making friends with the next table.', '옆자리 사람들과 금방 친해질 때.'],
        note: [
          'We’re at the big table now. I know everybody.',
          '우리 큰 자리로 옮겼어. 나 벌써 다 친해졌어.',
        ],
      },
    ],
  },
  정재: {
    says: ['somebody to count on', '믿을 수 있는 사람'],
    scenes: [
      {
        line: ['A Friday that means Friday.', '금요일이라고 하면 정말 금요일일 때.'],
        note: [
          'Friday, like I said. I’m bringing the food.',
          '말한 대로 금요일이야. 먹을 건 내가 가져갈게.',
        ],
        noteMarried: [
          'Friday, like I said. I’m picking up the food.',
          '말한 대로 금요일이야. 먹을 건 내가 사 올게.',
        ],
      },
      {
        line: ['The same order as on the first date.', '첫 데이트 때 먹은 걸 아직도 시킬 때.'],
        note: ['Same place, same table, same order?', '거기, 그 자리, 그 메뉴로 갈까?'],
      },
      {
        line: ['Whatever {N} left behind, kept safe.', '{N}이 두고 간 물건을 잘 챙겨 놨을 때.'],
        note: ['Found your umbrella. It’s by my door.', '네 우산 찾았어. 우리 집 문 앞에 있어.'],
        noteMarried: [
          'Found your umbrella. It’s back in the closet.',
          '네 우산 찾았어. 다시 신발장에 넣어 놨어.',
        ],
      },
      {
        line: ['The tires, checked before the trip.', '떠나기 전에 타이어부터 봐 놨을 때.'],
        note: ['Checked the tires. We’re good to go.', '타이어 봤어. 이제 가도 돼.'],
      },
    ],
  },
  편관: {
    says: ['somebody who pushes back', '할 말은 하는 사람'],
    scenes: [
      {
        line: [
          '“You’re wrong,” and dinner together anyway.',
          '아니라고 말하고도 저녁은 같이 먹을 때.',
        ],
        note: ['I still think you’re wrong. Dinner?', '난 아직 네가 틀린 것 같아. 저녁 먹을래?'],
      },
      {
        line: ['“Bad idea,” and coming along anyway.', '별로라고 하면서도 같이 가 줄 때.'],
        note: ['Bad idea. I’m coming with you.', '별로인 생각이야. 그래도 같이 갈게.'],
      },
      {
        line: ['Being told to put the phone away and eat.', '휴대폰 내려놓고 밥 먹으라고 할 때.'],
        note: ['Phone down. Eat first.', '휴대폰 내려놔. 밥부터 먹어.'],
      },
      {
        line: [
          '“You can do better,” when it’s true.',
          '“더 잘할 수 있잖아” 하는데 그 말이 맞을 때.',
        ],
        note: ['That’s good. Now show me the other one.', '그것도 좋은데, 다른 것도 보여 줘.'],
      },
    ],
  },
  정관: {
    says: ['somebody who keeps a promise', '약속을 지키는 사람'],
    scenes: [
      {
        line: ['A promise from March, kept in May.', '삼월에 한 약속을 오월에 지킬 때.'],
        note: ['Still on for Friday. I wrote it down.', '금요일 그대로야. 적어 놨어.'],
      },
      {
        line: ['A text about being five minutes late.', '오 분 늦는 것도 미리 말해 줄 때.'],
        note: ['Five minutes late. I said I’d tell you.', '나 오 분 늦어. 늦으면 말한다고 했잖아.'],
      },
      {
        line: [
          'A borrowed book that comes back with a note in it.',
          '빌려 간 책이 쪽지까지 들어서 돌아올 때.',
        ],
        note: ['Your book’s back. Page forty was the best.', '책 돌려놨어. 사십 쪽이 제일 좋았어.'],
      },
      {
        line: [
          'The faucet, fixed on Saturday as promised.',
          '토요일에 고친다던 수도꼭지가 토요일에 고쳐졌을 때.',
        ],
        note: [
          'No more dripping. It only took three videos.',
          '이제 물 안 새. 영상 세 개 보고 고쳤어.',
        ],
      },
    ],
  },
  편인: {
    says: ['somebody who gets {N}', '알아주는 사람'],
    scenes: [
      {
        line: [
          '“Show me,” about the odd thing {N} is working on.',
          '{N}이 만드는 엉뚱한 걸 보여 달라고 할 때.',
        ],
        note: ['Show me the thing you were working on.', '만들던 거 나도 보여 줘.'],
      },
      {
        line: [
          'An evening alone, before {N} has to ask for it.',
          '혼자 있고 싶은 저녁을 먼저 알아줄 때.',
        ],
        note: [
          'Take the evening for yourself. Call me tomorrow.',
          '오늘 저녁은 너 혼자 써. 내일 전화해.',
        ],
        noteMarried: [
          'Take the evening for yourself. I’ve got the kitchen.',
          '오늘 저녁은 너 혼자 써. 부엌은 내가 맡을게.',
        ],
        quiet: true,
      },
      {
        line: [
          'A movie with no ending, and an hour of talking about it.',
          '결말이 없는 영화를 보고 한참 얘기할 때.',
        ],
        note: [
          'So the lighthouse wasn’t real? Call me.',
          '그럼 그 등대는 진짜가 아니었던 거야? 전화해.',
        ],
      },
      {
        line: ['A question about the book, not about the job.', '일 얘기 말고 책 얘기를 물을 때.'],
        note: ['Never mind work. What are you reading?', '일 얘기는 됐고. 요즘 뭐 읽어?'],
      },
    ],
  },
  정인: {
    says: ['somebody who looks after {N}', '챙겨 주는 사람'],
    scenes: [
      {
        line: ['Soup before {N} asks for it.', '말하기 전에 국이 끓고 있을 때.'],
        note: ['I made too much soup. Open the door.', '국을 너무 많이 끓였어. 문 열어.'],
        noteMarried: ['Soup’s ready. Yours is on the stove.', '국 끓여 놨어. 네 건 냄비에 있어.'],
      },
      {
        line: [
          'The charger {N} forgot, in {O}’s bag.',
          '{N}이 깜빡한 충전기가 {O}의 가방에 있을 때.',
        ],
        note: ['I have your charger. You’re welcome.', '네 충전기 내가 챙겼어. 고맙지?'],
      },
      {
        line: ['The show, stopped where {N} fell asleep.', '보다가 잠든 데서 멈춰 놨을 때.'],
        note: [
          'You fell asleep at the good part. I stopped it.',
          '제일 재밌는 데서 잠들었더라. 멈춰 놨어.',
        ],
      },
      {
        line: ['“Did you eat?” before anything else.', '다른 말보다 “밥은 먹었어?”가 먼저일 때.'],
        note: ['There’s a sandwich with your name on it.', '네 이름 적힌 샌드위치 있어.'],
      },
    ],
  },
}

/** The old rule behind "keeps": half of a birth day stands for the partner. */
export const WHY_PULL = {
  both: [
    'Why: {N}’s Venus, the planet of affection, is in {S}, which {g}. In saju {N} goes for {s}.',
    '근거: 애정의 별 금성이 {N}은 {g} {S}에 있어요. 사주로 보면 {s|이} 맞는 짝이에요.',
  ],
  /** The second one of two people with the same sign. The page may show this card first. */
  bothAgain: [
    'Why: {N}’s Venus, the planet of affection, is in {S}. In saju {N} goes for {s}.',
    '근거: 애정의 별 금성이 {N}은 {S}에 있어요. 사주로 보면 {s|이} 맞는 짝이에요.',
  ],
  /** The second one of two people with the same half of the birth day. */
  alsoSeat: [
    'Why: {N}’s Venus, the planet of affection, is in {S}, which {g}. In saju {N} goes for {s}, like {O}.',
    '근거: 애정의 별 금성이 {N}은 {g} {S}에 있어요. 사주로 보면 {N}에게도 {s|이} 맞는 짝이에요.',
  ],
  alsoBoth: [
    'Why: {N}’s Venus, the planet of affection, is in {S}. In saju {N} goes for {s}, like {O}.',
    '근거: 애정의 별 금성이 {N}은 {S}에 있어요. 사주로 보면 {N}에게도 {s|이} 맞는 짝이에요.',
  ],
  /** Venus changed signs that day, and the time is missing. */
  seat: [
    'Why: in saju half of a birth day stands for the partner. {N} goes for {s}.',
    '근거: 사주에서 태어난 날의 절반은 짝의 자리예요. {N}에게는 {s|이} 맞는 짝이에요.',
  ],
} as const satisfies Record<string, Row>

/** In place of the scene when Venus changed signs around that birth. {N} is the person of the card. */
export const NO_VENUS = {
  time: [
    'Venus, the planet of affection, changed signs the day {N} was born. Add the birth time, and we can say it.',
    '애정의 별인 금성이 {N}이 태어난 날 별자리를 옮겼어요. 태어난 시간을 넣으면 알려 드릴 수 있어요.',
  ],
  city: [
    'Venus, the planet of affection, changed signs around the hour {N} was born. Add the birth city, and we can say it.',
    '애정의 별인 금성이 {N}이 태어날 무렵 별자리를 옮겼어요. 태어난 도시를 넣으면 알려 드릴 수 있어요.',
  ],
} as const satisfies Record<'time' | 'city', Row>

/** One tap away: where the partner's place is, and why it says this. */
export const HOW_PULL: Row = [
  'In saju a birth day has two halves. One is you, the other one is your partner. {N}’s other half is {x}, and next to {N}’s own half it stands for {s}.',
  '사주에서 태어난 날은 둘로 나뉘어요. 한쪽은 나, 한쪽은 짝이에요. {N}의 짝 자리는 {X|이고}, {N}의 자리와 견주면 {s|을} 뜻해요.',
]
