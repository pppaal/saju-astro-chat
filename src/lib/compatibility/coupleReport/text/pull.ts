/**
 * What wins somebody over, what keeps that person, and the one text that works on them. Only for
 * dating and married: friends, family and everybody under 18 never get to see a line from here.
 *
 * A line says what the person likes. Never what the other one does, feels or looks like, never
 * "meant for", never a promise. The line on the card and the text to send are always one scene.
 */
import type { Sign } from '../facts/sky'
import type { Row } from './fill'

/** {N} is the person. The Korean ends in 사람, because it stands under "마야 님이 끌리는 사람". */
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
        'Somebody who’s already on the way, not “maybe next week.”',
        '“다음 주쯤?” 말고, 벌써 오고 있는 사람.',
      ],
    },
    {
      line: [
        'Somebody who has an idea and is out the door ten minutes later.',
        '생각이 나면 십 분 뒤에 벌써 나가 있는 사람.',
      ],
    },
    {
      line: [
        'Somebody who jumps in the lake first and tells everybody it’s warm.',
        '호수에 먼저 뛰어들고는 안 차갑다고 우기는 사람.',
      ],
    },
    {
      line: [
        'Somebody who says what bothers them and is done in a minute.',
        '서운한 걸 바로 말하고, 일 분이면 끝내는 사람.',
      ],
    },
  ],
  Taurus: [
    {
      line: [
        'Somebody who knows which bread {N} likes and brings it.',
        '{N}이 좋아하는 빵이 뭔지 알고 사 오는 사람.',
      ],
    },
    {
      line: [
        'Somebody who cooks and won’t let {N} help.',
        '요리는 자기가 하고 {N}은 앉아 있게 하는 사람.',
      ],
    },
    {
      line: [
        'Somebody who saves {N} the comfortable chair.',
        '제일 편한 의자를 {N} 몫으로 비워 두는 사람.',
      ],
    },
    {
      line: [
        'Somebody who’s in no hurry to get up from the table.',
        '밥을 다 먹고도 천천히 일어나는 사람.',
      ],
    },
  ],
  Gemini: [
    {
      line: [
        'Somebody who saves the best story of the day for {N}.',
        '그날 제일 재밌는 얘기를 {N} 몫으로 아껴 두는 사람.',
      ],
    },
    {
      line: [
        'Somebody who calls about the small stuff, too.',
        '별일 아닌 것도 바로 얘기해 주는 사람.',
      ],
    },
    {
      line: [
        'Somebody who answers a question with a better one.',
        '질문을 하면 더 재밌는 질문으로 돌려주는 사람.',
      ],
    },
    {
      line: [
        'Somebody who texts {N} from the other side of the party.',
        '모임 저쪽 끝에 앉아서 {N}에게 문자를 보내는 사람.',
      ],
    },
  ],
  Cancer: [
    {
      line: [
        'Somebody who saves {N} the last dumpling without being asked.',
        '말 안 해도 마지막 만두를 남겨 두는 사람.',
      ],
    },
    {
      line: [
        'Somebody who sits down next to {N} and asks nothing.',
        '아무것도 안 묻고 {N} 옆에 와서 앉는 사람.',
      ],
      quiet: true,
    },
    {
      line: [
        'Somebody who remembers what {N}’s grandmother used to cook.',
        '{N}이 할머니 댁에서 뭘 먹었는지 기억하는 사람.',
      ],
    },
    {
      line: [
        'Somebody who still has the ticket from years ago.',
        '몇 년 전 영화표를 아직도 갖고 있는 사람.',
      ],
    },
  ],
  Leo: [
    {
      line: [
        'Somebody who brags about {N} when {N} isn’t even there.',
        '{N}이 없는 자리에서도 {N} 자랑을 하는 사람.',
      ],
    },
    {
      line: ['Somebody who says the nice thing out loud.', '좋은 말은 꼭 소리 내서 해 주는 사람.'],
    },
    {
      line: [
        'Somebody who has {N}’s photo on the phone where everybody sees it.',
        '휴대폰 배경 화면이 {N} 사진인 사람.',
      ],
    },
    {
      line: [
        'Somebody who claps before {N} is even done.',
        '{N}이 끝내기도 전에 박수부터 치는 사람.',
      ],
    },
  ],
  Virgo: [
    {
      line: [
        'Somebody who takes the most annoying thing off {N}’s list.',
        '{N}의 할 일 중에 제일 귀찮은 걸 해 놓는 사람.',
      ],
    },
    {
      line: [
        'Somebody who reads the instructions so {N} doesn’t have to.',
        '{N} 대신 설명서를 다 읽어 놓는 사람.',
      ],
    },
    {
      line: [
        'Somebody who sees what {N} fixed before {N} says a word.',
        '{N}이 뭘 고쳐 놨는지 말 안 해도 알아보는 사람.',
      ],
    },
    {
      line: [
        'Somebody who knows exactly how {N} likes the sandwich.',
        '{N}이 샌드위치에서 뭘 빼는지 정확히 아는 사람.',
      ],
    },
  ],
  Libra: [
    {
      line: [
        'Somebody who books the good table and tells {N} what to wear.',
        '좋은 자리를 잡아 두고, 뭘 입으면 될지까지 알려 주는 사람.',
      ],
    },
    {
      line: [
        'Somebody who narrows it down to two and lets {N} pick.',
        '두 개까지 추려 놓고 {N}에게 고르게 하는 사람.',
      ],
    },
    {
      line: [
        'Somebody who asks about {N}’s day before telling their own.',
        '자기 얘기보다 {N}의 하루를 먼저 묻는 사람.',
      ],
    },
    {
      line: [
        'Somebody who gets out the good plates on a Tuesday.',
        '그냥 화요일인데 좋은 접시를 꺼내는 사람.',
      ],
    },
  ],
  Scorpio: [
    {
      line: [
        'Somebody who tells {N} first, and only {N}.',
        '제일 먼저, 그것도 {N}에게만 말하는 사람.',
      ],
    },
    {
      line: [
        'Somebody who gives a straight answer to the hard question.',
        '묻기 어려운 질문에도 솔직하게 대답하는 사람.',
      ],
    },
    {
      line: [
        'Somebody who has kept the same secret for ten years.',
        '같은 비밀을 십 년째 지키고 있는 사람.',
      ],
    },
    { line: ['Somebody who looks at {N} and not at the phone.', '휴대폰 말고 {N}을 보는 사람.'] },
  ],
  Sagittarius: [
    {
      line: [
        'Somebody who says, “Get in, I’ll tell you on the way.”',
        '“일단 타, 가면서 말해 줄게” 하는 사람.',
      ],
    },
    {
      line: [
        'Somebody who has never been there either and wants to go.',
        '자기도 안 가 본 데를 같이 가자고 하는 사람.',
      ],
    },
    { line: ['Somebody who keeps a packed bag by the door.', '현관에 늘 가방을 싸 두는 사람.'] },
    {
      line: [
        'Somebody who thinks getting lost is the good part.',
        '길을 잃으면 그때부터 재밌다는 사람.',
      ],
    },
  ],
  Capricorn: [
    {
      line: [
        'Somebody who does on Tuesday what they said on Monday.',
        '월요일에 한 말을 화요일에 해 놓는 사람.',
      ],
    },
    {
      line: [
        'Somebody who comes with a plan and a reservation.',
        '계획도 세우고 예약까지 해 놓는 사람.',
      ],
    },
    {
      line: [
        'Somebody who’s early and already has a table.',
        '먼저 와서 벌써 자리를 잡아 둔 사람.',
      ],
    },
    {
      line: [
        'Somebody who finishes the puzzle, all thousand pieces.',
        '천 조각 퍼즐도 끝까지 맞추는 사람.',
      ],
    },
  ],
  Aquarius: [
    {
      line: [
        'Somebody who sees something weird and sends it to {N} first.',
        '이상한 걸 보면 {N}에게 제일 먼저 보내는 사람.',
      ],
    },
    {
      line: [
        'Somebody who tries the crazy idea out on {N} first.',
        '엉뚱한 생각이 나면 {N}에게 제일 먼저 물어보는 사람.',
      ],
    },
    {
      line: [
        'Somebody who never says, “Nobody does it that way.”',
        '“남들은 그렇게 안 해”라는 말을 안 하는 사람.',
      ],
    },
    {
      line: [
        'Somebody who calls out of nowhere with a question about penguins.',
        '느닷없이 전화해서 펭귄에 대해 묻는 사람.',
      ],
    },
  ],
  Pisces: [
    {
      line: ['Somebody who hears a song and thinks of {N}.', '노래를 듣다가 {N}을 떠올리는 사람.'],
    },
    {
      line: [
        'Somebody who tells {N} last night’s dream, boat and all.',
        '간밤에 꾼 꿈을 배까지 빠짐없이 얘기해 주는 사람.',
      ],
    },
    {
      line: [
        'Somebody who stops on the way home and makes {N} look at the moon.',
        '집에 가다 멈춰 서서 {N}에게 달 좀 보라고 하는 사람.',
      ],
    },
    {
      line: [
        'Somebody who cries at a dog food commercial, too.',
        '개 사료 광고를 보고 같이 우는 사람.',
      ],
    },
  ],
}

/** The end of "the planet of affection was in Aries, the sign that ...". Fits both rows above. */
export const LIKING_GLOSS: Readonly<Record<Sign, Row>> = {
  Aries: ['can’t wait', '기다리지 못하는'],
  Taurus: ['likes to be comfortable', '편한 걸 좋아하는'],
  Gemini: ['falls for a good story', '재밌는 얘기에 약한'],
  Cancer: ['wants to feel at home', '내 집 같은 걸 좋아하는'],
  Leo: ['likes to be praised', '칭찬에 약한'],
  Virgo: ['sees the small things', '작은 것까지 보는'],
  Libra: ['likes things done nicely', '제대로 차린 걸 좋아하는'],
  Scorpio: ['trusts only a few', '아무나 안 믿는'],
  Sagittarius: ['likes a surprise', '뜻밖의 일을 좋아하는'],
  Capricorn: ['goes by what people do', '말보다 행동을 보는'],
  Aquarius: ['likes what’s unusual', '남다른 걸 좋아하는'],
  Pisces: ['goes by mood', '기분을 따라가는'],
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
  /** The end of "that half says: ...", one for each scene. */
  says: readonly Row[]
  /** The old name, one tap away. */
  oldName: Row
  scenes: readonly Keep[]
}

export const KEEPS: Readonly<Record<Seat, SeatRow>> = {
  비견: {
    says: [
      ['somebody with a life of their own', '자기 생활이 있는 사람'],
      ['an equal', '대등한 사람'],
      ['somebody on the same level', '눈높이가 같은 사람'],
      ['somebody with friends of their own', '자기 친구들이 따로 있는 사람'],
    ],
    oldName: ['bigyeon', '비견'],
    scenes: [
      {
        line: [
          'Somebody who has plans of their own on Saturday, too.',
          '토요일에 자기 약속도 따로 있는 사람.',
        ],
        note: [
          'You do your thing today. Dinner at seven?',
          '오늘은 너 할 거 해. 일곱 시에 저녁 먹을래?',
        ],
      },
      {
        line: [
          'Somebody who does half the dishes and half the driving.',
          '설거지도 운전도 반반 하는 사람.',
        ],
        note: [
          'I’ll drive there, you drive back. Deal?',
          '갈 땐 내가 운전할게, 올 땐 네가 해. 어때?',
        ],
      },
      {
        line: [
          'Somebody who splits the bill without doing the math.',
          '얼마인지 안 따지고 반씩 내는 사람.',
        ],
        note: [
          'You got the last one, so this one’s mine.',
          '지난번엔 네가 냈으니까 이번엔 내가 낼게.',
        ],
      },
      {
        line: [
          'Somebody who has friends {N} hasn’t even met yet.',
          '{N}이 아직 못 만나 본 친구들이 있는 사람.',
        ],
        note: [
          'Out with my friends tonight. You see yours. Compare later?',
          '오늘은 나는 내 친구들, 너는 네 친구들. 이따 얘기해 줘.',
        ],
      },
    ],
  },
  겁재: {
    says: [
      ['somebody just as strong', '똑같이 센 사람'],
      ['a real opponent', '진짜 맞수'],
      ['somebody who keeps up', '뒤처지지 않는 사람'],
      ['somebody to play against', '한판 붙어 볼 만한 사람'],
    ],
    oldName: ['geopjae', '겁재'],
    scenes: [
      {
        line: [
          'Somebody who wants to win, too, and can laugh about losing.',
          '똑같이 이기고 싶어 하지만, 져도 웃는 사람.',
        ],
        note: [
          'Race you there. Loser buys lunch.',
          '누가 먼저 도착하나 보자. 진 사람이 점심 사기.',
        ],
      },
      {
        line: ['Somebody who never lets {N} win.', '{N}에게 일부러 져 주지 않는 사람.'],
        note: ['Rematch tonight. I’ve been practicing.', '오늘 밤 다시 붙자. 나 연습했어.'],
      },
      {
        line: [
          'Somebody who says, “Bet you can’t,” and then helps.',
          '“못 할걸?” 해 놓고 도와주는 사람.',
        ],
        note: ['Bet you can’t finish it this week.', '이번 주 안에는 못 끝낼걸?'],
      },
      {
        line: ['Somebody who counts the points out loud.', '점수를 소리 내서 세는 사람.'],
        note: [
          'That’s four to three for me. Just saying.',
          '지금 사 대 삼으로 내가 이기고 있어. 그냥 그렇다고.',
        ],
      },
    ],
  },
  식신: {
    says: [
      ['somebody with a good appetite', '뭐든 맛있게 먹는 사람'],
      ['somebody to cook for', '밥을 해 먹이고 싶은 사람'],
      ['somebody who loves to eat', '먹는 걸 좋아하는 사람'],
      ['somebody who never skips dinner', '저녁을 거르지 않는 사람'],
    ],
    oldName: ['siksin', '식신'],
    scenes: [
      {
        line: [
          'Somebody who takes seconds and asks for the recipe.',
          '한 그릇 더 달라고 하고 레시피까지 묻는 사람.',
        ],
        note: ['Save me a plate. I’m starving.', '내 것도 남겨 둬. 나 배고파.'],
      },
      {
        line: [
          'Somebody who’s hungry whenever {N} feels like cooking.',
          '{N}이 요리하고 싶을 때마다 배가 고픈 사람.',
        ],
        note: ['What are you making? I’ll bring dessert.', '뭐 만들어? 디저트는 내가 사 갈게.'],
      },
      {
        line: [
          'Somebody who reads the menu out loud on the way there.',
          '가는 길에 메뉴를 소리 내서 읽는 사람.',
        ],
        note: ['They have dumplings. They have pie. Hurry.', '만두도 있대. 파이도 있대. 빨리 와.'],
      },
      {
        line: [
          'Somebody who drives an hour for a good sandwich.',
          '맛있는 샌드위치 하나 먹으러 한 시간을 가는 사람.',
        ],
        note: ['It’s an hour away and worth it. Get in.', '한 시간 거리인데 갈 만해. 타.'],
      },
    ],
  },
  상관: {
    says: [
      ['somebody {N} can say anything to', '무슨 말이든 할 수 있는 사람'],
      ['somebody {N} can be honest with', '솔직해질 수 있는 사람'],
      ['somebody who doesn’t scare easily', '웬만한 말에는 안 놀라는 사람'],
      ['somebody who wants the honest version', '솔직한 쪽을 좋아하는 사람'],
    ],
    oldName: ['sanggwan', '상관'],
    scenes: [
      {
        line: [
          'Somebody who laughs at the joke {N} tells nobody else.',
          '{N}이 남들에겐 안 하는 농담에 웃는 사람.',
        ],
        note: ['Tell me the joke again. The bad one.', '그 농담 또 해 줘. 남들한텐 안 하는 거.'],
      },
      {
        line: [
          'Somebody who asks what {N} really thinks and can take the answer.',
          '{N}의 진짜 생각을 묻고, 답을 들어도 괜찮은 사람.',
        ],
        note: [
          'What did you really think of it? I can take it.',
          '솔직히 어땠어? 나 들을 준비 됐어.',
        ],
      },
      {
        line: [
          'Somebody who says, “Go on,” when {N} stops halfway.',
          '{N}이 말하다 멈추면 “계속해 봐” 하는 사람.',
        ],
        note: [
          'You stopped halfway. I want the rest.',
          '너 아까 말하다 말았잖아. 나머지도 듣고 싶어.',
        ],
      },
      {
        line: [
          'Somebody who laughs when {N} says what everybody’s thinking.',
          '다들 속으로만 하는 말을 {N}이 하면 웃는 사람.',
        ],
        note: ['You said it. I was only thinking it.', '네가 말했네. 난 속으로만 했는데.'],
      },
    ],
  },
  편재: {
    says: [
      ['somebody who likes to move', '움직이는 걸 좋아하는 사람'],
      ['somebody who’s up for anything', '뭐든 해 보는 사람'],
      ['somebody who’s always out somewhere', '집에만 있지 않는 사람'],
      ['somebody who makes friends in a line', '줄 서다가도 친구가 생기는 사람'],
    ],
    oldName: ['pyeonjae', '편재'],
    scenes: [
      {
        line: [
          'Somebody who’s fine when the plan changes halfway there.',
          '가다가 계획이 바뀌어도 괜찮은 사람.',
        ],
        note: ['Change of plans. Get your coat.', '계획 바뀌었어. 외투 챙겨.'],
      },
      {
        line: [
          'Somebody who comes along and doesn’t ask when it’s over.',
          '언제 끝나냐고 안 묻고 따라나서는 사람.',
        ],
        note: [
          'I’m coming along. I don’t need to know where.',
          '나도 같이 갈래. 어딘지는 몰라도 돼.',
        ],
      },
      {
        line: [
          'Somebody who goes out for milk and finds a flea market.',
          '우유 사러 나갔다가 벼룩시장까지 보고 오는 사람.',
        ],
        note: [
          'Went for milk. Found a flea market. Come.',
          '우유 사러 나왔다가 벼룩시장 찾았어. 와.',
        ],
      },
      {
        line: [
          'Somebody who talks to the people at the next table.',
          '옆자리 사람들과도 금방 얘기하는 사람.',
        ],
        note: [
          'We’re at the big table now. I know everybody.',
          '우리 큰 자리로 옮겼어. 나 벌써 다 친해졌어.',
        ],
      },
    ],
  },
  정재: {
    says: [
      ['somebody to count on', '믿을 수 있는 사람'],
      ['somebody steady', '한결같은 사람'],
      ['somebody who takes care of things', '물건 하나도 아끼는 사람'],
      ['somebody who checks twice', '두 번 확인하는 사람'],
    ],
    oldName: ['jeongjae', '정재'],
    scenes: [
      {
        line: [
          'Somebody who says Friday and means Friday.',
          '금요일이라고 하면 정말 금요일인 사람.',
        ],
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
          'Somebody who still orders what they had on the first date.',
          '첫 데이트 때 먹은 걸 아직도 시키는 사람.',
        ],
        note: ['Same place, same table, same order?', '거기, 그 자리, 그 메뉴로 갈까?'],
      },
      {
        line: [
          'Somebody who has had the same umbrella for ten years.',
          '우산 하나를 십 년째 쓰는 사람.',
        ],
        note: ['Found your umbrella. It’s by my door.', '네 우산 찾았어. 우리 집 문 앞에 있어.'],
        noteMarried: [
          'Found your umbrella. It’s back in the closet.',
          '네 우산 찾았어. 다시 신발장에 넣어 놨어.',
        ],
      },
      {
        line: [
          'Somebody who checks the tires before the trip.',
          '떠나기 전에 타이어부터 보는 사람.',
        ],
        note: ['Checked the tires. We’re good to go.', '타이어 봤어. 이제 가도 돼.'],
      },
    ],
  },
  편관: {
    says: [
      ['somebody who pushes back', '할 말은 하는 사람'],
      ['somebody who won’t just nod', '고개만 끄덕이지는 않는 사람'],
      ['somebody who holds their own', '밀리지 않는 사람'],
      ['somebody who asks for more', '더 해 보라고 하는 사람'],
    ],
    oldName: ['pyeongwan', '편관'],
    scenes: [
      {
        line: [
          'Somebody who says no and still sits down to dinner.',
          '아니라고 말하고도 저녁은 같이 먹는 사람.',
        ],
        note: ['I still think you’re wrong. Dinner?', '난 아직 네가 틀린 것 같아. 저녁 먹을래?'],
      },
      {
        line: [
          'Somebody who calls it a bad idea and comes along anyway.',
          '별로라고 말하면서도 같이 가 주는 사람.',
        ],
        note: ['Bad idea. I’m coming with you.', '별로인 생각이야. 그래도 같이 갈게.'],
      },
      {
        line: [
          'Somebody who tells {N} to put the phone away and eat.',
          '{N}에게 휴대폰 내려놓고 밥 먹으라고 하는 사람.',
        ],
        note: ['Phone down. Eat first.', '휴대폰 내려놔. 밥부터 먹어.'],
      },
      {
        line: [
          'Somebody who says, “You can do better,” and is right.',
          '“더 잘할 수 있잖아” 하는데, 그 말이 맞는 사람.',
        ],
        note: ['That’s good. Now show me the other one.', '그것도 좋은데, 다른 것도 보여 줘.'],
      },
    ],
  },
  정관: {
    says: [
      ['somebody who keeps a promise', '약속을 지키는 사람'],
      ['somebody who does things right', '할 일을 제대로 하는 사람'],
      ['somebody who gives things back', '빌린 건 꼭 돌려주는 사람'],
      ['somebody who calls back', '꼭 다시 전화하는 사람'],
    ],
    oldName: ['jeonggwan', '정관'],
    scenes: [
      {
        line: [
          'Somebody who does in May what they promised in March.',
          '삼월에 한 약속을 오월에도 지키는 사람.',
        ],
        note: ['Still on for Friday. I wrote it down.', '금요일 그대로야. 적어 놨어.'],
      },
      {
        line: [
          'Somebody who texts about being five minutes late.',
          '오 분만 늦어도 늦는다고 말해 주는 사람.',
        ],
        note: ['Five minutes late. I said I’d tell you.', '나 오 분 늦어. 늦으면 말한다고 했잖아.'],
      },
      {
        line: [
          'Somebody who returns a borrowed book with a note in it.',
          '빌린 책을 쪽지까지 넣어서 돌려주는 사람.',
        ],
        note: ['Your book’s back. Page forty was the best.', '책 돌려놨어. 사십 쪽이 제일 좋았어.'],
      },
      {
        line: [
          'Somebody who calls {N}’s mother back the same day.',
          '{N}의 어머니 전화에 그날 바로 다시 거는 사람.',
        ],
        note: ['Called your mom back. She says hi.', '어머님께 다시 전화드렸어. 안부 전하래.'],
      },
    ],
  },
  편인: {
    says: [
      ['somebody who gets it', '알아주는 사람'],
      ['somebody who gives {N} room', '혼자 있을 틈을 주는 사람'],
      ['somebody with odd interests, too', '똑같이 취향이 독특한 사람'],
      ['somebody who asks the other question', '남들이 안 묻는 걸 묻는 사람'],
    ],
    oldName: ['pyeonin', '편인'],
    scenes: [
      {
        line: [
          'Somebody who hears the odd idea and wants to see it.',
          '엉뚱한 생각을 듣고 보여 달라고 하는 사람.',
        ],
        note: ['Show me the thing you were working on.', '만들던 거 나도 보여 줘.'],
      },
      {
        line: [
          'Somebody who knows when {N} needs an evening off from everybody.',
          '{N}에게 혼자 있는 저녁이 필요한 때를 아는 사람.',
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
          'Somebody who likes the movie that has no ending.',
          '결말이 없는 영화를 좋아하는 사람.',
        ],
        note: [
          'So the lighthouse wasn’t real? Call me.',
          '그럼 그 등대는 진짜가 아니었던 거야? 전화해.',
        ],
      },
      {
        line: [
          'Somebody who asks about the book, not about the job.',
          '일 얘기 말고 책 얘기를 묻는 사람.',
        ],
        note: ['Never mind work. What are you reading?', '일 얘기는 됐고. 요즘 뭐 읽어?'],
      },
    ],
  },
  정인: {
    says: [
      ['somebody who looks after {N}', '챙겨 주는 사람'],
      ['somebody who thinks ahead for {N}', '미리 생각해 주는 사람'],
      ['somebody who sees that {N} is tired', '{N}이 지친 걸 알아보는 사람'],
      ['somebody who makes sure {N} eats', '{N}의 끼니를 챙기는 사람'],
    ],
    oldName: ['jeongin', '정인'],
    scenes: [
      {
        line: ['Somebody who makes the soup before {N} asks.', '말하기 전에 국을 끓여 놓는 사람.'],
        note: ['I made too much soup. Open the door.', '국을 너무 많이 끓였어. 문 열어.'],
        noteMarried: ['Soup’s ready. Yours is on the stove.', '국 끓여 놨어. 네 건 냄비에 있어.'],
      },
      {
        line: [
          'Somebody who packs the charger {N} forgot.',
          '{N}이 깜빡한 충전기를 챙겨 오는 사람.',
        ],
        note: ['I have your charger. You’re welcome.', '네 충전기 내가 챙겼어. 고맙지?'],
      },
      {
        line: [
          'Somebody who stops the show when {N} falls asleep.',
          '{N}이 잠들면 보던 걸 멈춰 놓는 사람.',
        ],
        note: [
          'You fell asleep at the good part. I stopped it.',
          '제일 재밌는 데서 잠들었더라. 멈춰 놨어.',
        ],
      },
      {
        line: [
          'Somebody who asks, “Did you eat?” and means it.',
          '“밥은 먹었어?” 하고 진심으로 묻는 사람.',
        ],
        note: ['There’s a sandwich with your name on it.', '네 이름 적힌 샌드위치 있어.'],
      },
    ],
  },
}

/** The old rule behind "keeps": half of a birth day stands for the partner. */
export const WHY_PULL = {
  both: [
    'Why: the planet of affection was in {S}, the sign that {g}. The partner’s half of {N}’s birth day says: {s}.',
    '근거: 애정의 별이 {g} {S}에 있었어요. 태어난 날의 배우자 자리는 {s}이에요.',
  ],
  /** The second one of two people with the same sign. The page may show this card first. */
  bothAgain: [
    'Why: {N}’s planet of affection was in {S}. The partner’s half of the birth day says: {s}.',
    '근거: {N}의 애정의 별은 {S}에 있었어요. 태어난 날의 배우자 자리는 {s}이에요.',
  ],
  /** Venus changed signs that day, and the time is missing. */
  seat: [
    'Why: in saju one half of a birth day stands for the partner. {N}’s half says: {s}.',
    '근거: 사주에서 태어난 날의 반쪽은 배우자 자리예요. {N}의 그 자리는 {s}이에요.',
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

export const HOW_PULL = {
  venus: ['Affection (Venus): {S} for {N}.', '애정(금성): {N}은 {S}.'],
  seat: [
    'In saju the lower letter of the birth day is the partner’s place. {N}’s is {x}, and its old name there is {t}. Both rules are old, the scenes are ours.',
    '사주에서 태어난 날의 아랫글자는 배우자 자리예요. {N}은 그 자리가 {X|이고}, 옛 이름으로 {t|이에요}. 규칙은 오래된 것이고, 장면은 저희가 썼어요.',
  ],
  seatOnly: [
    'It’s the lower letter of the birth day. {N}’s is {x}, and its old name there is {t}. The rule is old, the scenes are ours.',
    '태어난 날의 아랫글자예요. {N}은 그 자리가 {X|이고}, 옛 이름으로 {t|이에요}. 규칙은 오래된 것이고, 장면은 저희가 썼어요.',
  ],
} as const satisfies Record<string, Row>
