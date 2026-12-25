/**
 * What wins somebody over, what keeps that person, and the one text that works on them. Only for
 * dating and married: friends, family and everybody under 18 never get to see a line from here.
 *
 * The English says what to do, in one plain sentence to the other one: "Send a song for no reason."
 * Never that the other one does it already, because nobody told us, never "meant for", never a
 * promise. The line on the card and the text to send are always one scene.
 */
import type { Sign } from '../facts/sky'
import type { Row } from './fill'

/**
 * {N} is the person, {O} the other one. Never "somebody who ...": that reads as if Ben were still
 * looking, eleven years into a marriage. The Korean names the moment and ends in 때.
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
        'Say, “On my way,” and never, “Maybe next week.”',
        '“다음 주쯤?” 말고 “지금 가는 중” 할 때.',
      ],
    },
    {
      line: [
        'Have an idea, and be out the door ten minutes later.',
        '생각난 지 십 분 만에 같이 나설 때.',
      ],
    },
    {
      line: ['Walk into the freezing lake first.', '얼음장 같은 호수에 제일 먼저 들어갈 때.'],
    },
    {
      line: [
        'Say what’s wrong, and be done in a minute.',
        '서운한 걸 바로 말하고 일 분 만에 끝낼 때.',
      ],
    },
  ],
  Taurus: [
    {
      line: ['Bring the good bread without being asked.', '말 안 했는데 좋아하는 빵을 사 왔을 때.'],
    },
    {
      line: [
        'Cook dinner, and don’t let {N} help.',
        '저녁을 차려 주면서 {N}은 앉아만 있으라고 할 때.',
      ],
    },
    {
      line: ['Keep the comfortable chair free.', '제일 편한 의자를 비워 놨을 때.'],
    },
    {
      line: ['Stay at the table long after dinner.', '밥을 다 먹고도 한참 같이 앉아 있을 때.'],
    },
  ],
  Gemini: [
    {
      line: [
        'Save the best story of the day for {N}.',
        '그날 제일 재밌는 얘기를 아껴 뒀다가 해 줄 때.',
      ],
    },
    {
      line: ['Call about nothing much.', '별일 아닌데 전화가 올 때.'],
    },
    {
      line: ['Ask a silly question with a straight face.', '엉뚱한 걸 진지하게 물어볼 때.'],
    },
    {
      line: ['Text {N} from the other side of the party.', '모임 저쪽 끝에서 문자가 올 때.'],
    },
  ],
  Cancer: [
    {
      line: [
        'Save {N} the last dumpling without a word.',
        '말 안 해도 마지막 만두를 남겨 놨을 때.',
      ],
    },
    {
      line: [
        'Sit down next to {N} and don’t ask what’s wrong.',
        '옆에 와서 앉기만 하고 무슨 일인지 안 물을 때.',
      ],
      quiet: true,
    },
    {
      line: [
        'Cook something {N}’s grandmother used to make.',
        '{N}의 할머니가 해 주시던 요리가 나올 때.',
      ],
    },
    {
      line: [
        'Keep the ticket from your first movie together.',
        '처음 같이 본 영화 표를 아직 갖고 있을 때.',
      ],
    },
  ],
  Leo: [
    {
      line: ['Brag about {N}, even when {N} isn’t there.', '{N}이 없는 자리에서도 자랑해 줄 때.'],
    },
    {
      line: ['Say the nice thing out loud.', '좋은 말을 소리 내서 해 줄 때.'],
    },
    {
      line: ['Put {N} on your lock screen.', '휴대폰 배경 화면이 {N} 사진일 때.'],
    },
    {
      line: [
        'Sit in the front row and clap the loudest.',
        '맨 앞줄에 앉아서 제일 크게 박수 칠 때.',
      ],
    },
  ],
  Virgo: [
    {
      line: [
        'Check off the most annoying thing on {N}’s list.',
        '할 일 중에 제일 귀찮은 걸 벌써 해 놨을 때.',
      ],
    },
    {
      line: ['Be the one who reads the instructions.', '설명서를 대신 다 읽어 놨을 때.'],
    },
    {
      line: ['Notice the small thing {N} fixed.', '뭘 고쳐 놨는지 말 안 해도 알아볼 때.'],
    },
    {
      line: [
        'Get {N}’s sandwich exactly right, pickles and all.',
        '샌드위치에서 뭘 빼는지까지 기억할 때.',
      ],
    },
  ],
  Libra: [
    {
      line: [
        'Book a good table and hint at what to wear.',
        '좋은 자리를 잡아 두고 뭘 입을지까지 알려 줄 때.',
      ],
    },
    {
      line: ['Offer two good options instead of twenty.', '스무 개 말고 딱 두 개로 추려 줄 때.'],
    },
    {
      line: ['Ask about {N}’s day first.', '자기 얘기보다 {N}의 하루를 먼저 물을 때.'],
    },
    {
      line: ['Get out the good plates on a plain Tuesday.', '그냥 화요일인데 좋은 접시가 나올 때.'],
    },
  ],
  Scorpio: [
    {
      line: ['Tell {N} first, and tell nobody else.', '제일 먼저, 그것도 혼자만 들을 때.'],
    },
    {
      line: [
        'Give a straight answer to the hard question.',
        '묻기 어려운 질문에 솔직한 대답이 돌아올 때.',
      ],
    },
    {
      line: [
        'Tell the whole story, even the embarrassing part.',
        '창피한 부분까지 다 얘기해 줄 때.',
      ],
    },
    { line: ['Turn your phone off and listen.', '휴대폰을 끄고 얘기를 들어 줄 때.'] },
  ],
  Sagittarius: [
    {
      line: ['Say, “Get in, I’ll tell you on the way.”', '“일단 타, 가면서 말해 줄게” 할 때.'],
    },
    {
      line: ['Go somewhere neither of you has been.', '둘 다 안 가 본 데로 떠날 때.'],
    },
    { line: ['Put a packed bag by the door.', '현관에 벌써 가방이 나와 있을 때.'] },
    {
      line: ['Take a wrong turn and enjoy it.', '길을 잃고도 재밌어할 때.'],
    },
  ],
  Capricorn: [
    {
      line: [
        'Say it on Monday, and have it done on Tuesday.',
        '월요일에 한 말이 화요일에 벌써 돼 있을 때.',
      ],
    },
    {
      line: ['Have a plan, and a reservation to go with it.', '계획도 있고 예약까지 돼 있을 때.'],
    },
    {
      line: ['Be there first, even when {N} is on time.', '제시간에 갔는데 {O}이 먼저 와 있을 때.'],
    },
    {
      line: ['Finish the puzzle, all thousand pieces.', '천 조각 퍼즐을 끝까지 맞출 때.'],
    },
  ],
  Aquarius: [
    {
      line: [
        'See something weird, and send it to {N} first.',
        '이상한 걸 보고 {N}에게 제일 먼저 보낼 때.',
      ],
    },
    {
      line: ['Try out your crazy idea on {N} first.', '엉뚱한 생각을 {N}에게 제일 먼저 말할 때.'],
    },
    {
      line: ['Never say, “Nobody does it that way.”', '“남들은 그렇게 안 해”라는 말을 안 들을 때.'],
    },
    {
      line: [
        'Call out of nowhere to ask about penguins.',
        '느닷없이 전화해서 펭귄에 대해 물을 때.',
      ],
    },
  ],
  Pisces: [
    {
      line: ['Send a song for no reason.', '아무 이유 없이 노래 한 곡이 올 때.'],
    },
    {
      line: [
        'Tell {N} last night’s dream with every detail.',
        '간밤에 꾼 꿈을 하나도 안 빼고 얘기해 줄 때.',
      ],
    },
    {
      line: ['Stop on the way home to look at the moon.', '집에 가다 멈춰서 같이 달을 볼 때.'],
    },
    {
      line: ['Cry at the same dog food commercial.', '개 사료 광고를 보고 같이 울 때.'],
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
          'Spend Saturday apart, then have dinner together.',
          '토요일은 따로 보내고 저녁은 같이 먹을 때.',
        ],
        note: [
          'You do your thing today. Dinner at seven?',
          '오늘은 너 할 거 해. 일곱 시에 저녁 먹을래?',
        ],
      },
      {
        line: ['Split the dishes and the driving, half and half.', '설거지도 운전도 반반 할 때.'],
        note: [
          'I’ll drive there, you drive back. Deal?',
          '갈 땐 내가 운전할게, 올 땐 네가 해. 어때?',
        ],
      },
      {
        line: ['Take turns, even with the good seat.', '좋은 자리까지 번갈아 앉을 때.'],
        note: [
          'You had the window last time. My turn.',
          '지난번엔 네가 창가였으니까 이번엔 내 차례야.',
        ],
      },
      {
        line: [
          'See separate friends, and compare stories later.',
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
        line: [
          'Turn it into a race, and laugh when you lose.',
          '뭐든 시합으로 만들고, 져도 웃을 때.',
        ],
        note: [
          'Race you there. Loser buys lunch.',
          '누가 먼저 도착하나 보자. 진 사람이 점심 사기.',
        ],
      },
      {
        line: ['Don’t let {N} win.', '일부러 져 주지 않을 때.'],
        note: ['Rematch tonight. I’ve been practicing.', '오늘 밤 다시 붙자. 나 연습했어.'],
      },
      {
        line: ['Say, “Bet you can’t,” and then help.', '“못 할걸?” 해 놓고 도와줄 때.'],
        note: ['Bet you can’t finish it this week.', '이번 주 안에는 못 끝낼걸?'],
      },
      {
        line: [
          'Count every point of the board game out loud.',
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
          'Take seconds, then ask for the recipe.',
          '한 그릇 더 달라고 하고 레시피까지 물을 때.',
        ],
        note: ['Save me a plate. I’m starving.', '내 것도 남겨 둬. 나 배고파.'],
      },
      {
        line: [
          'Be hungry whenever {N} feels like cooking.',
          '{N}이 요리하고 싶을 때마다 배고프다고 할 때.',
        ],
        note: ['What are you making? I’ll bring dessert.', '뭐 만들어? 디저트는 내가 사 갈게.'],
      },
      {
        line: ['Read the menu out loud on the way there.', '가는 길에 메뉴를 소리 내서 읽을 때.'],
        note: ['They have dumplings. They have pie. Hurry.', '만두도 있대. 파이도 있대. 빨리 와.'],
      },
      {
        line: [
          'Drive an hour for one good sandwich.',
          '맛있는 샌드위치 하나 먹으러 한 시간을 갈 때.',
        ],
        note: ['It’s an hour away and worth it. Get in.', '한 시간 거리인데 갈 만해. 타.'],
      },
    ],
  },
  상관: {
    says: ['somebody who can take the truth', '솔직해질 수 있는 사람'],
    scenes: [
      {
        line: [
          'Laugh at the joke {N} tells nobody else.',
          '{N}이 남들에겐 안 하는 농담에 웃어 줄 때.',
        ],
        note: ['Tell me the joke again. The bad one.', '그 농담 또 해 줘. 남들한텐 안 하는 거.'],
      },
      {
        line: ['Ask what {N} really thinks.', '{N}의 진짜 생각을 물어볼 때.'],
        note: [
          'What did you really think of it? I can take it.',
          '솔직히 어땠어? 나 들을 준비 됐어.',
        ],
      },
      {
        line: ['Say, “Go on,” when {N} stops halfway.', '{N}이 말하다 멈추면 “계속해 봐” 할 때.'],
        note: [
          'You stopped halfway. I want the rest.',
          '너 아까 말하다 말았잖아. 나머지도 듣고 싶어.',
        ],
      },
      {
        line: [
          'Laugh when {N} says what everybody’s thinking.',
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
          'Change the plan halfway there, and be fine with it.',
          '가다가 계획이 바뀌어도 괜찮다고 할 때.',
        ],
        note: ['Change of plans. Get your coat.', '계획 바뀌었어. 외투 챙겨.'],
      },
      {
        line: ['Say yes before {N} even says where.', '어디 가는지 말하기도 전에 간다고 할 때.'],
        note: [
          'I’m coming along. I don’t need to know where.',
          '나도 같이 갈래. 어딘지는 몰라도 돼.',
        ],
      },
      {
        line: [
          'Go out for milk and stop at a flea market.',
          '우유 사러 나갔다가 벼룩시장까지 보고 올 때.',
        ],
        note: [
          'Went for milk. Found a flea market. Come.',
          '우유 사러 나왔다가 벼룩시장 찾았어. 와.',
        ],
      },
      {
        line: ['Make friends with the next table.', '옆자리 사람들과 금방 친해질 때.'],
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
        line: ['Say Friday and mean Friday.', '금요일이라고 하면 정말 금요일일 때.'],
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
        line: [
          'Order the same thing as on your first date.',
          '첫 데이트 때 먹은 걸 아직도 시킬 때.',
        ],
        note: ['Same place, same table, same order?', '거기, 그 자리, 그 메뉴로 갈까?'],
      },
      {
        line: ['Keep the umbrella {N} forgot.', '{N}이 두고 간 우산을 잘 챙겨 놨을 때.'],
        note: ['Found your umbrella. It’s by my door.', '네 우산 찾았어. 우리 집 문 앞에 있어.'],
        noteMarried: [
          'Found your umbrella. It’s back in the closet.',
          '네 우산 찾았어. 다시 신발장에 넣어 놨어.',
        ],
      },
      {
        line: ['Check the tires before the trip.', '떠나기 전에 타이어부터 봐 놨을 때.'],
        note: ['Checked the tires. We’re good to go.', '타이어 봤어. 이제 가도 돼.'],
      },
    ],
  },
  편관: {
    says: ['somebody who pushes back', '할 말은 하는 사람'],
    scenes: [
      {
        line: [
          'Say, “You’re wrong,” and have dinner together anyway.',
          '아니라고 말하고도 저녁은 같이 먹을 때.',
        ],
        note: ['I still think you’re wrong. Dinner?', '난 아직 네가 틀린 것 같아. 저녁 먹을래?'],
      },
      {
        line: ['Say, “Bad idea,” and come along anyway.', '별로라고 하면서도 같이 가 줄 때.'],
        note: ['Bad idea. I’m coming with you.', '별로인 생각이야. 그래도 같이 갈게.'],
      },
      {
        line: ['Tell {N} to put the phone away and eat.', '휴대폰 내려놓고 밥 먹으라고 할 때.'],
        note: ['Phone down. Eat first.', '휴대폰 내려놔. 밥부터 먹어.'],
      },
      {
        line: [
          'Say, “You can do better,” when it’s true.',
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
        line: ['Make a promise in March, and keep it in May.', '삼월에 한 약속을 오월에 지킬 때.'],
        note: ['Still on for Friday. I wrote it down.', '금요일 그대로야. 적어 놨어.'],
      },
      {
        line: ['Text when you’re five minutes late.', '오 분 늦는 것도 미리 말해 줄 때.'],
        note: ['Five minutes late. I said I’d tell you.', '나 오 분 늦어. 늦으면 말한다고 했잖아.'],
      },
      {
        line: [
          'Bring back the borrowed book with a note in it.',
          '빌려 간 책이 쪽지까지 들어서 돌아올 때.',
        ],
        note: ['Your book’s back. Page forty was the best.', '책 돌려놨어. 사십 쪽이 제일 좋았어.'],
      },
      {
        line: [
          'Fix the faucet on Saturday, as promised.',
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
    says: ['somebody who reads people well', '알아주는 사람'],
    scenes: [
      {
        line: [
          'Say, “Show me,” about the odd thing {N} is working on.',
          '{N}이 만드는 엉뚱한 걸 보여 달라고 할 때.',
        ],
        note: ['Show me the thing you were working on.', '만들던 거 나도 보여 줘.'],
      },
      {
        line: [
          'Give {N} an evening alone before {N} has to ask.',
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
          'Watch a movie with no ending, and talk about it for an hour.',
          '결말이 없는 영화를 보고 한참 얘기할 때.',
        ],
        note: [
          'So the lighthouse wasn’t real? Call me.',
          '그럼 그 등대는 진짜가 아니었던 거야? 전화해.',
        ],
      },
      {
        line: ['Ask about the book, not about the job.', '일 얘기 말고 책 얘기를 물을 때.'],
        note: ['Never mind work. What are you reading?', '일 얘기는 됐고. 요즘 뭐 읽어?'],
      },
    ],
  },
  정인: {
    says: ['somebody who looks after people', '챙겨 주는 사람'],
    scenes: [
      {
        line: ['Make soup before {N} asks for it.', '말하기 전에 국이 끓고 있을 때.'],
        note: ['I made too much soup. Open the door.', '국을 너무 많이 끓였어. 문 열어.'],
        noteMarried: ['Soup’s ready. Yours is on the stove.', '국 끓여 놨어. 네 건 냄비에 있어.'],
      },
      {
        line: ['Bring the charger {N} forgot.', '{N}이 깜빡한 충전기를 챙겨 왔을 때.'],
        note: ['I have your charger. You’re welcome.', '네 충전기 내가 챙겼어. 고맙지?'],
      },
      {
        line: ['Pause the show where {N} fell asleep.', '보다가 잠든 데서 멈춰 놨을 때.'],
        note: [
          'You fell asleep at the good part. I stopped it.',
          '제일 재밌는 데서 잠들었더라. 멈춰 놨어.',
        ],
      },
      {
        line: [
          'Ask, “Did you eat?” before anything else.',
          '다른 말보다 “밥은 먹었어?”가 먼저일 때.',
        ],
        note: ['There’s a sandwich with your name on it.', '네 이름 적힌 샌드위치 있어.'],
      },
    ],
  },
}

/** One reason for each of the two lines: Venus for the first, the partner's half of the birth day for the second. */
export const WHY_PULL = {
  sign: [
    'Why: {N}’s Venus, the planet of affection, is in {S}, which {g}. And in saju {s} suits {N}.',
    '근거: 애정의 별 금성이 {N}은 {g} {S}에 있어요. 사주로는 {s|이} {N}에게 잘 맞아요.',
  ],
  /** The page has said before where Venus is. */
  again: [
    'Why: {S} {g}. And in saju {s} suits {N}.',
    '근거: {S|은} {g} 별자리예요. 사주로는 {s|이} {N}에게 잘 맞아요.',
  ],
  /** The second one of two people with the same sign. The page may show this card first. */
  same: [
    'Why: {N} has the same Venus sign as {O}, {S}. And in saju {s} suits {N}.',
    '근거: {N}도 금성이 {O}과 같은 {S}에 있어요. 사주로는 {s|이} {N}에게 잘 맞아요.',
  ],
  /** Venus changed signs that day, and the time is missing. */
  seat: ['Why: in saju {s} suits {N}.', '근거: 사주로는 {s|이} {N}에게 잘 맞아요.'],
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
