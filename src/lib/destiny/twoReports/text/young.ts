/**
 * Texts for a reader under 19 on January 1. School, friends, family, own projects. Nothing here speaks
 * about a partner, dating, looks, money to earn, or work contracts.
 */
import type { Bi } from '../types'
import type { RoleId } from '../facts/months'
import { b } from '../words'
import type { OrderRow } from './monthRows'

const row = (order: Bi, say: Bi, detail: Bi): OrderRow => ({ order, say, detail })

/** A row that only makes sense while school is on. */
const inClass = (order: Bi, say: Bi, detail: Bi): OrderRow => ({
  ...row(order, say, detail),
  inClass: true,
})

/** Two rows for each role: a role can come back once in a calendar year. */
export const YOUNG_DO: Readonly<Record<RoleId, readonly [OrderRow, OrderRow]>> = {
  비견: [
    inClass(
      b('Study with a friend on your level.', '실력이 비슷한 친구와 같이 공부하세요.'),
      b('"You do the odd numbers, I do the even ones."', '"홀수 번은 네가, 짝수 번은 내가 풀자."'),
      b('Swap and explain. That is when it sticks.', '바꿔서 설명해 주세요. 그때 머리에 남아요.')
    ),
    row(
      b('Join one thing a friend already does.', '친구가 이미 하는 활동에 하나 끼어 보세요.'),
      b('"Can I come along once and just watch?"', '"한 번 따라가서 구경만 해도 돼?"'),
      b('One visit. You can still say no after.', '한 번만요. 그다음에 안 한다고 해도 돼요.')
    ),
  ],
  겁재: [
    row(
      b('Agree on the rules before the game.', '시작하기 전에 규칙부터 정하세요.'),
      b('"Loser does the dishes. Deal?"', '"진 사람이 설거지. 어때?"'),
      b(
        'Say it out loud while everybody is still laughing.',
        '다들 웃고 있을 때 소리 내어 말하세요.'
      )
    ),
    row(
      b('Lend only what you can live without.', '없어도 되는 것만 빌려주세요.'),
      b('"You can have it until Friday."', '"금요일까지 빌려줄게."'),
      b('Put your name on it first.', '먼저 이름을 적어 두세요.')
    ),
  ],
  식신: [
    row(
      b('Finish one project from start to end.', '하나를 처음부터 끝까지 해 보세요.'),
      b('"It\'s done. Do you want to see?"', '"다 했어. 볼래?"'),
      b(
        'A small one counts. A drawing, a song, a cake.',
        '작아도 돼요. 그림이든 노래든 케이크든요.'
      )
    ),
    row(
      b('Cook one dish for your family.', '가족에게 요리 하나를 해 주세요.'),
      b(
        '"I\'m making dinner on Saturday. Just sit down."',
        '"토요일 저녁은 내가 할게. 앉아만 있어."'
      ),
      b('Three ingredients are enough.', '재료 세 가지면 돼요.')
    ),
  ],
  상관: [
    inClass(
      b('Raise your hand once a week.', '일주일에 한 번은 손을 드세요.'),
      b('"I see it differently. Can I say why?"', '"저는 좀 다르게 생각하는데, 말해도 돼요?"'),
      b('One sentence and one reason. Then stop.', '한 문장에 이유 하나. 거기서 멈추세요.')
    ),
    row(
      b('Show something you made to a small group.', '내가 만든 걸 몇 사람에게 보여 주세요.'),
      b('"Tell me one thing you would change."', '"하나만 바꾼다면 뭘 바꿀래?"'),
      b('Three people first, the internet later.', '먼저 세 명에게요. 인터넷은 그다음이에요.')
    ),
  ],
  편재: [
    row(
      b('Try one new place with a friend.', '친구와 안 가 본 곳에 가 보세요.'),
      b('"I\'ve never been there. Have you?"', '"나 거기 안 가 봤는데, 넌?"'),
      b('Tell someone at home where you are going.', '어디 가는지 집에 말해 두세요.')
    ),
    inClass(
      b('Say hi to somebody outside your group.', '우리 무리 밖의 한 사람에게 인사하세요.'),
      b('"Is this seat free?"', '"여기 앉아도 돼?"'),
      b('Lunch is the easiest moment for it.', '점심시간이 제일 쉬워요.')
    ),
  ],
  정재: [
    row(
      b('Save a fixed amount every week.', '매주 정해 둔 만큼 모으세요.'),
      b(
        '"I\'m saving for something. Not this week."',
        '"나 뭐 사려고 모으는 중이야. 이번 주는 안 돼."'
      ),
      b('Put it away on the day you get it.', '받은 날 바로 따로 두세요.')
    ),
    inClass(
      b('Do homework at the same hour for ten days.', '열흘 동안 같은 시간에 숙제하세요.'),
      b('"Give me until six. Then I\'m free."', '"6시까지만. 그다음엔 놀 수 있어."'),
      b(
        'Same chair, same hour. It gets easier by day four.',
        '같은 자리, 같은 시간. 나흘째부터 쉬워져요.'
      )
    ),
  ],
  편관: [
    inClass(
      b('Start the hardest subject first.', '제일 어려운 과목부터 하세요.'),
      b('"I don\'t get this step. Can you show me?"', '"이 부분을 모르겠어요. 보여 주실래요?"'),
      b('Twenty minutes on it before anything else.', '다른 것보다 먼저 20분만요.')
    ),
    inClass(
      b('Tell an adult early if it gets too much.', '벅차면 어른에게 일찍 말하세요.'),
      b('"I have three things due on one day."', '"같은 날 내야 할 게 세 개예요."'),
      b('Early means the day you notice it.', '일찍이라는 건 알아챈 그날이에요.')
    ),
  ],
  정관: [
    inClass(
      b('Hand everything in one day early.', '뭐든 하루 먼저 내세요.'),
      b('"Here it is. Could you check one thing?"', '"여기 있어요. 하나만 봐 주실 수 있어요?"'),
      b('Teachers have time for you on that day.', '그날은 선생님도 봐줄 시간이 있어요.')
    ),
    inClass(
      b('Take on one small job at school.', '학교에서 작은 역할을 하나 맡으세요.'),
      b('"I can do that."', '"그거 제가 할게요."'),
      b(
        'Chairs, slides, the sign-up list. Small is fine.',
        '의자든 슬라이드든 명단이든, 작은 거면 돼요.'
      )
    ),
  ],
  편인: [
    row(
      b('Look into the thing nobody else cares about.', '남들은 관심 없는 그걸 파 보세요.'),
      b('"Did you know this? Listen."', '"이거 알아? 들어 봐."'),
      b('One library book, one video, one page of notes.', '책 한 권, 영상 하나, 메모 한 장이요.')
    ),
    inClass(
      b('Ask a teacher what they read at your age.', '선생님께 내 나이 때 뭘 읽었는지 물어보세요.'),
      b('"What did you like when you were my age?"', '"선생님은 제 나이 때 뭘 좋아하셨어요?"'),
      b('You get a better tip than from any list.', '어떤 목록보다 나은 추천을 받아요.')
    ),
  ],
  정인: [
    row(
      b('Ask for help before you are stuck.', '막히기 전에 도움을 청하세요.'),
      b('"Can you look at this with me?"', '"이거 같이 봐 줄 수 있어요?"'),
      b('A parent, a teacher, an older cousin.', '부모님, 선생님, 사촌 언니나 형이요.')
    ),
    row(
      b('Learn one thing from a grandparent.', '할머니나 할아버지께 하나를 배우세요.'),
      b('"How did you do that without a phone?"', '"휴대폰 없을 땐 어떻게 했어요?"'),
      b(
        'Or from the oldest person you like talking to.',
        '또는 얘기하기 좋은 제일 나이 많은 분께요.'
      )
    ),
  ],
}

/** Asking at school. `order` stands without a full stop: the dates may follow it. */
export const YOUNG_ASK: Readonly<Record<RoleId, OrderRow>> = {
  비견: inClass(
    b('Ask a friend to do the project with you', '과제를 같이 하자고 친구에게 말하세요'),
    b('"Want to do this one together? You pick your half."', '"이거 같이 할래? 네가 먼저 골라."'),
    b('Say who does which half on the first day.', '첫날에 누가 뭘 할지 정하세요.')
  ),
  겁재: row(
    b('Try out for the spot you want', '하고 싶은 자리에 지원하세요'),
    b('"When are the tryouts?"', '"선발은 언제 해요?"'),
    b('Others want it too. Go anyway.', '다른 친구들도 하고 싶어 해요. 그래도 가세요.')
  ),
  식신: inClass(
    b('Show a teacher what you made', '내가 만든 걸 선생님께 보여 드리세요'),
    b('"I made this at home. Where could I take it?"', '"집에서 만든 건데, 어디에 내 볼까요?"'),
    b('Bring the real thing, not a photo of it.', '사진 말고 직접 가져가세요.')
  ),
  상관: inClass(
    b('Ask for five minutes in front of the class', '앞에서 5분만 말하게 해 달라고 하세요'),
    b('"Could I show this to everyone?"', '"이거 다 같이 보면 안 될까요?"'),
    b('Practice it once out loud in your room.', '방에서 소리 내어 한 번 연습하세요.')
  ),
  편재: row(
    b('Sign up for the trip or the contest', '여행이나 대회에 신청하세요'),
    b('"Is there still a place?"', '"자리 남았어요?"'),
    b('Ask at home first, then sign up the same day.', '집에 먼저 물어보고 그날 바로 신청하세요.')
  ),
  정재: inClass(
    b('Ask how the grade is made', '성적이 어떻게 나오는지 물어보세요'),
    b('"What counts most, the test or the project?"', '"시험이랑 과제 중에 뭐가 더 커요?"'),
    b('Then put your time where it counts.', '그다음 더 큰 쪽에 시간을 쓰세요.')
  ),
  편관: inClass(
    b('Ask for extra help in the hard subject', '어려운 과목은 더 도와 달라고 하세요'),
    b(
      '"Could you explain this once more after class?"',
      '"수업 끝나고 한 번만 더 설명해 주실래요?"'
    ),
    b('Bring the exact exercise you got stuck on.', '막힌 문제를 그대로 가져가세요.')
  ),
  정관: row(
    b('Ask to be captain, or to lead the group', '주장이나 조장을 하겠다고 하세요'),
    b('"I\'d like to lead this one."', '"이번엔 제가 이끌어 보고 싶어요."'),
    b('Have one idea ready for the first meeting.', '첫 모임에 쓸 생각 하나를 준비하세요.')
  ),
  편인: row(
    b("Ask to join the club you've been eyeing", '눈여겨본 동아리에 들어가겠다고 하세요'),
    b('"I\'m new to this. Can I still join?"', '"처음인데 들어가도 돼요?"'),
    b('Nobody expects you to know anything yet.', '처음부터 잘하길 바라는 사람은 없어요.')
  ),
  정인: inClass(
    b('Ask a teacher for a letter or a tip', '선생님께 추천서나 조언을 부탁하세요'),
    b('"Could you write a few lines about me?"', '"저에 대해 몇 줄 써 주실 수 있어요?"'),
    b(
      'Give them two weeks, and say what it is for.',
      '2주 정도 시간을 드리고, 어디에 쓰는지 말하세요.'
    )
  ),
}

export const YOUNG_WAIT: readonly OrderRow[] = [
  inClass(
    b('Save the big ask at school until {after}.', '학교에 큰 부탁은 {after}까지 아껴 두세요.'),
    b('"I\'ll think about it and tell you."', '"생각해 보고 말할게요."'),
    b("Write it down now, so you don't forget it.", '잊지 않게 지금 적어 두세요.')
  ),
  row(
    b('Work on your own stuff until {to}.', '{to}까지는 내 할 일에 집중하세요.'),
    b('"I want to finish this first."', '"이거 먼저 끝내고 싶어."'),
    b('Group plans go slowly in these weeks.', '여럿이 하는 일은 이때 더뎌요.')
  ),
  row(
    b('Practice until {to}. Show it later.', '{to}까지 연습하고, 보여 주는 건 나중에 하세요.'),
    b('"It\'s not ready yet. Soon."', '"아직이야. 곧 보여 줄게."'),
    b(
      'Ten minutes a day are better than one long Sunday.',
      '일요일에 몰아서 하기보다 하루 10분이 나아요.'
    )
  ),
  inClass(
    b('Listen first in class until {to}.', '{to}까지는 수업에서 먼저 들으세요.'),
    b('"What do you think?"', '"넌 어떻게 생각해?"'),
    b('You find out what they really want from the task.', '과제에서 뭘 원하는지 알게 돼요.')
  ),
]
type YoungArea = 'year' | 'month' | 'time'
export const YOUNG_SLOW: Readonly<
  Record<YoungArea, Record<'clash' | 'rub', readonly [OrderRow, OrderRow]>>
> = {
  year: {
    clash: [
      row(
        b('Let the argument at home pass.', '집에서 말다툼은 그냥 넘기세요.'),
        b('"Can we talk about it tomorrow?"', '"내일 얘기해도 돼요?"'),
        b('Take a walk around the block first.', '먼저 동네 한 바퀴를 걸으세요.')
      ),
      row(
        b("Don't count on the family plan yet.", '가족 계획은 아직 믿지 마세요.'),
        b('"Is that decided, or still open?"', '"정해진 거예요, 아직이에요?"'),
        b('It gets moved once this month.', '이번 달에 한 번은 바뀌기 쉬워요.')
      ),
    ],
    rub: [
      row(
        b('Say it at home before they hear it elsewhere.', '남에게 듣기 전에 집에 먼저 말하세요.'),
        b('"I wanted you to hear it from me."', '"제가 먼저 말하고 싶었어요."'),
        b('Two minutes in the kitchen are enough.', '부엌에서 2분이면 돼요.')
      ),
      row(
        b('Ask what time, and write it down.', '몇 시인지 묻고 적어 두세요.'),
        b('"So six, not seven?"', '"그럼 7시 말고 6시죠?"'),
        b('Everybody remembers it differently this month.', '이번 달엔 다들 다르게 기억해요.')
      ),
    ],
  },
  month: {
    clash: [
      row(
        b('Pack your bag the night before.', '가방은 전날 밤에 싸 두세요.'),
        b('"Did anything change for tomorrow?"', '"내일 바뀐 거 있어?"'),
        b('Times and places change this month.', '시간이나 장소가 바뀌는 달이에요.')
      ),
      row(
        b('Save your work in two places.', '작업한 건 두 군데에 저장하세요.'),
        b('"I have a copy. One second."', '"사본 있어요. 잠깐만요."'),
        b("The one time you don't is the time you need it.", '안 해 둔 날 꼭 필요해져요.')
      ),
    ],
    rub: [
      inClass(
        b('Read the task twice before you start.', '과제를 두 번 읽고 시작하세요.'),
        b('"Do you mean one page or two?"', '"한 장이에요, 두 장이에요?"'),
        b('Half the class gets it wrong the first time.', '반에서 절반은 처음에 잘못 읽어요.')
      ),
      row(
        b('Stay out of the group chat fight.', '단체방 싸움에는 끼지 마세요.'),
        b('"I\'m not picking a side."', '"난 누구 편도 안 들래."'),
        b('Put the phone in another room for an hour.', '휴대폰을 한 시간만 다른 방에 두세요.')
      ),
    ],
  },
  time: {
    clash: [
      row(
        b('Drop one hobby for a month.', '취미 하나를 한 달만 쉬세요.'),
        b('"I\'m taking a break. I\'ll be back."', '"잠깐 쉴게. 다시 올 거야."'),
        b(
          'It is easier to come back than to do five at once.',
          '다섯 개를 한꺼번에 하는 것보다 돌아오는 게 쉬워요.'
        )
      ),
      row(
        b("Don't start a new project this month.", '이번 달엔 새로 벌이지 마세요.'),
        b('"Good idea. Let\'s do it next month."', '"좋은 생각이야. 다음 달에 하자."'),
        b('Put the idea on a note above your desk.', '책상 위 메모지에 적어 두세요.')
      ),
    ],
    rub: [
      row(
        b('Plan one free hour a day.', '하루에 한 시간은 비워 두세요.'),
        b('"I\'m doing nothing right now, on purpose."', '"지금 일부러 아무것도 안 하는 중이야."'),
        b('No screen in that hour. A ball or a book is fine.', '그 시간엔 화면 말고 공이나 책이요.')
      ),
      row(
        b('Test your stuff the day before.', '전날 미리 시험해 보세요.'),
        b('"Can we do one run today?"', '"오늘 한 번만 맞춰 볼까?"'),
        b(
          'Batteries, passwords, printer. Always the printer.',
          '배터리, 비밀번호, 프린터. 꼭 프린터가 말썽이에요.'
        )
      ),
    ],
  },
}

/** Screen 1 of a young reader: the first month in which asking is a good idea. */
export const YOUNG_TOP = {
  headline: b('Speak up at school {range}.', '{range}, 학교에서 먼저 말해 보세요.'),
  /** In the long break nobody is at school. */
  headlineBreak: b('Speak up {range}.', '{range}, 먼저 말해 보세요.'),
  headlineBreakFree: b('Speak up {on}.', '{on}, 먼저 말해 보세요.'),
  headlineFree: b('Speak up at school {on}.', '{on}, 학교에서 먼저 말해 보세요.'),
  sentence: b(
    'Ask for the help, the spot or the project you want. You are more likely to get a yes in those days.',
    '도움이든 자리든 과제든, 원하는 걸 말해 보세요. 그 무렵엔 좋다는 답이 나오기 쉬워요.'
  ),
  sentenceMore: b(
    'Pick one thing you want this year and ask for it then. Those are good days to hear a yes.',
    '올해 하고 싶은 것 하나를 골라 그때 말해 보세요. 좋다는 답을 듣기 쉬운 때예요.'
  ),
  quietHeadline: b('One thing at a time, all year.', '올해는 하나씩만 하세요.'),
  quietSentence: b(
    'No month of this year stands out for a big ask. Twelve small steps work better.',
    '크게 부탁하기 좋은 달이 따로 없어요. 작은 일 열두 개가 더 나아요.'
  ),
  why: b(
    'You were born on {stem} day. In saju, the Korean way to read a birthday, {month} then stands for {means}.',
    '{stem}일에 태어났어요. 사주에서 {month:은} 나에게 {means:을} 뜻하는 달이에요.'
  ),
  /** What {means} is, taken from the letter that opens the month for a question. */
  people: {
    officer: b('people who decide', '일을 정하는 사람'),
    resource: b('people who help and teach you', '도와주고 가르쳐 주는 사람'),
    helper: b('help from other people', '다른 사람의 도움'),
  },
  whyJoin: b(
    'In saju, the Korean way to read a birthday, your birth month stands for school. {month} pairs up with it.',
    '사주에서 태어난 달은 학교를 뜻해요. {month}의 글자가 그 글자와 짝이에요.'
  ),
  whySun: b(
    'In {month} the Sun is in the school and plans part of your chart. Astrology reads the Sun as what people see of you.',
    '{month}에는 태양이 내 차트의 학교와 계획 자리에 있어요. 점성술에서 태양은 남에게 보이는 내 모습이에요.'
  ),
  whyJupiter: b(
    'Astrology reads Jupiter as the planet for good luck. In {month} it comes to the point of your chart for school and plans, or to a friendly angle with it.',
    '점성술에서 목성은 행운을 뜻해요. {month}에는 내 차트에서 학교와 계획을 뜻하는 지점과 좋은 자리에 있어요.'
  ),
  whyVenus: b(
    'Astrology reads Venus as the planet for being liked. In {month} it is in the part of your chart for school and plans.',
    '점성술에서 금성은 호감을 뜻해요. {month}에는 내 차트에서 학교와 계획의 자리에 있어요.'
  ),
  whyQuiet: b(
    'Saju, the Korean way to read a birthday, has no month this year that points clearly to asking for something.',
    '사주로 보면 올해는 부탁하기 좋은 달이 뚜렷하게 나오지 않아요.'
  ),
} as const
