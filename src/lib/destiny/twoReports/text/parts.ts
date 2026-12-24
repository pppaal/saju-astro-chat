/**
 * The parts under the twelve months: work, the hard stretch, someone from before, the question about a
 * past year. The rules behind them are old; what it looks like at home or at work is our example.
 */
import type { Bi } from '../types'
import type { HeavyBody, HeavyPoint } from '../facts/heavy'
import type { MoveSign } from '../facts/work'
import type { SeatLink } from '../facts/around'
import { b } from '../words'

// ── work ───────────────────────────────────────────────────────────

export interface WorkText {
  headline: Bi
  lines: readonly Bi[]
}
export const WORK_TEXT: Readonly<
  Record<'move' | 'look' | 'stay', readonly [WorkText, WorkText, WorkText]>
> = {
  move: [
    {
      headline: b(
        'A good year to change jobs, or the job itself.',
        '일을 옮기거나 바꾸기 좋은 해예요.'
      ),
      lines: [
        b(
          'Start with one call to somebody who already works where you want to be.',
          '가고 싶은 곳에서 이미 일하는 사람에게 전화 한 통부터 하세요.'
        ),
      ],
    },
    {
      headline: b('This year the work side moves.', '올해는 일 쪽이 움직여요.'),
      lines: [
        b(
          'Update your résumé before you need it. One quiet evening does it.',
          '필요해지기 전에 이력서를 고쳐 두세요. 조용한 저녁 하나면 돼요.'
        ),
      ],
    },
    {
      headline: b('If you want to move, this is the year to try.', '옮기고 싶다면 올해 해 보세요.'),
      lines: [
        b(
          'Have three talks before you give notice, and ask each person the same thing: what a normal Wednesday looks like.',
          '사표를 내기 전에 세 사람을 만나 같은 걸 물어보세요. 평범한 수요일은 어떻게 지나가는지요.'
        ),
      ],
    },
  ],
  look: [
    {
      headline: b("Look around, and don't sign in a hurry.", '둘러보되, 서둘러 정하지 마세요.'),
      lines: [
        b(
          'One sign speaks for a change at work this year. One is not enough to jump.',
          '올해 변화를 말하는 신호가 하나 있어요. 하나로는 뛰어들기에 모자라요.'
        ),
        b(
          'Have two talks and compare them with what you have.',
          '두 군데만 얘기해 보고 지금 자리와 비교하세요.'
        ),
      ],
    },
    {
      headline: b(
        'Change a part of your job, not the whole job.',
        '일을 통째로 말고 한 부분만 바꾸세요.'
      ),
      lines: [
        b(
          'There is a sign for a change this year, but only one.',
          '올해 바뀐다는 신호가 있긴 한데 하나뿐이에요.'
        ),
        b(
          'Give away the task you like least, and ask for one you would like more.',
          '제일 싫은 일을 하나 넘기고, 하고 싶은 일을 하나 받으세요.'
        ),
      ],
    },
    {
      headline: b(
        'A year for asking what else there is.',
        '다른 길이 뭐가 있는지 물어보는 해예요.'
      ),
      lines: [
        b(
          'Nothing forces you to move, and one thing invites you to look.',
          '꼭 옮길 이유는 없고, 살펴볼 이유는 하나 있어요.'
        ),
        b(
          'Keep a list of three names and write to one of them each season.',
          '이름 셋을 적어 두고 계절마다 한 사람에게 연락하세요.'
        ),
      ],
    },
  ],
  stay: [
    {
      headline: b(
        'Stay where you are, and get better at it.',
        '지금 자리에서 더 잘하게 되는 해예요.'
      ),
      lines: [
        b(
          'No sign for a change at work this year. That is useful to know.',
          '올해는 일에서 바뀌라는 신호가 없어요. 알아 두면 좋은 얘기예요.'
        ),
        b(
          'Choose one skill and take the course that has a certificate at the end.',
          '기술 하나를 골라 수료증이 나오는 수업을 들으세요.'
        ),
      ],
    },
    {
      headline: b('A quiet year at work. Use it.', '일은 조용한 해예요. 이럴 때 쌓아 두세요.'),
      lines: [
        b(
          'Nothing in {year} touches the work part of your chart.',
          '{year}년에는 차트의 일 자리에 닿는 게 없어요.'
        ),
        b(
          'Do the thing you never have time for: the folder, the handbook, the website.',
          '늘 못 하던 걸 하세요. 서류 정리든 안내서든 홈페이지든요.'
        ),
      ],
    },
    {
      headline: b(
        'Keep the job, change the hours around it.',
        '일은 그대로 두고, 그 둘레 시간을 바꾸세요.'
      ),
      lines: [
        b(
          'Nothing in your chart pushes you out of your place this year.',
          '올해 차트에는 지금 자리에서 밀어내는 게 없어요.'
        ),
        b(
          'End one day a week an hour earlier, and guard it.',
          '일주일에 하루는 한 시간 일찍 끝내고, 그걸 지키세요.'
        ),
      ],
    },
  ],
}
/** `careerRuns`: the year for career is on already in January and ends with the birthday. */
export const MOVE_SIGNS: Readonly<Record<MoveSign | 'careerRuns', Bi>> = {
  yearJoinsWork: b(
    '{year} pairs up with your birth month, which stands for work',
    '{year}년의 글자가 일을 뜻하는 태어난 달의 글자와 짝이에요'
  ),
  yearClashesWork: b(
    '{year} clashes with your birth month, which stands for work',
    '{year}년의 글자가 일을 뜻하는 태어난 달의 글자와 부딪혀요'
  ),
  careerYear: b(
    'your birthday on {careerFrom} starts your year for career',
    '{careerFrom} 생일부터 1년이 직업의 해예요'
  ),
  careerRuns: b(
    'until your birthday on {careerUntil} you are in your year for career',
    '{careerUntil} 생일까지는 직업의 해예요'
  ),
  jupiterWork: b(
    'Jupiter reaches your career point on {jupiter}',
    '{jupiter}에 목성이 직업을 뜻하는 지점에 닿아요'
  ),
}
export const MOVE_SIGNS_YOUNG: typeof MOVE_SIGNS = {
  yearJoinsWork: b(
    '{year} pairs up with your birth month, which stands for school',
    '{year}년의 글자가 학교를 뜻하는 태어난 달의 글자와 짝이에요'
  ),
  yearClashesWork: b(
    '{year} clashes with your birth month, which stands for school',
    '{year}년의 글자가 학교를 뜻하는 태어난 달의 글자와 부딪혀요'
  ),
  careerYear: b(
    'your birthday on {careerFrom} starts your year for plans',
    '{careerFrom} 생일부터 1년이 계획의 해예요'
  ),
  careerRuns: b(
    'until your birthday on {careerUntil} you are in your year for plans',
    '{careerUntil} 생일까지는 계획의 해예요'
  ),
  jupiterWork: b(
    'Jupiter reaches the point for school and plans on {jupiter}',
    '{jupiter}에 목성이 학교와 계획을 뜻하는 지점에 닿아요'
  ),
}
/** The count behind the verdict "move". Two of the four signs need a birth time and a city. */
export const MOVE_COUNT: Readonly<Record<'2' | '3' | '4' | 'half', Bi>> = {
  '2': b(
    'Two of the four signs we look at say: move.',
    '우리가 보는 신호 넷 가운데 둘이 옮기라고 해요.'
  ),
  '3': b(
    'Three of the four signs we look at say: move.',
    '우리가 보는 신호 넷 가운데 셋이 옮기라고 해요.'
  ),
  '4': b('All four signs we look at say: move.', '우리가 보는 신호 넷이 모두 옮기라고 해요.'),
  half: b(
    'Both signs we can check without a birth time say: move.',
    '태어난 시간 없이 볼 수 있는 신호 둘이 모두 옮기라고 해요.'
  ),
}
export const MOVE_WHEN: Readonly<Record<'from' | 'until', Bi>> = {
  from: b(
    'After {careerFrom}, when your year for career starts. Ask before, move after.',
    '직업의 해가 시작되는 {careerFrom} 뒤요. 부탁은 그 전에, 옮기는 건 그 뒤에 하세요.'
  ),
  until: b(
    'Before {careerUntil}, while your year for career still runs.',
    '직업의 해가 끝나는 {careerUntil} 전이요.'
  ),
}
/** School, for a reader under 19. The same count of signs, said about what to try and what to keep. */
export const WORK_YOUNG: Readonly<Record<'move' | 'look' | 'stay', WorkText>> = {
  move: {
    headline: b(
      'Try two new things. Drop one by summer.',
      '새로운 걸 두 가지 해 보고, 여름엔 하나를 놓으세요.'
    ),
    lines: [
      b(
        'Dropping one is part of the plan and not a failure.',
        '하나를 놓는 건 실패가 아니라 계획이에요.'
      ),
      b('Keep the one you talk about at dinner.', '저녁 먹으면서 얘기하게 되는 쪽을 남기세요.'),
    ],
  },
  look: {
    headline: b(
      'Find one adult who does what you like.',
      '내가 좋아하는 일을 하는 어른 한 명을 찾으세요.'
    ),
    lines: [
      b(
        'One question to them saves you a year of guessing.',
        '질문 하나면 1년 동안 짐작만 하지 않아도 돼요.'
      ),
      b(
        'Ask at school or at home who knows somebody.',
        '아는 사람이 있는지 학교나 집에 물어보세요.'
      ),
    ],
  },
  stay: {
    headline: b('Pick one thing, and get good at it.', '하나를 골라서 잘해지세요.'),
    lines: [
      b(
        "You don't need the whole plan for your life this year.",
        '올해 인생 계획을 다 세울 필요는 없어요.'
      ),
      b(
        'Choose the subject where you forget to check the time.',
        '시계를 안 보게 되는 과목으로 고르세요.'
      ),
    ],
  },
}

// ── the hard stretch ───────────────────────────────────────────────

export const HEAVY_BODY: Readonly<Record<HeavyBody, { headline: Bi; young: Bi; means: Bi }>> = {
  Saturn: {
    headline: b('More duties than hours, {range}.', '{range}, 시간보다 할 일이 많아요.'),
    young: b('A lot to do at once, {range}.', '{range}, 할 일이 한꺼번에 몰려요.'),
    means: b('more duties than hours', '시간보다 할 일이 많은 때'),
  },
  Uranus: {
    headline: b('Plans change without notice, {range}.', '{range}, 계획이 예고 없이 바뀌어요.'),
    young: b('Plans change on short notice, {range}.', '{range}, 계획이 갑자기 바뀌기 쉬워요.'),
    means: b('plans that change without notice', '계획이 예고 없이 바뀌는 때'),
  },
  Neptune: {
    headline: b('Details stay unclear, {range}.', '{range}, 자세한 게 분명하지 않아요.'),
    young: b('Things stay unclear for a while, {range}.', '{range}, 한동안 뭔가 분명하지 않아요.'),
    means: b('details that stay unclear', '자세한 게 분명하지 않은 때'),
  },
  Pluto: {
    headline: b(
      'One matter takes up all the space, {range}.',
      '{range}, 한 가지 일이 자리를 다 차지해요.'
    ),
    young: b(
      'One thing takes up all your attention, {range}.',
      '{range}, 한 가지에 온통 신경이 쓰여요.'
    ),
    means: b('one matter that takes up all the space', '한 가지 일이 자리를 다 차지하는 때'),
  },
}

export interface HeavyText {
  /** What the point stands for. */
  on: Bi
  looks: Bi
  act: Bi
}
export const HEAVY_POINT: Readonly<Record<HeavyPoint, { adult: HeavyText; young: HeavyText }>> = {
  Sun: {
    adult: {
      on: b('you and your plans', '나와 내 계획'),
      looks: b(
        'The list is longer at five than it was at nine.',
        '저녁 5시의 목록이 아침 9시보다 길어요.'
      ),
      act: b(
        'Drop one commitment before it starts, not halfway through.',
        '약속 하나를 중간 말고 시작 전에 빼세요.'
      ),
    },
    young: {
      on: b('you and your plans', '나와 내 계획'),
      looks: b(
        'You are busy all day, and the big thing is still not done.',
        '하루 종일 바빴는데 큰 일은 그대로예요.'
      ),
      act: b(
        'Quit one club before the season starts, not in the middle.',
        '동아리 하나는 중간 말고 시작 전에 그만두세요.'
      ),
    },
  },
  Moon: {
    adult: {
      on: b('home and your mood', '집과 기분'),
      looks: b(
        'A dish in the sink feels like a message.',
        '싱크대의 접시 하나가 나한테 하는 말처럼 느껴져요.'
      ),
      act: b('Eat first, talk second.', '먼저 먹고, 얘기는 그다음에 하세요.'),
    },
    young: {
      on: b('home and your mood', '집과 기분'),
      looks: b(
        'A small remark at home bothers you all evening.',
        '집에서 들은 작은 말이 저녁 내내 신경 쓰여요.'
      ),
      act: b(
        'Tell one person how your day was, even in two sentences.',
        '두 문장이라도 오늘 하루를 한 사람에게 말하세요.'
      ),
    },
  },
  Mercury: {
    adult: {
      on: b('decisions and messages', '결정과 메시지'),
      looks: b(
        "You read the same email four times and still don't send it.",
        '같은 메일을 네 번 읽고도 못 보내요.'
      ),
      act: b('Anything longer than five lines becomes a call.', '다섯 줄이 넘으면 전화로 하세요.'),
    },
    young: {
      on: b('homework and messages', '숙제와 메시지'),
      looks: b(
        "You read the page and don't know what it said.",
        '한 쪽을 읽었는데 무슨 말이었는지 모르겠어요.'
      ),
      act: b(
        'Read it out loud once. Then close the book and tell it to somebody.',
        '소리 내어 한 번 읽고, 책을 덮고 누군가에게 말해 보세요.'
      ),
    },
  },
  Venus: {
    adult: {
      on: b('closeness', '가까운 관계'),
      looks: b(
        'You hint, they miss it, and both of you go quiet.',
        '돌려 말했는데 상대가 못 알아듣고, 둘 다 조용해져요.'
      ),
      act: b(
        'Say what you need in one sentence, without the story.',
        '설명은 빼고, 필요한 걸 한 문장으로 말하세요.'
      ),
    },
    young: {
      on: b('friends', '친구'),
      looks: b(
        'A friend is short with you, and you think you did something.',
        '친구 말투가 짧으면 내가 뭘 잘못했나 싶어요.'
      ),
      act: b(
        'Ask them. Most of the time it had nothing to do with you.',
        '물어보세요. 대부분 나와 상관없는 일이에요.'
      ),
    },
  },
  Mars: {
    adult: {
      on: b('your patience', '참을성'),
      looks: b(
        'Everything takes two tries, and you snap at the second one.',
        '뭐든 두 번씩 해야 되고, 두 번째에 짜증이 나요.'
      ),
      act: b('Do the annoying one in the morning, alone.', '짜증 나는 일은 아침에 혼자 하세요.'),
    },
    young: {
      on: b('your patience', '참을성'),
      looks: b(
        "You are angry faster than usual, mostly at things that don't work.",
        '평소보다 빨리 화가 나요. 대개 잘 안 되는 물건한테요.'
      ),
      act: b(
        'Run, swim or ride first. Then have the talk.',
        '먼저 뛰거나 자전거를 타고, 얘기는 그다음에 하세요.'
      ),
    },
  },
  Jupiter: {
    adult: {
      on: b('plans that grew too big', '너무 커진 계획'),
      looks: b(
        'The dinner for four is now for fourteen, and it is on you.',
        '네 명 저녁이 열네 명이 됐고, 준비는 내 몫이에요.'
      ),
      act: b(
        'Cut one plan in half and keep the date.',
        '계획 하나를 절반으로 줄이고 날짜는 지키세요.'
      ),
    },
    young: {
      on: b('plans that grew too big', '너무 커진 계획'),
      looks: b(
        'A small project now has six people and a group chat.',
        '작은 과제에 여섯 명과 단체방이 생겼어요.'
      ),
      act: b('Cut it to what two people can finish.', '두 사람이 끝낼 수 있는 만큼으로 줄이세요.'),
    },
  },
  Saturn: {
    adult: {
      on: b('old promises', '오래된 약속'),
      looks: b(
        'An old promise and a new one are due in the same week.',
        '묵은 약속과 새 약속의 마감이 같은 주에 와요.'
      ),
      act: b(
        'Close one old matter before you open a new one.',
        '새 일을 열기 전에 묵은 일 하나를 닫으세요.'
      ),
    },
    young: {
      on: b('duties', '맡은 일'),
      looks: b(
        'Everybody wants something from you by Friday.',
        '다들 금요일까지 뭘 해 달라고 해요.'
      ),
      act: b(
        'Write all of it on one page and show it to an adult.',
        '한 장에 다 적어서 어른에게 보여 주세요.'
      ),
    },
  },
  Ascendant: {
    adult: {
      on: b('how you come across', '남에게 보이는 모습'),
      looks: b(
        'People ask "are you okay?" when you are only concentrating.',
        '집중하고 있을 뿐인데 "괜찮아?" 하고 물어요.'
      ),
      act: b(
        "Say no to one thing a week, and don't explain it.",
        '일주일에 하나는 거절하고, 이유는 설명하지 마세요.'
      ),
    },
    young: {
      on: b('how you come across', '남에게 보이는 모습'),
      looks: b(
        'People think you are annoyed when you are only thinking.',
        '생각하고 있을 뿐인데 화난 줄 알아요.'
      ),
      act: b('Say it: "I\'m not mad, I\'m thinking."', '말하세요. "화난 거 아니야. 생각 중이야."'),
    },
  },
  Descendant: {
    adult: {
      on: b('the people closest to you', '가장 가까운 사람들'),
      looks: b(
        'You arrange every meeting, and nobody asks how your day was.',
        '약속은 늘 내가 잡는데, 아무도 내 하루를 안 물어봐요.'
      ),
      act: b(
        'Ask for one exact thing: "Pick the place this time, please."',
        '딱 하나만 부탁하세요. "이번엔 네가 골라 줘."'
      ),
    },
    young: {
      on: b('your closest friends', '제일 친한 친구들'),
      looks: b(
        'You always write first, and you start to notice it.',
        '늘 내가 먼저 연락한다는 게 눈에 들어와요.'
      ),
      act: b(
        'Ask for one exact thing: "Save me a seat tomorrow?"',
        '딱 하나만 부탁하세요. "내일 자리 맡아 줄래?"'
      ),
    },
  },
  MC: {
    adult: {
      on: b('your name at work', '일에서의 평판'),
      looks: b(
        'Two people want two different things from you by Thursday.',
        '두 사람이 목요일까지 서로 다른 걸 해 달라고 해요.'
      ),
      act: b('Let them agree on which one comes first.', '뭐가 먼저인지는 그 둘이 정하게 하세요.'),
    },
    young: {
      on: b('school and what you want to become', '학교와 되고 싶은 것'),
      looks: b(
        "Everybody asks what you want to do later, and you don't know.",
        '나중에 뭐 할 거냐고 다들 묻는데, 나도 몰라요.'
      ),
      act: b(
        '"I don\'t know yet" is a full answer. Say it once a week.',
        '"아직 몰라요"도 대답이에요. 일주일에 한 번 해 보세요.'
      ),
    },
  },
  IC: {
    adult: {
      on: b('home', '집'),
      looks: b(
        'The thing that drips has been dripping for a month.',
        '물 새는 데를 한 달째 그냥 두고 있어요.'
      ),
      act: b(
        'Fix one thing at home before you plan a move.',
        '이사를 생각하기 전에 집에서 하나를 고치세요.'
      ),
    },
    young: {
      on: b('home', '집'),
      looks: b(
        'Everybody at home is busy, and nobody has time to talk.',
        '집에서 다들 바빠서 얘기할 시간이 없어요.'
      ),
      act: b(
        'Ask for one dinner a week without phones.',
        '일주일에 한 번은 휴대폰 없이 저녁을 먹자고 하세요.'
      ),
    },
  },
}
/** A second everyday example for every point, for a grown-up. The birth decides which one is read. */
export const HEAVY_POINT_MORE: Readonly<Record<HeavyPoint, Pick<HeavyText, 'looks' | 'act'>>> = {
  Sun: {
    looks: b(
      '"After this week" has been the plan for five weeks now.',
      '"이번 주만 지나면"이라는 말을 다섯 주째 하고 있어요.'
    ),
    act: b(
      'Keep one evening a week empty, and guard it.',
      '일주일에 저녁 하나는 비워 두고 지키세요.'
    ),
  },
  Moon: {
    looks: b(
      'You come home tired and find three more things to do.',
      '피곤해서 집에 왔는데 할 일이 세 가지 더 있어요.'
    ),
    act: b('Sit down for ten minutes before you start.', '시작하기 전에 10분만 앉아 계세요.'),
  },
  Mercury: {
    looks: b(
      'You leave the shop without the one thing you came for.',
      '사러 간 것 하나만 빼놓고 가게를 나와요.'
    ),
    act: b('Write it down, and decide tomorrow.', '적어 두고 결정은 내일 하세요.'),
  },
  Venus: {
    looks: b(
      'You plan something nice, and nobody says a word about it.',
      '좋은 걸 준비했는데 아무도 한마디를 안 해요.'
    ),
    act: b('Tell them you would like to hear a thank you.', '고맙다는 말이 듣고 싶다고 말하세요.'),
  },
  Mars: {
    looks: b(
      'The printer, the elevator, the line at the store: all slow on the day you are late.',
      '늦은 날에만 프린터도 엘리베이터도 줄도 다 느려요.'
    ),
    act: b('Leave ten minutes earlier than you need to.', '필요한 시간보다 10분 먼저 나가세요.'),
  },
  Jupiter: {
    looks: b(
      'You said yes to a trip, a party and a class in one month.',
      '한 달에 여행, 파티, 수업을 다 하겠다고 했어요.'
    ),
    act: b('Keep the one you would pay for twice.', '두 번 돈을 내도 갈 것 하나만 남기세요.'),
  },
  Saturn: {
    looks: b(
      'A thing you put off for two years is suddenly urgent.',
      '2년을 미룬 일이 갑자기 급해져요.'
    ),
    act: b('Do the first page today, only the first.', '오늘 첫 장만 하세요. 첫 장만요.'),
  },
  Ascendant: {
    looks: b(
      'You hear yourself say "I\'m fine" three times before noon.',
      '점심 전에 "괜찮아요"를 세 번 말하고 있어요.'
    ),
    act: b('Tell one person the longer answer.', '한 사람에게는 긴 대답을 해 주세요.'),
  },
  Descendant: {
    looks: b(
      'The people close to you need you all at once.',
      '가까운 사람들이 한꺼번에 나를 찾아요.'
    ),
    act: b(
      'Pick one of them for this week. The rest can wait.',
      '이번 주는 한 사람만 챙기세요. 나머지는 기다려 줘요.'
    ),
  },
  IC: {
    looks: b('Something at home needs fixing every weekend.', '주말마다 집에 손볼 일이 생겨요.'),
    act: b('Fix the one thing you see from your bed.', '침대에서 보이는 것 하나만 고치세요.'),
  },
  MC: {
    looks: b(
      'You do the work, and somebody else presents it.',
      '일은 내가 했는데 발표는 다른 사람이 해요.'
    ),
    act: b('Put your name on the first page.', '첫 장에 내 이름을 쓰세요.'),
  },
}
/** What to say in the hard stretch, by the stem of the birth day. Our example, for every age. */
export const HARD_SAY: Readonly<Record<string, Bi>> = {
  甲: b(
    '"I can\'t do all of it. I\'ll do the first part."',
    '"다는 못 해요. 앞부분은 제가 할게요."'
  ),
  乙: b('"I need a hand with this one."', '"이건 도와주는 손이 필요해요."'),
  丙: b('"Not today. Ask me tomorrow."', '"오늘은 안 되고, 내일 물어봐 주세요."'),
  丁: b(
    '"I did it the last three times. Can you take this one?"',
    '"지난 세 번은 제가 했어요. 이번엔 맡아 줄래요?"'
  ),
  戊: b(
    '"I want to talk about something. Do you have ten minutes?"',
    '"할 얘기가 있어요. 10분만 시간 돼요?"'
  ),
  己: b(
    '"This one isn\'t mine. Who else can take it?"',
    '"이건 제 몫이 아닌데, 누가 맡을 수 있을까요?"'
  ),
  庚: b('"That came out too hard. What I mean is this."', '"말이 너무 셌네요. 제 말은 이거예요."'),
  辛: b('"It\'s good enough. I\'m sending it now."', '"이 정도면 됐어요. 지금 보낼게요."'),
  壬: b(
    '"I said yes too fast. Can we change that?"',
    '"너무 빨리 좋다고 했어요. 바꿀 수 있을까요?"'
  ),
  癸: b(
    '"I said I was fine, and I\'m not. Can we talk?"',
    '"괜찮다고 했는데 아니에요. 얘기 좀 할 수 있어요?"'
  ),
}

// ── someone from before ────────────────────────────────────────────

export interface BeforeText {
  headline: Bi
  lines: readonly [Bi, Bi]
  say: Bi
  /** What the chart names here, for the reason. */
  means: Bi
}
type BeforeId = '5' | '7' | '11' | 'venus'
export const BEFORE: Readonly<Record<'single' | 'with', Record<BeforeId, BeforeText>>> = {
  single: {
    '5': {
      headline: b(
        'Someone you once liked may write {range}.',
        '{range}, 예전에 좋아한 사람이 연락할 수 있어요.'
      ),
      lines: [
        b(
          'It starts with a photo, a song or "remember this?"',
          '사진이나 노래, "이거 기억나?"로 시작해요.'
        ),
        b(
          'Answer if you like. Meet them once before you decide anything.',
          '답은 하고 싶으면 하세요. 한 번 만나 보고 정하면 돼요.'
        ),
      ],
      say: b(
        '"Good to hear from you. What made you think of it?"',
        '"반가워. 갑자기 왜 생각났어?"'
      ),
      means: b('dating and fun', '데이트와 놀이'),
    },
    '7': {
      headline: b(
        'Someone you were close to may write {range}.',
        '{range}, 가까웠던 사람이 연락할 수 있어요.'
      ),
      lines: [
        b("It sounds casual, and it isn't.", '가볍게 말하지만 가벼운 얘기는 아니에요.'),
        b(
          'Before you answer, write down why it ended. Read it, then reply.',
          '답하기 전에 왜 끝났는지 적으세요. 읽어 보고 답하세요.'
        ),
      ],
      say: b(
        '"I\'m glad you wrote. I need a day to answer."',
        '"연락 줘서 고마워. 하루만 생각하고 답할게."'
      ),
      means: b('one-to-one ties', '일대일 관계'),
    },
    '11': {
      headline: b(
        'An old friend may turn up again {range}.',
        '{range}, 옛 친구가 다시 나타날 수 있어요.'
      ),
      lines: [
        b(
          'Somebody from a group you left comes back into your messages.',
          '예전에 나온 모임의 누군가가 다시 연락해요.'
        ),
        b(
          'Say yes to one coffee. Old friends bring new people along.',
          '커피 한 번은 만나세요. 옛 친구가 새 사람을 데려와요.'
        ),
      ],
      say: b('"It\'s been years. Are you in town?"', '"몇 년 만이야. 이 근처야?"'),
      means: b('friends and groups', '친구와 모임'),
    },
    venus: {
      headline: b(
        'An unfinished conversation may come back {range}.',
        '{range}, 못다 한 얘기가 돌아올 수 있어요.'
      ),
      lines: [
        b(
          'With someone you liked, or someone you stopped calling.',
          '좋아했던 사람이나, 연락을 끊은 사람과요.'
        ),
        b(
          'Say the one sentence you left out then. No more than that.',
          '그때 못 한 한마디만 하세요. 그 이상은 말고요.'
        ),
      ],
      say: b(
        '"I never said it, so I\'m saying it now: thank you."',
        '"그때 말 못 했는데, 고마웠어."'
      ),
      means: b('your own Venus, which stands for liking someone', '좋아하는 마음을 뜻하는 내 금성'),
    },
  },
  with: {
    '5': {
      headline: b(
        'An old plan of the two of you comes back {range}.',
        '{range}, 둘이 미뤄 둔 계획이 다시 나와요.'
      ),
      lines: [
        b(
          'The trip, the class, the thing you both said "someday" about.',
          '여행이든 수업이든, 둘 다 "언젠가"라고 했던 거요.'
        ),
        b('Pick one and put a date on it.', '하나만 골라 날짜를 적으세요.'),
      ],
      say: b('"Remember when we wanted to do this?"', '"우리 이거 하기로 했던 거 기억나?"'),
      means: b('dating and fun', '데이트와 놀이'),
    },
    '7': {
      headline: b(
        'An old topic between you comes back {range}.',
        '{range}, 예전에 하던 얘기가 다시 나와요.'
      ),
      lines: [
        b(
          "You thought it was settled. One of you didn't.",
          '끝난 줄 알았는데, 한 사람은 아니었어요.'
        ),
        b(
          'Let the other one finish. Then say what you heard, in your own words.',
          '끝까지 듣고, 들은 말을 내 말로 다시 해 주세요.'
        ),
      ],
      say: b(
        '"Tell me again. I want to get it right this time."',
        '"다시 말해 줘. 이번엔 제대로 듣고 싶어."'
      ),
      means: b('one-to-one ties', '일대일 관계'),
    },
    '11': {
      headline: b(
        'An old friend may turn up again {range}.',
        '{range}, 옛 친구가 다시 나타날 수 있어요.'
      ),
      lines: [
        b('Someone you both knew writes out of nowhere.', '둘 다 알던 사람이 불쑥 연락해요.'),
        b('Invite them for dinner at your place.', '집으로 불러 같이 저녁을 드세요.'),
      ],
      say: b('"Come over. We\'re cooking anyway."', '"집으로 와. 어차피 밥 하는데."'),
      means: b('friends and groups', '친구와 모임'),
    },
    venus: {
      headline: b(
        'Something one of you never said comes up {range}.',
        '{range}, 못 하고 넘어간 말이 나와요.'
      ),
      lines: [
        b(
          'It is small and a year old, and it still matters.',
          '작고 1년도 지난 일인데 아직 마음에 있어요.'
        ),
        b(
          "Don't defend yourself. Say thank you for telling me.",
          '변명하지 말고, 말해 줘서 고맙다고 하세요.'
        ),
      ],
      say: b('"I didn\'t know that. Thanks for saying it."', '"몰랐어. 말해 줘서 고마워."'),
      means: b('your own Venus, which stands for liking someone', '좋아하는 마음을 뜻하는 내 금성'),
    },
  },
}

// ── the year against the birth day, and the last year like it ──────

export const YEAR_SEAT: Readonly<Record<SeatLink | 'same', { how: Bi; reads: Bi; together: Bi }>> =
  {
    join: {
      how: b(
        '{year} is {anAnimal} year, and the two are a pair.',
        '{year}년은 {animal}의 해라 {seat:과} 짝이에요.'
      ),
      reads: b(
        'That reads as somebody coming closer without a push.',
        '그래서 누군가 자연스럽게 가까워지는 해로 읽어요.'
      ),
      together: b(
        'That reads as a year in which you two move closer without trying.',
        '그래서 애쓰지 않아도 둘이 가까워지는 해로 읽어요.'
      ),
    },
    half: {
      how: b(
        '{year} is {anAnimal} year, and the two get along.',
        '{year}년은 {animal}의 해라 {seat:과} 사이가 좋아요.'
      ),
      reads: b(
        'That reads as a door that is half open. You open the rest.',
        '그래서 문이 반쯤 열린 해로 읽어요. 나머지는 내가 열어요.'
      ),
      together: b(
        'That reads as a good year when one of you asks first.',
        '그래서 한 사람이 먼저 물어보면 잘 풀리는 해로 읽어요.'
      ),
    },
    clash: {
      how: b(
        '{year} is {anAnimal} year, and the two clash.',
        '{year}년은 {animal}의 해라 {seat:과} 부딪혀요.'
      ),
      reads: b('That reads as a sudden start.', '그래서 갑자기 시작되는 해로 읽어요.'),
      together: b(
        'That reads as quick changes for the two of you, at home or at work.',
        '그래서 집이든 일이든 둘의 생활이 빨리 바뀌는 해로 읽어요.'
      ),
    },
    rub: {
      how: b(
        "{year} is {anAnimal} year, and the two get in each other's way.",
        '{year}년은 {animal}의 해라 {seat:과} 사이가 껄끄러워요.'
      ),
      reads: b(
        'That reads as an awkward start: a mixed-up message, a wrong first impression.',
        '그래서 시작이 어색한 해로 읽어요. 엇갈린 메시지나 잘못 본 첫인상 같은 거요.'
      ),
      together: b(
        'That reads as small misunderstandings: a mixed-up message, a wrong tone.',
        '그래서 작은 오해가 생기기 쉬운 해로 읽어요. 엇갈린 메시지나 말투 같은 거요.'
      ),
    },
    same: {
      how: b('{year} is {anAnimal} year too.', '{year}년도 {animal}의 해예요.'),
      reads: b(
        'That reads as an old pattern that shows up again.',
        '그래서 예전과 비슷한 일이 다시 나오는 해로 읽어요.'
      ),
      together: b(
        'That reads as an old topic that comes up again.',
        '그래서 예전에 하던 얘기가 다시 나오는 해로 읽어요.'
      ),
    },
    apart: {
      how: b(
        '{year} is {anAnimal} year, and the {animal} is in one group of three with your {seat}, but the {middle} between them is missing in your chart.',
        '{year}년은 {animal}의 해이고 내 {seat:과} 한 무리의 세 동물인데, 둘 사이의 {middle:이} 내 사주에 없어요.'
      ),
      reads: b(
        'That reads as friendly but slow, so a date in the calendar helps.',
        '그래서 사이는 좋은데 느린 해로 읽어요. 날짜를 잡아 두면 도움이 돼요.'
      ),
      together: b(
        'That reads as kind to the two of you but slow, so put your plans in writing.',
        '그래서 둘에게 나쁘지 않지만 느린 해로 읽어요. 계획은 적어 두세요.'
      ),
    },
    none: {
      how: b(
        '{year} is {anAnimal} year, and it leaves that spot alone.',
        '{year}년은 {animal}의 해인데, 그 자리에는 닿지 않아요.'
      ),
      reads: b('So the single days count more than the year.', '그래서 해보다 날짜가 더 중요해요.'),
      together: b('So the months count more than the year.', '그래서 해보다 달이 더 중요해요.'),
    },
  }

type PastArea = 'day' | 'month' | 'year' | 'time'
type PastHow = 'join' | 'clash' | 'rub'
/** Asked about the last year with the same animal. A question, never a proof. */
export const PAST_ADULT: Readonly<Record<PastArea, Record<PastHow, Bi>>> = {
  day: {
    join: b(
      'Did somebody come closer without you doing much?',
      '별로 한 것도 없는데 누가 가까워졌나요?'
    ),
    clash: b('Did somebody come into your life fast?', '그해에 누가 갑자기 가까워졌나요?'),
    rub: b(
      'Did something with somebody start the wrong way?',
      '누군가와 시작이 꼬인 적이 있었나요?'
    ),
  },
  month: {
    join: b(
      'Did you start a job or a new task around then?',
      '그 무렵 새 일이나 새 역할을 맡았나요?'
    ),
    clash: b(
      'Did your work, or your school, change that year?',
      '그해에 직장이나 학교가 바뀌었나요?'
    ),
    rub: b(
      'Was there a colleague or a teacher who was hard to please?',
      '맞추기 힘든 동료나 선생님이 있었나요?'
    ),
  },
  year: {
    join: b('Did your family grow, or come closer together?', '가족이 늘거나 더 가까워졌나요?'),
    clash: b('Did somebody in your family move house?', '가족 중에 이사한 사람이 있었나요?'),
    rub: b(
      'Did your family argue about something small for months?',
      '가족이 작은 일로 몇 달을 다퉜나요?'
    ),
  },
  time: {
    join: b(
      'Did you begin something on the side that you liked?',
      '따로 시작해서 좋아하게 된 게 있었나요?'
    ),
    clash: b('Did you give up a plan you had for years?', '몇 년 품고 있던 계획을 접었나요?'),
    rub: b(
      'Did a side project take twice as long as you thought?',
      '따로 하던 일이 생각보다 두 배 걸렸나요?'
    ),
  },
}
/** For someone who was under 19 in that year: a friend, school, home. */
export const PAST_CHILD: Readonly<Record<PastArea, Record<PastHow, Bi>>> = {
  day: {
    join: b('Did you find a close friend that year?', '그해에 친한 친구가 생겼나요?'),
    clash: b('Did a new friend turn up all of a sudden?', '그해에 새 친구가 갑자기 생겼나요?'),
    rub: b('Did you and a friend get off to a bad start?', '친구와 처음에 삐걱거린 적이 있었나요?'),
  },
  month: {
    join: b('Did you join a team or a club around then?', '그 무렵 팀이나 동아리에 들어갔나요?'),
    clash: b('Did you change schools or classes that year?', '그해에 학교나 반이 바뀌었나요?'),
    rub: b(
      'Was there a teacher you could not please?',
      '뭘 해도 마음에 안 들어 하는 선생님이 있었나요?'
    ),
  },
  year: PAST_ADULT.year,
  time: {
    join: b('Did you start a hobby you still like?', '지금도 좋아하는 취미를 시작했나요?'),
    clash: b('Did you quit something you had done for years?', '몇 년 하던 걸 그만뒀나요?'),
    rub: b('Did you start something and stop halfway?', '시작했다가 중간에 그만둔 게 있었나요?'),
  },
}

/** The same six links in other words, so two people under one animal do not read the same first screen. */
export const YEAR_SEAT_MORE: typeof YEAR_SEAT = {
  join: {
    how: b(
      '{year} is {anAnimal} year, and that is the partner of your {seat}.',
      '{year}년은 {animal}의 해인데, 내 {seat}의 짝이 바로 {animal:이에요}.'
    ),
    reads: b(
      'Old books read that as a year in which people come to you.',
      '옛 책은 사람이 먼저 다가오는 해로 읽어요.'
    ),
    together: b(
      'Old books read that as a year in which you two agree quickly.',
      '옛 책은 둘의 마음이 금방 맞는 해로 읽어요.'
    ),
  },
  half: {
    how: b(
      '{year} is {anAnimal} year. The {animal} and your {seat} are in the same group of three.',
      '{year}년은 {animal}의 해예요. {animal:과} 내 {seat:은} 잘 맞는 세 동물에 같이 들어요.'
    ),
    reads: b(
      'Old books read that as help from people you know.',
      '옛 책은 아는 사람들이 도와주는 해로 읽어요.'
    ),
    together: b(
      'Old books read that as a good year to build something together.',
      '옛 책은 둘이 같이 뭔가를 만들기 좋은 해로 읽어요.'
    ),
  },
  clash: {
    how: b(
      '{year} is {anAnimal} year, and the {animal} stands right across from the {seat}.',
      '{year}년은 {animal}의 해이고, {animal:은} {seat}의 맞은편에 있어요.'
    ),
    reads: b(
      'Old books read that as a meeting nobody planned.',
      '옛 책은 아무도 계획하지 않은 만남으로 읽어요.'
    ),
    together: b(
      'Old books read that as a year in which plans for two change fast.',
      '옛 책은 둘의 계획이 빨리 바뀌는 해로 읽어요.'
    ),
  },
  rub: {
    how: b(
      "{year} is {anAnimal} year, and the {animal} and the {seat} don't get along well.",
      '{year}년은 {animal}의 해인데, {animal:과} {seat:은} 사이가 썩 좋지 않아요.'
    ),
    reads: b(
      "Old books read that as a slow start, so don't decide after one evening.",
      '옛 책은 시작이 느린 해로 읽어요. 첫날만 보고 정하지 말고 한 번 더 만나 보세요.'
    ),
    together: b(
      'Old books read that as talking past each other: one word, two meanings.',
      '옛 책은 말이 엇갈리는 해로 읽어요. 한마디를 둘이 다르게 들어요.'
    ),
  },
  same: {
    how: b(
      '{year} is {anAnimal} year as well, so your own animal is back.',
      '{year}년도 {animal}의 해라, 내 동물이 돌아온 해예요.'
    ),
    reads: b(
      'Old books read that as a repeat: a type of person you already know.',
      '옛 책은 되풀이로 읽어요. 이미 아는 유형의 사람을 또 만나요.'
    ),
    together: b(
      'Old books read that as a repeat: a talk you have had before.',
      '옛 책은 되풀이로 읽어요. 전에 했던 얘기를 또 하게 돼요.'
    ),
  },
  apart: {
    how: b(
      '{year} is {anAnimal} year, and the {animal} likes your {seat}, but it takes the {middle} to bring them together, and your chart has none.',
      '{year}년은 {animal}의 해이고 내 {seat:과} 친한데, 둘을 이어 줄 {middle:이} 내 사주에 없어요.'
    ),
    reads: b(
      'Old books call that a weak tie, so somebody has to bring you two together.',
      '옛 책은 약한 사이로 봐요. 그래서 누가 이어 주면 좋아요.'
    ),
    together: b(
      'Old books call that a weak tie, so friends around the two of you help.',
      '옛 책은 약한 사이로 봐요. 그래서 둘 곁의 친구들이 도움이 돼요.'
    ),
  },
  none: {
    how: b(
      '{year} is {anAnimal} year, and the {animal} has nothing to do with the {seat}.',
      '{year}년은 {animal}의 해인데, 내 {seat:과} 아무 상관이 없어요.'
    ),
    reads: b('So look at the dates, not at the year.', '그러니 해 말고 날짜를 보세요.'),
    together: b('So look at the months, not at the year.', '그러니 해 말고 달을 보세요.'),
  },
}
