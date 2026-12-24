/**
 * Finished reports in the shape of the contract, all people made up. The sentences are examples: what
 * the machine really writes is tested with the machine, here the page is.
 */
import type {
  Bi,
  CoupleReport,
  CoupleSharePayload,
  Line,
  SharedDates,
  StoredCoupleReport,
  WeekRow,
  WeekTopic,
  Why,
} from '@/lib/compatibility/coupleReport/types'
import { COUPLE_NOTICES } from '@/lib/compatibility/coupleReport/notices'

const bi = (en: string, ko: string): Bi => ({ en, ko })

function why(en: string, ko: string, oneIn?: number): Why {
  return {
    text: bi(en, ko),
    from: 'saju',
    ours: false,
    ...(oneIn && {
      odds: {
        oneIn,
        how: 'counted' as const,
        text: bi(`About 1 in ${oneIn} pairs of birthdays.`, `생일 약 ${oneIn}쌍에 1쌍이에요.`),
      },
    }),
  }
}

/** A reason that rests on a rule of our own: only the tap says so. */
const ownRule = (en: string, ko: string): Why => ({
  ...why(en, ko),
  ours: true,
  how: bi(
    'This part is our own rule, not an old one.',
    '이 부분은 옛 책이 아니라 저희가 만든 규칙이에요.'
  ),
})

const line = (id: string, en: string, ko: string, reason: Why): Line => ({
  id,
  text: bi(en, ko),
  why: reason,
})

const row = (topic: WeekTopic, title: Bi, said: Line): WeekRow => ({ ...said, topic, title })

const TWO_PICTURES = {
  oneIn: 50,
  how: 'exact' as const,
  text: bi(
    'There are ten, so 1 in 50 pairs of birthdays gets these two.',
    '그림은 열 가지라서, 생일 50쌍 가운데 1쌍이 이 두 그림이에요.'
  ),
}

const METHOD = bi(
  'Two old ways of reading a birthday. Korean saju turns the birth date and hour into eight letters. Western astrology looks at where the planets stood. We compare yours letter by letter and planet by planet.',
  '생일을 읽는 오래된 방법 두 가지를 썼어요. 사주는 태어난 날짜와 시간을 여덟 글자로 바꾸고, 서양 점성술은 그때 별이 어디 있었는지 봐요.'
)
const PICTURES = bi(
  'The name above the headline comes from saju, too: every birth day has a picture.',
  '제목 위의 이름도 사주에서 왔어요. 태어난 날마다 그림이 하나씩 있어요.'
)
const PROMISE = bi(
  'This report describes what two old traditions read in a chart. It doesn’t promise that anything will happen, and it is not medical, legal or financial advice.',
  '이 글은 오래된 두 전통이 차트에서 읽는 것을 풀어 쓴 거예요. 어떤 일이 일어난다고 약속하지 않고, 의료·법률·금융 조언도 아니에요.'
)
const HOURS_RULE = bi(
  'Best hours: the two hours that belong to the animal of your birth day.',
  '좋은 시간: 태어난 날의 동물에게 주어진 두 시간이에요.'
)

/** Dating, both birth times. Maya filled in the form. */
export const DATING: CoupleReport = {
  v: 2,
  kind: 'dating',
  form: 'couple',
  under18: false,
  people: [
    {
      name: 'Ethan',
      label: bi('Ethan', '이선 님'),
      picture: 'flower',
      pictureName: bi('The Flower', '꽃'),
    },
    {
      name: 'Maya',
      label: bi('Maya', '마야 님'),
      picture: 'mountain',
      pictureName: bi('The Mountain', '산'),
    },
  ],
  you: 1,
  lead: line(
    'lead.sun-venus.1',
    'Ethan has a type, and it’s Maya.',
    '이선 님에게는 취향이 있어요. 마야 님이에요.',
    why(
      'Why: Maya’s Sun lines up with Ethan’s Venus, the planet of attraction, almost to the exact degree.',
      '근거: 마야 님의 태양이 이선 님의 금성(끌리는 마음을 보는 별)과 거의 정확하게 좋은 각도로 이어져요.'
    )
  ),
  underLead: null,
  pairName: {
    text: bi('The Flower and the Mountain', '꽃과 산'),
    odds: TWO_PICTURES,
  },
  alsoRare: [],
  inShort: {
    pull: {
      id: 'short.pull.slow.0',
      title: bi('The pull: it grows on you', '끌림: 볼수록 좋아져요'),
      text: bi(
        'At first Maya only laughed. By June it was love.',
        '처음엔 웃기만 했는데, 유월엔 사랑이었어요.'
      ),
      why: why(
        'Why: what each of you likes (Venus) and how the other one flirts (Mars) don’t match right away.',
        '근거: 서로 좋아하는 것(금성)과 다가가는 방식(화성)이 처음부터 맞지는 않아요.'
      ),
    },
    easy: {
      id: 'short.easy.Venus.fire+fire.1',
      title: bi('Easy: showing you care', '쉬운 것: 마음 표현'),
      text: bi(
        'When one of you wins something, the other one claps the loudest.',
        '한 사람이 뭔가 해내면, 다른 사람이 제일 크게 박수를 쳐요.'
      ),
      why: why(
        'Why: Ethan’s Venus is in Leo, Maya’s in Aries. Fire signs say it out loud.',
        '근거: 금성이 이선 님은 사자자리, 마야 님은 양자리에 있어요. 불의 별자리는 소리 내서 말해요.'
      ),
    },
    work: {
      id: 'short.work.Mars.air+water.0',
      title: bi('Takes work: arguing', '노력이 필요한 것: 다툼'),
      text: bi(
        'Ethan wants to talk it out now. Maya goes quiet.',
        '이선 님은 지금 얘기하고 싶어 해요. 마야 님은 조용해져요.'
      ),
      why: why(
        'Why: Ethan’s Mars is in Libra, Maya’s in Cancer. Air signs talk, water signs go quiet.',
        '근거: 화성이 이선 님은 천칭자리, 마야 님은 게자리에 있어요. 공기의 별자리는 말하고, 물의 별자리는 조용해져요.'
      ),
    },
  },
  pulls: [
    {
      who: 0,
      gets: {
        id: 'pull.gets.Leo.0',
        text: bi(
          'Somebody who brags about Ethan when Ethan isn’t even there.',
          '이선 님이 없는 자리에서도 이선 님 자랑을 하는 사람.'
        ),
      },
      missing: null,
      keeps: {
        id: 'pull.keeps.상관.1',
        text: bi(
          'Somebody who asks what Ethan really thinks and can take the answer.',
          '이선 님의 진짜 생각을 묻고, 답을 들어도 괜찮은 사람.'
        ),
      },
      why: why(
        'Why: the planet of affection was in Leo, the sign that likes to be praised. The partner’s half of Ethan’s birth day says: somebody Ethan can be honest with.',
        '근거: 애정의 별이 칭찬에 약한 사자자리에 있었어요. 태어난 날의 배우자 자리는 솔직해질 수 있는 사람이에요.'
      ),
      note: bi('I bragged about you at lunch today.', '오늘 점심때 네 자랑했어.'),
    },
    {
      who: 1,
      gets: {
        id: 'pull.gets.Aries.0',
        text: bi(
          'Somebody who’s already on the way, not “maybe next week.”',
          '“다음 주쯤?” 말고, 벌써 오고 있는 사람.'
        ),
      },
      missing: null,
      keeps: {
        id: 'pull.keeps.비견.0',
        text: bi(
          'Somebody who has plans of their own on Saturday, too.',
          '토요일에 자기 약속도 따로 있는 사람.'
        ),
      },
      why: why(
        'Why: the planet of affection was in Aries, the sign that can’t wait. The partner’s half of Maya’s birth day says: somebody with a life of their own.',
        '근거: 애정의 별이 기다리지 못하는 양자리에 있었어요. 태어난 날의 배우자 자리는 자기 생활이 있는 사람이에요.'
      ),
      note: bi('Put your shoes on. I’m downstairs.', '신발 신어. 나 아래층이야.'),
    },
  ],
  week: [
    row(
      'decides',
      bi('Who decides', '누가 정하나'),
      line(
        'week.decides.1',
        'Maya looks like the one in charge. Then Friday comes and you’re at the restaurant Ethan mentioned on Monday.',
        '겉으로는 마야 님이 정하는 것 같아요. 그런데 금요일이 되면 이선 님이 월요일에 말한 그 식당에 가 있어요.',
        why(
          'Why: Ethan’s day letter is wood, Maya’s is earth. In saju wood holds earth.',
          '근거: 이선 님의 날 글자는 나무, 마야 님의 날 글자는 흙이에요. 사주에서는 나무가 흙을 붙잡아요.'
        )
      )
    ),
    row(
      'texting',
      bi('Your phones', '연락'),
      line(
        'week.texting.1',
        'Ethan writes, “Totally.” Two minutes later: “But I get their side, too.” Maya sends four words and means all four.',
        '이선 님은 “완전 그렇지”라고 써요. 이 분 뒤에 한 통 더 와요. “근데 그쪽 마음도 알겠어.” 마야 님은 네 마디를 보내고, 그 네 마디가 전부 진심이에요.',
        why(
          'Why: Mercury, the planet of messages. Ethan’s is in Libra, Maya’s in Aries.',
          '근거: 말과 문자를 보는 별 수성이 이선 님은 천칭자리, 마야 님은 양자리에 있어요.'
        )
      )
    ),
    row(
      'clocks',
      bi('Your mornings', '아침'),
      line(
        'week.clocks.1',
        'By eight on Saturday Maya is back from two errands. Ethan isn’t open for questions until nine.',
        '토요일 아침 여덟 시면 마야 님은 볼일 두 개를 끝내고 들어와요. 이선 님은 아홉 시 전에는 질문을 안 받아요.',
        ownRule(
          'Why: Ethan was born on a Snake day and Maya on a Dragon day. The Snake’s time is 9 to 11 am, the Dragon’s 7 to 9 am.',
          '근거: 이선 님은 뱀의 날, 마야 님은 용의 날에 태어났어요. 뱀의 시간은 아침 9~11시, 용의 시간은 아침 7~9시예요.'
        )
      )
    ),
    row(
      'money',
      bi('Your money', '돈'),
      line(
        'week.money.1',
        'Maya knows what the trip costs before it’s booked. Ethan is fine with the budget, except for that one dinner.',
        '마야 님은 예약도 하기 전에 여행 경비를 다 알아요. 이선 님도 그 예산에 찬성이에요. 그 저녁 한 끼만 빼고요.',
        ownRule(
          'Why: saju finds both steady and quick money in Ethan’s chart and only steady money in Maya’s.',
          '근거: 사주로 보면 이선 님에게는 꾸준한 돈과 빠른 돈의 글자가 다 있고, 마야 님에게는 꾸준한 돈의 글자만 있어요.'
        )
      )
    ),
  ],
  argument: {
    title: bi('Your first real argument', '두 분의 첫 말다툼'),
    starts: line(
      'argument.starts.1',
      'It starts when Sunday gets planned without Ethan, or Maya gets a flat “sure.”',
      '이선 님만 빼고 일요일 약속이 정해지거나, 마야 님에게 시큰둥한 “그래”가 돌아올 때 시작돼요.',
      ownRule(
        'Why: the planet of temper was in Libra for Ethan, the sign that wants it fair. For Maya it was in Cancer, the one that notices every slight.',
        '근거: 욱하는 마음의 별이 이선 님은 공평한 걸 좋아하는 천칭자리, 마야 님은 작은 일에도 서운해하는 게자리에 있었어요.'
      )
    ),
    turns: [
      {
        speaker: 0,
        says: bi('Let’s be fair about this.', '공평하게 얘기해 보자.'),
        hears: bi('You’re being dramatic.', '네가 유난이야.'),
      },
      {
        speaker: 1,
        says: bi('It’s fine.', '괜찮아.'),
        hears: bi('Guess what you did.', '뭘 잘못했는지 맞혀 봐.'),
      },
    ],
    ends: [
      {
        listener: 0,
        say: bi(
          'I should have asked you first. What do you want to do Sunday?',
          '너한테 먼저 물어볼걸 그랬어. 일요일에 뭐 하고 싶어?'
        ),
      },
      {
        listener: 1,
        say: bi(
          'That “sure” came out wrong. Tell me again.',
          '아까 그 “그래”, 말이 잘못 나갔어. 다시 얘기해 줘.'
        ),
      },
    ],
    tells: {
      title: bi('How you can tell', '이걸로 알 수 있어요'),
      lines: [
        bi(
          'Ethan always sends two answers. When only one comes, ask.',
          '이선 님은 늘 답장을 두 번 해요. 한 번만 오면 물어보세요.'
        ),
        bi(
          'Four words is Maya in a good mood. One word isn’t.',
          '네 마디면 마야 님 기분이 좋은 날이에요. 한 마디면 아니고요.'
        ),
      ],
      why: ownRule(
        'Why: it’s the planet of messages again, as with your phones.',
        '근거: 연락할 때처럼 이것도 연락의 별로 봤어요.'
      ),
    },
    bestTime: line(
      'argument.time.1',
      'Not at midnight. Saturday at nine, once the coffee is poured.',
      '밤 열두 시에는 하지 마세요. 토요일 아침 아홉 시, 커피부터 따라 놓고요.',
      ownRule(
        'Why: it’s halfway between Ethan’s best hours and Maya’s.',
        '근거: 이선 님의 좋은 시간과 마야 님의 좋은 시간 사이예요.'
      )
    ),
  },
  misread: null,
  gives: [
    line(
      'gives.air.1',
      'Maya already has the car in reverse. Ethan asks, “Did you bring the tickets?” They’re on the counter.',
      '마야 님은 벌써 차를 빼고 있어요. 이선 님이 “표 챙겼어?” 하고 물어요. 표는 식탁 위에 있어요.',
      why(
        'Why: Ethan has three planets in air signs, the signs that ask questions. Maya has none.',
        '근거: 이선 님은 질문을 좋아하는 공기 별자리에 별이 셋 있어요. 마야 님은 하나도 없고요.'
      )
    ),
    line(
      'gives.jupiter-moon.1',
      'Ethan calls on a rotten Tuesday and says, “It was okay.” Ten minutes later Maya has Ethan laughing about it.',
      '엉망인 화요일에 이선 님이 전화해서 “그냥 그랬어” 해요. 십 분 뒤 마야 님 덕분에 이선 님은 그 얘기를 하며 웃고 있어요.',
      why(
        'Why: Maya’s Jupiter, the planet that lifts things, lines up with Ethan’s Moon, which stands for mood.',
        '근거: 마야 님의 목성(북돋아 주는 별)이 기분을 보는 이선 님의 달과 좋은 각도로 이어져요.'
      )
    ),
  ],
  notes: null,
  closing: null,
  dates: null,
  picture: {
    names: bi('Ethan & Maya', '이선 & 마야'),
    pairName: bi('The Flower and the Mountain', '꽃과 산'),
    pictures: ['flower', 'mountain'],
    line: bi('Ethan has a type, and it’s Maya.', '이선 님에게는 취향이 있어요. 마야 님이에요.'),
    why: bi(
      'Maya’s Sun lines up with Ethan’s Venus, the planet of attraction.',
      '마야 님의 태양과 이선 님의 금성이 좋은 각도로 이어져요.'
    ),
    argument: {
      speaker: 1,
      says: bi('It’s fine.', '괜찮아.'),
      hears: bi('Guess what you did.', '뭘 잘못했는지 맞혀 봐.'),
    },
  },
  messages: {
    button: bi('Send this to Ethan', '이선 님에게 보내기'),
    message: bi(
      'This has never met us and says you text “totally” and then “but I get their side, too.” True?',
      '우리를 만난 적도 없는데, 네가 “완전 그렇지” 하고 나서 “근데 그쪽 마음도 알겠어”라고 보낸대. 맞아?'
    ),
    messageWithTicks: bi(
      'I ticked {n} of {m}. This has never met us and says you text “totally” and then “but I get their side, too.” True?',
      '{m}개 중에 {n}개가 맞더라. 우리를 만난 적도 없는데, 네가 “완전 그렇지” 하고 나서 “근데 그쪽 마음도 알겠어”라고 보낸대. 맞아?'
    ),
    reply: bi('I read ours. {n} of {m} are true.', '우리 거 읽었어. {m}개 중에 {n}개가 맞아.'),
    linkTop: bi('Maya made this from your two birthdays.', '마야 님이 두 분의 생일로 만들었어요.'),
    linkTitle: bi('The Flower and the Mountain', '꽃과 산'),
    linkText: bi('Ethan has a type, and it’s Maya.', '이선 님에게는 취향이 있어요. 마야 님이에요.'),
  },
  ask: bi(
    'We’re planning a trip together. How do we settle the budget without an argument?',
    '같이 여행을 준비하고 있어요. 다투지 않고 예산을 정하려면 어떻게 하면 좋을까요?'
  ),
  basis: {
    method: METHOD,
    pictures: PICTURES,
    leftOut: [],
    ourRules: [
      HOURS_RULE,
      bi(
        'Arguing: that Mars stands for temper is old. The scenes and sentences are ours.',
        '다툼: 화성이 성미를 뜻한다는 건 오래된 말이에요. 장면과 문장은 저희가 썼어요.'
      ),
    ],
    promise: PROMISE,
  },
}

export const DATING_DATES: SharedDates = {
  from: '2026-12-24',
  to: '2027-02-17',
  days: [
    {
      from: '2027-01-04',
      to: '2027-01-04',
      label: bi('Monday, January 4', '1월 4일 월요일'),
      mark: bi('Good for both', '둘 다 좋은 날'),
      text: bi(
        'Cook at home. Maya brings the numbers for the trip.',
        '집에서 요리하세요. 여행 경비는 마야 님이 뽑아 와요.'
      ),
      why: why(
        'Why: it’s a Water day. Water feeds wood, and Ethan was born on a wood day. Our calendar marks it good for Maya, too.',
        '근거: 물의 날이에요. 물은 나무를 키우고, 이선 님은 나무의 날에 태어났어요. 저희 달력에는 마야 님에게도 좋은 날이에요.'
      ),
    },
    {
      from: '2027-01-30',
      to: '2027-01-31',
      label: bi('January 30 and 31', '1월 30일과 31일'),
      mark: bi('Take it easy, both of you', '둘 다 쉬어 가는 날'),
      text: bi(
        'Takeout and a movie. The errands can wait.',
        '배달 음식에 영화 한 편. 볼일은 다음에 봐도 돼요.'
      ),
      why: why(
        'Why: Sunday is a Dog day, the opposite of the Dragon day Maya was born on.',
        '근거: 일요일은 개의 날이에요. 마야 님이 태어난 용의 날과 정반대예요.'
      ),
    },
    {
      from: '2027-02-12',
      to: '2027-02-12',
      label: bi('Friday, February 12', '2월 12일 금요일'),
      mark: bi('Fine for both', '둘 다 괜찮은 날'),
      text: bi(
        'That one dinner Ethan left out of the budget.',
        '이선 님이 예산에서 빼 둔 바로 그 저녁 한 끼예요.'
      ),
      why: why(
        'Why: For Ethan our calendar has nothing against it. It’s a fine day on Maya’s calendar.',
        '근거: 이선 님의 달력에는 걸리는 게 없어요. 마야 님의 달력으로는 괜찮은 날이에요.'
      ),
    },
  ],
  good: null,
  none: null,
  months: {
    title: bi('Your month', '두 분의 달'),
    items: [
      {
        from: '2027-10-08',
        to: '2027-11-06',
        label: bi('October 8 to November 6', '10월 8일부터 11월 6일까지'),
        text: bi(
          'A month for small plans. Put the big one in June.',
          '작은 약속만 잡으세요. 큰 건 유월에 넣으시고요.'
        ),
      },
      {
        from: '2027-06-05',
        to: '2027-07-06',
        label: bi('June 5 to July 6', '6월 5일부터 7월 6일까지'),
        text: bi(
          'Your easiest month of 2027. Put the trip here.',
          '2027년에 두 분이 가장 편한 달. 여행은 여기에 넣으세요.'
        ),
      },
    ],
    why: ownRule(
      'Why: months have animals, too. The Horse month helps Ethan and presses on neither of you.',
      '근거: 달에도 동물이 있어요. 말의 달은 이선 님을 돕고, 두 분 다 누르지 않아요.'
    ),
  },
  together: {
    date: '2027-10-09',
    days: 30_000,
    text: bi(
      'Add up every day the two of you have been alive. On Saturday, October 9, 2027, it passes 30,000. Order the cake.',
      '두 분이 살아온 날을 모두 더해 보세요. 2027년 10월 9일 토요일에 30,000일을 넘어요. 케이크 하나 시키세요.'
    ),
  },
}

/** Married, no birth times, long names. Guadalupe filled in the form. */
export const MARRIED: CoupleReport = {
  ...DATING,
  kind: 'married',
  people: [
    {
      name: 'Bartholomew',
      label: bi('Bartholomew', '바르톨로뮤 님'),
      picture: 'rain',
      pictureName: bi('The Rain', '비'),
    },
    {
      name: 'Maria-Guadalupe',
      label: bi('Maria-Guadalupe', '마리아과달루페 님'),
      picture: 'tree',
      pictureName: bi('The Tall Tree', '큰 나무'),
    },
  ],
  lead: line(
    'lead.mars-water.1',
    'Bartholomew says nothing. Maria-Guadalupe says nothing. Both remember everything.',
    '바르톨로뮤 님도 말이 없고, 마리아과달루페 님도 말이 없어요. 그런데 둘 다 전부 기억해요.',
    why(
      'Why: in saju these two birth days are one of the five classic matches, and both of your Mars signs, the ones for temper, are water signs.',
      '근거: 두 분의 태어난 날은 사주에서 다섯 가지 합 가운데 하나이고, 성미를 보는 화성이 두 분 모두 물 별자리에 있어요.',
      150
    )
  ),
  pairName: {
    text: bi('The Rain and the Tall Tree', '비와 큰 나무'),
    odds: TWO_PICTURES,
  },
  alsoRare: [
    line(
      'rare.moon-mercury.1',
      'Maria-Guadalupe finishes the sentence Bartholomew didn’t want to start.',
      '바르톨로뮤 님이 꺼내기 싫어하던 말을 마리아과달루페 님이 끝맺어요.',
      why(
        'Why: Maria-Guadalupe’s Mercury, the planet of words, lines up with Bartholomew’s Moon.',
        '근거: 말을 보는 마리아과달루페 님의 수성이 바르톨로뮤 님의 달과 이어져요.',
        45
      )
    ),
  ],
  picture: {
    names: bi('Bartholomew & Maria-Guadalupe', '바르톨로뮤 & 마리아과달루페'),
    pairName: bi('The Rain and the Tall Tree', '비와 큰 나무'),
    pictures: ['rain', 'tree'],
    line: bi(
      'Bartholomew says nothing. Maria-Guadalupe says nothing. Both remember everything.',
      '바르톨로뮤 님도 말이 없고, 마리아과달루페 님도 말이 없어요. 그런데 둘 다 전부 기억해요.'
    ),
    why: bi(
      'Both of your Mars signs, the ones for temper, are water signs.',
      '성미를 보는 화성이 두 분 모두 물 별자리에 있어요.'
    ),
    argument: {
      speaker: 1,
      says: bi('It’s fine.', '괜찮아.'),
      hears: bi('Guess what you did.', '뭘 잘못했는지 맞혀 봐.'),
    },
  },
  messages: {
    ...DATING.messages,
    button: bi('Send this to Bartholomew', '바르톨로뮤 님에게 보내기'),
    linkTop: bi(
      'Maria-Guadalupe made this from your two birthdays.',
      '마리아과달루페 님이 두 분의 생일로 만들었어요.'
    ),
  },
  basis: {
    ...DATING.basis,
    leftOut: [
      {
        person: 0,
        missing: 'time',
        text: bi(
          'Without Bartholomew’s birth time we leave out money habits and the Moon sign.',
          '바르톨로뮤 님의 태어난 시간을 몰라서 돈 습관과 달 별자리는 뺐어요.'
        ),
      },
    ],
    dayNote: bi(
      'Born near midnight? If Maria-Guadalupe was born after 10:44 pm, the picture of that day changes. A birth time settles it.',
      '자정 무렵에 태어났나요? 마리아과달루페 님이 밤 10시 44분 이후에 태어났다면 그날의 그림이 바뀌어요.'
    ),
  },
}

/** Friends, no romance. Nobody typed a name. */
export const FRIENDS: CoupleReport = {
  ...DATING,
  kind: 'friends',
  form: 'friends',
  people: [
    {
      name: null,
      label: bi('the Sun', '해 님'),
      picture: 'sun',
      pictureName: bi('The Sun', '해'),
    },
    {
      name: null,
      label: bi('the River', '강 님'),
      picture: 'river',
      pictureName: bi('The River', '강'),
    },
  ],
  you: 0,
  lead: line(
    'lead.mars-mars.1',
    'The Sun and the River could carry a couch up four floors and still be friends by dinner.',
    '해 님과 강 님은 소파를 들고 네 층을 올라가도 저녁이면 여전히 친구예요.',
    why(
      'Why: your two Mars, the planet of drive, line up almost to the exact degree.',
      '근거: 두 분의 화성(밀고 나가는 별)이 거의 정확하게 좋은 각도로 이어져요.',
      45
    )
  ),
  pairName: {
    text: bi('The Sun and the River', '해와 강'),
    odds: TWO_PICTURES,
  },
  argument: {
    ...(DATING.argument as NonNullable<CoupleReport['argument']>),
    title: bi('How you two argue', '두 분이 다투는 방식'),
  },
  inShort: {
    ...(DATING.inShort as NonNullable<CoupleReport['inShort']>),
    pull: null,
    easy: {
      id: 'short.easy.Mercury.fire+air.0',
      title: bi('Easy: talking', '쉬운 것: 대화'),
      text: bi(
        'The Sun starts a story. The River keeps asking, “And then?”',
        '해 님이 얘기를 꺼내요. 강 님은 계속 “그래서?” 하고 물어요.'
      ),
      why: why(
        'Why: the Sun’s Mercury is in Aries, the River’s in Gemini. Fire and air signs get along.',
        '근거: 수성이 해 님은 양자리, 강 님은 쌍둥이자리에 있어요. 불과 공기의 별자리는 잘 맞아요.'
      ),
    },
  },
  pulls: null,
  notes: {
    items: [
      {
        from: 0,
        to: 1,
        text: bi('Shoes on. I’m outside.', '신발 신어. 나 밖이야.'),
        tease: bi(
          'The River gets a different line. Ask what it says.',
          '강 님 화면에는 다른 문장이 나와요. 뭐라고 쓰여 있는지 물어보세요.'
        ),
      },
    ],
    why: why(
      'Why: it follows the River’s Venus, here the planet of what people like, in Aries.',
      '근거: 여기서는 뭘 좋아하는지 보는 별인 강 님의 금성으로 골랐어요. 양자리예요.'
    ),
  },
  picture: {
    names: bi('The Sun & the River', '해 & 강'),
    pairName: bi('The Sun and the River', '해와 강'),
    pictures: ['sun', 'river'],
    line: bi(
      'The Sun and the River could carry a couch up four floors and still be friends by dinner.',
      '해 님과 강 님은 소파를 들고 네 층을 올라가도 저녁이면 여전히 친구예요.'
    ),
    why: bi(
      'Your two Mars, the planet of drive, line up almost to the exact degree.',
      '두 분의 화성(밀고 나가는 별)이 거의 정확하게 이어져요.'
    ),
    argument: {
      speaker: 1,
      says: bi('It’s fine.', '괜찮아.'),
      hears: bi('Guess what you did.', '뭘 잘못했는지 맞혀 봐.'),
    },
  },
  messages: {
    ...DATING.messages,
    button: bi('Send this to the River', '강 님에게 보내기'),
    linkTop: bi('The Sun made this from your two birthdays.', '해 님이 두 분의 생일로 만들었어요.'),
  },
}

/** A crush: Ethan asks about Maya. */
export const CRUSH: CoupleReport = {
  ...DATING,
  kind: 'crush',
  form: 'crush',
  you: 0,
  lead: line(
    'crush.aries.1',
    'Skip the hint. Maya reads the first four words.',
    '돌려 말하지 마세요. 마야 님은 앞의 네 마디만 읽어요.',
    why(
      'Why: Maya’s Mercury, the planet of messages, is in Aries, the sign that starts first.',
      '근거: 말과 문자를 보는 마야 님의 수성이 먼저 나서는 양자리에 있어요.'
    )
  ),
  underLead: bi(
    'This can’t tell you if Maya likes you. It can tell you how to ask.',
    '이 글은 마야 님의 마음은 몰라요. 어떻게 물어보면 좋은지는 알려 드릴 수 있어요.'
  ),
  inShort: null,
  pulls: null,
  week: [
    row(
      'texting',
      bi('The other phone', '상대의 연락'),
      line(
        'crush.phone.aries',
        'Maya sends four words and means all four.',
        '마야 님은 네 마디만 보내요. 네 마디가 전부 진심이에요.',
        why('Why: Mercury again.', '근거: 이번에도 수성이에요.')
      )
    ),
    row(
      'clocks',
      bi('When to write', '언제 쓰면 좋을까'),
      line(
        'crush.hours.early',
        'Write around lunch. Maya is most awake when nobody should get a text yet.',
        '점심때쯤 쓰세요. 마야 님이 제일 또렷한 때는 아직 아무에게도 문자하면 안 되는 이른 시간이에요.',
        ownRule(
          'Why: Maya was born on a Dragon day, and the Dragon has its time while most people sleep.',
          '근거: 마야 님은 용의 날에 태어났고, 용의 시간은 다들 자는 때예요.'
        )
      )
    ),
  ],
  argument: null,
  misread: {
    title: bi('Save this one for later', '이 말은 아껴 두세요'),
    line: line(
      'crush.misread.libra',
      'You write, “Let’s be fair about this.” Maya reads, “You’re being dramatic.”',
      '“공평하게 얘기해 보자”라고 쓰면 마야 님은 “네가 유난이야”로 읽어요.',
      ownRule(
        'Why: the planet of temper was in Libra for you and in Cancer for Maya.',
        '근거: 욱하는 마음의 별이 내 쪽은 천칭자리, 마야 님은 게자리에 있었어요.'
      )
    ),
  },
  gives: null,
  notes: {
    items: [
      {
        from: 0,
        to: 1,
        text: bi(
          'Coffee, Friday at six? Yes or no, both are fine.',
          '금요일 여섯 시에 커피 어때? 싫으면 싫다고 해도 돼.'
        ),
        tease: null,
      },
    ],
    why: ownRule(
      'Why: Maya’s Venus, the planet of affection, is in Aries, the sign that likes a straight question.',
      '근거: 마야 님의 금성(애정의 별)이 돌려 말하는 걸 싫어하는 양자리에 있어요.'
    ),
  },
  closing: bi(
    'Ask once. If the answer is no, or nothing comes back, leave it there. You asked well.',
    '한 번만 물어보세요. 아니라고 하거나 답이 없으면 거기까지예요. 잘 물어보신 거예요.'
  ),
  picture: {
    names: bi('Ethan & the Mountain', '이선 & 산'),
    pairName: bi('The Flower and the Mountain', '꽃과 산'),
    pictures: ['flower', 'mountain'],
    line: bi(
      'Skip the hint. The Mountain reads the first four words.',
      '돌려 말하지 마세요. 산 님은 앞의 네 마디만 읽어요.'
    ),
    why: bi(
      'Mercury, the planet of messages, is in Aries.',
      '말과 문자를 보는 수성이 양자리에 있어요.'
    ),
    argument: null,
  },
  messages: {
    ...DATING.messages,
    button: bi('Ask a friend first', '친구에게 먼저 물어보기'),
    message: bi(
      'It says I should skip the hint and just ask. Should I?',
      '돌려 말하지 말고 그냥 물어보래. 나 물어볼까?'
    ),
    messageWithTicks: bi(
      'It says I should skip the hint and just ask. Should I?',
      '돌려 말하지 말고 그냥 물어보래. 나 물어볼까?'
    ),
    reply: bi(
      'I read it. Call me, we have to talk about the Mountain.',
      '읽었어. 전화해, 산 님 얘기 좀 하자.'
    ),
    linkTop: bi(
      'Ethan wants your advice about the Mountain.',
      '이선 님이 산 님 일로 조언을 구해요.'
    ),
    linkTitle: bi('Ethan & the Mountain', '이선 & 산'),
    linkText: bi(
      'Skip the hint. The Mountain reads the first four words. Read all of it, no sign-up.',
      '돌려 말하지 마세요. 산 님은 앞의 네 마디만 읽어요. 가입 없이 끝까지 읽어 보세요.'
    ),
  },
  ask: null,
}

/** One of the two is under 18: the friends version, and nothing leaves the phone. */
export const UNDER18: CoupleReport = {
  ...FRIENDS,
  under18: true,
  picture: { ...FRIENDS.picture, argument: null },
  ask: null,
  basis: { ...FRIENDS.basis, ageNote: COUPLE_NOTICES.under18 },
}

function stored(report: CoupleReport, dates: SharedDates | null): StoredCoupleReport {
  const { dayNote: _dayNote, ageNote: _ageNote, ...basis } = report.basis
  const { together: _together, ...kept } = dates ?? DATING_DATES
  return { ...report, you: null, under18: false, dates: dates && kept, basis }
}

/** What lies behind a link that Maya sent to Ethan. */
export const DATING_LINK: CoupleSharePayload = {
  v: 1,
  kind: 'couple',
  report: stored(DATING, DATING_DATES),
  from: 1,
  undoHash: 'hash',
}

/** As the server stores a crush: the other name is gone, the picture of the birth day stands in. */
function withoutMaya(report: CoupleReport): CoupleReport {
  const text = JSON.stringify(report)
    .replace(/((?:"|“|[.?!]”?) ?)Maya(?=[^a-z])/g, '$1The Mountain')
    .replace(/Maya(?=[^a-z])/g, 'the Mountain')
    .replace(/마야 님/g, '산 님')
  const plain: CoupleReport = JSON.parse(text)
  plain.people[1] = { ...report.people[1], name: null, label: bi('the Mountain', '산 님') }
  return plain
}

/** What lies behind a link that Ethan sent to a friend. */
export const CRUSH_LINK: CoupleSharePayload = {
  ...DATING_LINK,
  report: stored(withoutMaya(CRUSH), null),
  from: 0,
}
