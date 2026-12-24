/**
 * Best hours by the animal of the birth day, two hours each. Our own rule. This row and the hour to
 * talk are the only places of the report where a clock time stands, so that no two lines disagree.
 */
import type { Animal } from '../facts/letters'
import type { Row } from './fill'

export interface Hours {
  /** "7 to 9 am" */
  when: Row
  lines: readonly Row[]
  /** For the animals of the night: nobody under 18 is told to be up at one. */
  young?: Row
  /** When only one of the two is under 18: that one, and the adult next to them. */
  child?: Row
  adult?: Row
  /** Both were born on a day of this animal. */
  both: readonly Row[]
  bothYoung?: Row
}

export const HOURS: Readonly<Record<Animal, Hours>> = {
  rat: {
    when: ['11 pm to 1 am', '밤 11시~새벽 1시'],
    lines: [
      ['At eleven at night {N} starts on the closet.', '밤 열한 시에 {N}은 옷장 정리를 시작해요.'],
      [
        '{N} has the best ideas after eleven at night, usually with the fridge open.',
        '{N}의 제일 좋은 생각은 밤 열한 시가 넘어서 나와요. 주로 냉장고 문을 열어 놓고요.',
      ],
      [
        'At midnight {N} is still saying, “One more episode.”',
        '자정에도 {N}은 “한 편만 더” 하고 있어요.',
      ],
      [
        'Around midnight {N} orders something online. By morning {N} has forgotten what.',
        '자정쯤 {N}은 인터넷으로 뭘 주문해요. 아침이면 뭘 시켰는지 잊어버리고요.',
      ],
      [
        'At eleven at night {N} asks a question that takes an hour.',
        '밤 열한 시에 {N}은 한 시간짜리 질문을 해요.',
      ],
    ],
    young: [
      '{N} has the best ideas right after “lights out.”',
      '{N}의 제일 좋은 생각은 불 끄고 나서 나와요.',
    ],
    both: [
      [
        'You both come alive at eleven at night. Nobody says, “It’s late.”',
        '둘 다 밤 열한 시에 살아나요. 아무도 “늦었다”고 안 해요.',
      ],
      [
        'At midnight you both have a snack in one hand and a new idea in the other.',
        '자정이면 둘 다 한 손엔 간식, 한 손엔 새 계획을 들고 있어요.',
      ],
      ['After eleven at night you both start a movie.', '밤 열한 시가 넘으면 둘 다 영화를 틀어요.'],
    ],
    bothYoung: [
      'You both have your best ideas right after “lights out.”',
      '둘 다 불 끄고 나서 제일 좋은 생각이 나와요.',
    ],
  },
  ox: {
    when: ['1 to 3 am', '새벽 1~3시'],
    lines: [
      [
        '{N} is still up at one with a snack and a project.',
        '새벽 한 시에도 {N}은 간식을 옆에 두고 뭔가를 만들고 있어요.',
      ],
      [
        'At one in the morning {N} is still fixing something that could wait.',
        '새벽 한 시에도 {N}은 내일 해도 될 걸 고치고 있어요.',
      ],
      [
        'At two in the morning {N} is reading up on something nobody asked about.',
        '새벽 두 시에 {N}은 아무도 안 물어본 걸 찾아 읽고 있어요.',
      ],
      [
        'At two in the morning {N} is on the last chapter. An hour ago it was the last chapter, too.',
        '새벽 두 시에 {N}은 마지막 장을 읽고 있어요. 한 시간 전에도 마지막 장이었고요.',
      ],
      [
        'At one in the morning {N} makes toast and a list.',
        '새벽 한 시에 {N}은 토스트를 구우면서 목록을 써요.',
      ],
    ],
    young: [
      '{N} is the last one asleep at every sleepover.',
      '다 같이 자는 날이면 {N}이 제일 늦게 잠들어요.',
    ],
    child: [
      '{N} needs to hear “lights out” three times.',
      '{N}에게는 “불 끄자”는 말을 세 번 해야 해요.',
    ],
    both: [
      [
        'At one in the morning you’re both still fixing something that could wait.',
        '새벽 한 시에 둘 다 내일 해도 될 걸 고치고 있어요.',
      ],
      [
        'At two in the morning you’re both awake, and both sure the other one is asleep.',
        '새벽 두 시에 둘 다 깨어 있어요. 서로 상대는 자는 줄 알고요.',
      ],
      [
        'You could call each other at one in the morning, and you’d both pick up.',
        '새벽 한 시에 서로 전화해도 돼요. 둘 다 받을 테니까요.',
      ],
    ],
    bothYoung: [
      'You’re the last two awake at every sleepover.',
      '다 같이 자는 날이면 둘이 제일 늦게까지 깨어 있어요.',
    ],
  },
  tiger: {
    when: ['3 to 5 am', '새벽 3~5시'],
    lines: [
      [
        '{N} is up before the alarm, and everybody hears it.',
        '{N}은 알람보다 먼저 일어나요. 다들 그 소리를 들어요.',
      ],
      [
        '{N} is dressed by four, just because the day is nice and empty.',
        '{N}은 새벽 네 시면 옷을 다 입고 있어요. 하루가 텅 비어 있는 게 좋대요.',
      ],
      [
        'By five {N} has had breakfast and a whole idea.',
        '새벽 다섯 시면 {N}은 아침도 먹었고 생각도 하나 끝냈어요.',
      ],
      [
        'By five {N} has been for a walk and come back with bread.',
        '새벽 다섯 시면 {N}은 산책하고 빵까지 사 왔어요.',
      ],
      [
        'At four {N} makes coffee. The neighbors know the sound.',
        '새벽 네 시에 {N}은 커피를 내려요. 이웃들도 그 소리를 알고요.',
      ],
    ],
    young: [
      '{N} is the first one up at every sleepover.',
      '다 같이 자는 날이면 {N}이 제일 먼저 일어나요.',
    ],
    child: [
      '{N} is up before anybody has made breakfast.',
      '{N}은 아직 아무도 아침을 안 차렸을 때 일어나 있어요.',
    ],
    both: [
      [
        'You’re both up before the alarm. Nobody has to whisper.',
        '둘 다 알람보다 먼저 일어나요. 소곤거릴 필요가 없어요.',
      ],
      [
        'Breakfast at five? Neither of you would be late.',
        '새벽 다섯 시에 아침을 먹자고 해도, 둘 다 안 늦어요.',
      ],
      [
        'By five you’ve both packed the car. The rest of the street is asleep.',
        '새벽 다섯 시면 둘 다 짐을 다 실었어요. 온 동네가 자고 있고요.',
      ],
    ],
    bothYoung: [
      'You’re the first two up at every sleepover.',
      '다 같이 자는 날이면 둘이 제일 먼저 일어나요.',
    ],
  },
  rabbit: {
    when: ['5 to 7 am', '아침 5~7시'],
    lines: [
      [
        'By six {N} is the only one up, and likes it that way.',
        '여섯 시에 깨어 있는 건 {N}뿐이고, {N}은 그게 좋대요.',
      ],
      [
        '{N} has the kitchen alone at six, and that’s the best part of the day.',
        '여섯 시의 부엌은 {N} 차지예요. 하루 중에 제일 좋은 시간이래요.',
      ],
      [
        'By seven {N} has had breakfast twice and told nobody.',
        '일곱 시면 {N}은 아침을 두 번 먹었어요. 아무한테도 말은 안 했고요.',
      ],
      [
        'At six {N} waters the plants and talks to nobody.',
        '여섯 시에 {N}은 화분에 물을 줘요. 아무하고도 말은 안 하고요.',
      ],
      [
        '{N} finishes the crossword at six, before anybody can help.',
        '{N}은 여섯 시에 낱말 퍼즐을 다 풀어요. 누가 도와주기 전에요.',
      ],
    ],
    both: [
      [
        'At six in the morning you two are the only ones texting.',
        '아침 여섯 시에 메시지를 주고받는 건 두 분뿐이에요.',
      ],
      [
        'By seven you’ve both had breakfast, and neither of you needed an alarm.',
        '일곱 시면 둘 다 아침을 먹었어요. 알람은 아무도 안 썼고요.',
      ],
      [
        'At six you both open a window, just to hear nothing.',
        '여섯 시에 둘 다 창문을 열어요. 조용한 걸 들으려고요.',
      ],
    ],
  },
  dragon: {
    when: ['7 to 9 am', '아침 7~9시'],
    lines: [
      [
        'By eight {N} is back from two errands.',
        '아침 여덟 시면 {N}은 볼일 두 개를 끝내고 들어와요.',
      ],
      [
        '{N} does at eight what others do after lunch.',
        '남들이 점심 먹고 하는 일을 {N}은 아침 여덟 시에 해요.',
      ],
      [
        'Save the hard question for eight in the morning. {N} is ready.',
        '어려운 질문은 아침 여덟 시에 하세요. {N}은 벌써 준비가 돼 있어요.',
      ],
      [
        'By nine {N} has the whole day planned, and {O}’s, too.',
        '아홉 시면 {N}은 자기 하루도, {O}의 하루도 다 짜 놨어요.',
      ],
      [
        'At eight {N} is first in line at the bakery.',
        '아침 여덟 시, 빵집 줄 맨 앞에 {N}이 있어요.',
      ],
    ],
    both: [
      [
        'By eight you’ve both been out already. Other people’s Saturday starts at lunch.',
        '여덟 시면 둘 다 벌써 밖에 다녀왔어요. 남들 토요일은 점심때 시작되는데요.',
      ],
      [
        'By eight you both have a list for the day. Not the same one.',
        '여덟 시면 둘 다 할 일 목록이 있어요. 서로 다른 목록이요.',
      ],
      [
        'At eight you’re both first in line at the bakery.',
        '여덟 시면 빵집 줄 맨 앞에 두 분이 있어요.',
      ],
    ],
  },
  snake: {
    when: ['9 to 11 am', '아침 9~11시'],
    lines: [
      ['{N} isn’t open for questions until nine.', '{N}은 아홉 시 전에는 질문을 안 받아요.'],
      [
        'Ask {N} at ten and it’s a yes. Ask at seven and it’s a look.',
        '열 시에 부탁하면 {N}은 좋다고 해요. 일곱 시에 부탁하면 눈빛만 돌아와요.',
      ],
      ['The real {N} shows up around ten.', '진짜 {N}은 아침 열 시쯤 나타나요.'],
      [
        'Before nine {N} nods. After ten {N} answers.',
        '아홉 시 전에 {N}은 고개만 끄덕여요. 열 시가 넘어야 대답해요.',
      ],
      [
        'At ten {N} looks up and knows exactly what to do.',
        '열 시가 되면 {N}은 고개를 들고, 뭘 할지 딱 알아요.',
      ],
    ],
    both: [
      [
        'Neither of you is open for questions before nine, so neither of you asks.',
        '둘 다 아홉 시 전에는 질문을 안 받아요. 그래서 둘 다 안 물어요.',
      ],
      [
        'Until ten you two can sit at one table and not say a word.',
        '열 시까지는 한 식탁에 앉아서 둘 다 한마디도 안 해요.',
      ],
      [
        'Around ten you both wake up for real, usually in the middle of a sentence.',
        '열 시쯤 둘 다 진짜로 깨요. 보통 말하다 말고요.',
      ],
    ],
  },
  horse: {
    when: ['11 am to 1 pm', '낮 11시~오후 1시'],
    lines: [
      [
        '{N} is loudest at noon, with lunch in one hand.',
        '{N}은 한 손에 점심을 든 정오에 목소리가 제일 커요.',
      ],
      [
        'At noon {N} is on three things at once and happy about it.',
        '정오의 {N}은 세 가지를 한꺼번에 하면서 신나 있어요.',
      ],
      [
        'Right before lunch {N} can talk anybody into anything.',
        '점심 직전의 {N}은 누구든 설득할 수 있어요.',
      ],
      [
        'Around noon {N} invites three more people to lunch.',
        '정오쯤 {N}은 점심에 세 사람을 더 불러요.',
      ],
      [
        'At noon {N} tells a story and needs both hands for it.',
        '정오의 {N}은 두 손을 다 써 가며 얘기해요.',
      ],
    ],
    both: [
      [
        'You both call at noon, and both have lunch in one hand.',
        '둘 다 정오에 전화해요. 둘 다 한 손에 점심을 들고요.',
      ],
      [
        'At noon you both start talking, and lunch gets cold.',
        '정오가 되면 둘 다 말이 터져요. 점심은 식어 가고요.',
      ],
      [
        'Right before lunch you’re both sure you could run a marathon.',
        '점심 직전에는 둘 다 마라톤도 뛸 수 있을 것 같아요.',
      ],
    ],
  },
  goat: {
    when: ['1 to 3 pm', '오후 1~3시'],
    lines: [
      [
        '{N} gets the good ideas at two, lying down.',
        '{N}의 좋은 생각은 두 시쯤 누워 있을 때 나와요.',
      ],
      [
        'At two {N} is on the couch, and that’s where the plan comes from.',
        '두 시에 {N}은 소파에 누워 있어요. 계획은 거기서 나와요.',
      ],
      [
        'Around two {N} says the smartest thing of the day, mostly to the ceiling.',
        '두 시쯤 {N}은 그날 제일 똑똑한 말을 해요. 주로 천장에 대고요.',
      ],
      [
        'At two {N} closes both eyes and solves the thing from this morning.',
        '두 시에 {N}은 눈을 감고, 아침에 안 풀리던 걸 풀어요.',
      ],
      [
        'At two {N} stares out the window, and that counts as work.',
        '두 시에 {N}은 창밖을 봐요. 그것도 일하는 거예요.',
      ],
    ],
    adult: [
      '{N} gets the good ideas at two in the afternoon, right after lunch.',
      '{N}의 좋은 생각은 점심 먹고 난 오후 두 시에 나와요.',
    ],
    both: [
      [
        'At two you’re both lying down, and that’s where the good idea comes from.',
        '두 시에는 둘 다 누워 있어요. 좋은 생각은 거기서 나와요.',
      ],
      [
        'Don’t call you two at two. You’re both thinking, with your eyes closed.',
        '두 시에는 두 분께 전화하면 안 돼요. 둘 다 눈을 감고 생각하는 중이거든요.',
      ],
      [
        'At two you both slow down, and that’s when the jokes get good.',
        '두 시가 되면 둘 다 느려져요. 농담은 그때가 제일 재밌고요.',
      ],
    ],
  },
  monkey: {
    when: ['3 to 5 pm', '오후 3~5시'],
    lines: [
      [
        '{N} does a day’s work between three and five.',
        '{N}은 세 시에서 다섯 시 사이에 하루치 일을 해요.',
      ],
      [
        'Nothing moves until three. Then {N} does all of it.',
        '세 시까지는 아무 일도 안 일어나요. 그다음에 {N}이 다 해요.',
      ],
      [
        'Around four {N} finds a quicker way to do everything.',
        '네 시쯤 {N}은 뭐든 더 빨리하는 방법이 떠올라요.',
      ],
      [
        'At three {N} says, “Give me an hour.” At four it’s done.',
        '세 시에 {N}은 “한 시간만 줘” 해요. 네 시면 다 돼 있고요.',
      ],
      [
        'By five {N} has fixed it with a spoon and a paper clip.',
        '다섯 시면 {N}은 숟가락이랑 클립으로 그걸 고쳐 놨어요.',
      ],
    ],
    both: [
      [
        'Nothing happens until three. By five you two have done a day’s work.',
        '세 시까지는 아무 일도 없어요. 다섯 시면 두 분이 하루치 일을 끝내 놨고요.',
      ],
      ['At four you both find the same shortcut.', '네 시쯤 둘 다 같은 지름길을 찾아내요.'],
      [
        'Give you two a box of parts at three. By five it’s a shelf.',
        '세 시에 부품 상자를 드리면, 다섯 시에는 선반이 돼 있어요.',
      ],
    ],
  },
  rooster: {
    when: ['5 to 7 pm', '저녁 5~7시'],
    lines: [
      [
        'At six {N} wants the day wrapped up and the table set.',
        '여섯 시면 {N}은 하루를 마무리하고 상을 차리고 싶어 해요.',
      ],
      [
        'By six {N} has a list of what got done and what didn’t.',
        '여섯 시면 {N}의 손에는 한 일과 못 한 일 목록이 있어요.',
      ],
      [
        'Around six {N} walks in and sees right away what’s out of place.',
        '여섯 시쯤 {N}은 들어서자마자 뭐가 제자리에 없는지 봐요.',
      ],
      [
        'At six {N} closes everything that’s still open, windows and drawers included.',
        '여섯 시에 {N}은 열려 있는 걸 다 닫아요. 창문도, 서랍도요.',
      ],
      [
        'At half past six {N} holds up a sock and asks whose it is.',
        '여섯 시 반이면 {N}은 양말 한 짝을 들고 누구 거냐고 물어요.',
      ],
    ],
    both: [
      [
        'At six you both start putting things back where they go.',
        '여섯 시면 둘 다 물건을 제자리에 갖다 놓기 시작해요.',
      ],
      [
        'At six you both look at the clock, then at each other. Dinner.',
        '여섯 시면 둘 다 시계를 봐요. 그다음엔 서로를 봐요. 저녁 먹을 시간이거든요.',
      ],
      [
        'By seven you’ve both crossed off the last thing on the list.',
        '일곱 시면 둘 다 목록의 마지막 줄을 그어요.',
      ],
    ],
  },
  dog: {
    when: ['7 to 9 pm', '저녁 7~9시'],
    lines: [
      ['{N} wakes up after dinner.', '{N}은 저녁을 먹어야 깨어나요.'],
      ['By eight {N} has plans again.', '저녁 여덟 시면 {N}에게 다시 계획이 생겨요.'],
      [
        'The funny stories come out around eight, and they’re all from {N}.',
        '재밌는 얘기는 저녁 여덟 시쯤 나와요. 전부 {N} 입에서요.',
      ],
      [
        'At eight {N} remembers a place that’s still open.',
        '저녁 여덟 시에 {N}은 아직 문 연 집을 떠올려요.',
      ],
      [
        'After dinner {N} asks what everybody really thinks.',
        '저녁을 먹고 나면 {N}은 다들 진짜로 어떻게 생각하냐고 물어요.',
      ],
    ],
    both: [
      [
        'You both wake up after dinner. By eight you’re in the car getting fries.',
        '둘 다 저녁을 먹어야 깨어나요. 여덟 시면 감자튀김을 사러 차에 타 있어요.',
      ],
      [
        'At eight you both say, “I’m not tired at all.”',
        '저녁 여덟 시에 둘 다 “하나도 안 피곤해” 해요.',
      ],
      [
        'After dinner you two are just getting started. The rest of the table is yawning.',
        '저녁을 먹고 나면 두 분은 이제 시작이에요. 나머지는 하품하고 있고요.',
      ],
    ],
    bothYoung: [
      'You both wake up after dinner. By eight you’re sharing fries.',
      '둘 다 저녁을 먹어야 깨어나요. 여덟 시면 감자튀김을 나눠 먹고 있어요.',
    ],
  },
  pig: {
    when: ['9 to 11 pm', '밤 9~11시'],
    lines: [
      [
        'At ten {N} opens the fridge and starts the real conversation.',
        '열 시에 {N}은 냉장고를 열고 진짜 얘기를 시작해요.',
      ],
      [
        '{N} says the important thing at ten, with a hand on the door.',
        '{N}은 중요한 말을 열 시에 해요. 문손잡이를 잡은 채로요.',
      ],
      [
        'Around ten {N} is hungry again and has a question about life.',
        '밤 열 시쯤 {N}은 다시 배가 고프고, 인생에 대해 물어볼 게 있어요.',
      ],
      [
        'At ten {N} says, “I’m going to bed,” and stays another hour.',
        '밤 열 시에 {N}은 “나 잔다” 하고 한 시간을 더 있어요.',
      ],
      [
        'At nine {N} starts baking something, for no reason at all.',
        '밤 아홉 시에 {N}은 아무 이유 없이 뭔가를 구워요.',
      ],
    ],
    adult: [
      'At ten at night {N} remembers the one thing nobody put on the list.',
      '밤 열 시면 {N}은 아무도 목록에 안 적은 그 하나를 떠올려요.',
    ],
    both: [
      [
        'The real conversation starts at ten, and neither of you looks at the clock.',
        '진짜 얘기는 열 시에 시작돼요. 시계는 둘 다 안 봐요.',
      ],
      [
        'At ten you’re both hungry again, and you both know there’s cake.',
        '밤 열 시면 둘 다 다시 배가 고파요. 케이크가 남은 것도 둘 다 알고요.',
      ],
      [
        'Around ten you both say, “One more thing,” and there are five.',
        '밤 열 시쯤 둘 다 “하나만 더” 해요. 사실은 다섯 개고요.',
      ],
    ],
  },
}

/** The early one of two, when the late one is only waking up. */
export const ASLEEP: Readonly<Record<'home' | 'apart' | 'young', readonly Row[]>> = {
  home: [['{N} was asleep by the second episode.', '{N}은 두 번째 회가 끝나기 전에 잠들었고요.']],
  apart: [
    ['{N} stopped answering an hour ago.', '{N}은 한 시간 전부터 답이 없고요.'],
    ['{N} is asleep with the phone still in one hand.', '{N}은 휴대폰을 손에 쥔 채로 잠들었고요.'],
  ],
  /** One of the two is under 18. */
  young: [['{N} has been asleep for an hour.', '{N}은 한 시간 전에 잠들었고요.']],
}

export const HOURS_TITLE: Readonly<Record<'morning' | 'evening' | 'any', Row>> = {
  morning: ['Your mornings', '두 분의 아침'],
  evening: ['Your evenings', '두 분의 저녁'],
  any: ['Your best hours', '제일 좋은 시간'],
}

export interface TalkScene {
  any: Row
  friends?: Row
  young?: Row
}

/** When to talk instead, by the full hour from 8 am to 10 pm. The first and the last come most. */
export const TALK: Readonly<Record<number, readonly TalkScene[]>> = {
  8: [
    {
      any: [
        'Not last thing at night. At eight in the morning, before the phones wake up.',
        '잠들기 직전에는 하지 마세요. 아침 여덟 시, 휴대폰이 울리기 전에요.',
      ],
    },
    {
      any: [
        'Not while you’re both tired. At eight in the morning, with the window open.',
        '둘 다 지쳤을 때는 하지 마세요. 아침 여덟 시, 창문을 열어 놓고요.',
      ],
    },
    {
      any: [
        'Not over text. At eight, on a walk before the day starts.',
        '문자로 하지 마세요. 아침 여덟 시, 하루를 시작하기 전에 걸으면서요.',
      ],
    },
    {
      any: [
        'Not with the radio on. At eight in the morning, over toast.',
        '라디오를 켜 둔 채로는 하지 마세요. 아침 여덟 시, 토스트를 먹으면서요.',
      ],
    },
    {
      any: [
        'Not with one arm in a coat. At eight, both with a warm cup in hand.',
        '외투에 팔을 끼우면서 하지 마세요. 아침 여덟 시, 둘 다 따뜻한 컵을 들고요.',
      ],
    },
    {
      any: [
        'Not through a closed door. At eight in the morning, over eggs.',
        '닫힌 문 너머로 하지 마세요. 아침 여덟 시, 달걀을 먹으면서요.',
      ],
    },
  ],
  9: [
    {
      any: [
        'Not at midnight. Saturday at nine, once the coffee is poured.',
        '밤 열두 시에는 하지 마세요. 토요일 아침 아홉 시, 커피부터 따라 놓고요.',
      ],
      young: [
        'Not at midnight. Saturday at nine, once breakfast is on the table.',
        '밤 열두 시에는 하지 마세요. 토요일 아침 아홉 시, 아침밥부터 차려 놓고요.',
      ],
    },
    {
      any: [
        'Not when one of you is leaving. At nine in the morning, both sitting down.',
        '한 사람이 나가려고 할 때는 하지 마세요. 아침 아홉 시, 둘 다 앉아서요.',
      ],
    },
  ],
  10: [
    {
      any: [
        'Not in the heat of it. Saturday at ten, after the second coffee.',
        '한창 다툴 때는 하지 마세요. 토요일 아침 열 시, 커피를 두 잔째 마신 뒤에요.',
      ],
      young: [
        'Not in the heat of it. Saturday at ten, after the pancakes.',
        '한창 다툴 때는 하지 마세요. 토요일 아침 열 시, 팬케이크를 먹은 뒤에요.',
      ],
    },
    {
      any: [
        'Not by voice memo. At ten in the morning, on the way to get bagels.',
        '음성 메시지로 하지 마세요. 아침 열 시, 베이글 사러 가는 길에요.',
      ],
    },
  ],
  11: [
    {
      any: [
        'Not over text. At eleven, on the way to lunch.',
        '문자로 하지 마세요. 열한 시, 점심 먹으러 가는 길에요.',
      ],
    },
    {
      any: [
        'Not in the hallway. Sunday at eleven, after a late breakfast.',
        '복도에 서서 하지 마세요. 일요일 열한 시, 늦은 아침을 먹고 나서요.',
      ],
    },
  ],
  12: [
    {
      any: [
        'Not in a hurry. At noon, on a bench with a sandwich.',
        '급하게 하지 마세요. 정오에, 벤치에서 샌드위치를 먹으면서요.',
      ],
    },
    {
      any: [
        'Not with one eye on the phone. At noon, over a bowl of soup.',
        '휴대폰을 보면서는 하지 마세요. 정오에, 국물 있는 걸 먹으면서요.',
      ],
    },
  ],
  13: [
    {
      any: [
        'Not in front of everybody. At one, on a walk after lunch.',
        '다들 보는 데서는 하지 마세요. 한 시, 점심 먹고 걸으면서요.',
      ],
    },
    {
      any: [
        'Not in the store. At one, once the bags are put away.',
        '가게 안에서는 하지 마세요. 한 시, 장 본 걸 다 넣어 놓고요.',
      ],
    },
  ],
  14: [
    {
      any: [
        'Not while one of you is busy. At two, side by side on the front steps.',
        '한 사람이 바쁠 때는 하지 마세요. 두 시, 현관 계단에 나란히 앉아서요.',
      ],
    },
    {
      any: [
        'Not during the game. At two, on the way to get ice cream.',
        '경기 보는 중에는 하지 마세요. 두 시, 아이스크림 사러 가는 길에요.',
      ],
    },
  ],
  15: [
    {
      any: [
        'Not at the door. At three, with something sweet between you.',
        '문 앞에 선 채로는 하지 마세요. 세 시, 달콤한 걸 사이에 두고요.',
      ],
    },
    {
      any: [
        'Not with other people in the room. At three, on a park bench.',
        '옆에 다른 사람이 있을 때는 하지 마세요. 세 시, 공원 벤치에서요.',
      ],
    },
  ],
  16: [
    {
      any: [
        'Not by text. At four, when the day has slowed down.',
        '문자로 하지 마세요. 네 시, 하루가 느려질 때요.',
      ],
    },
    {
      any: [
        'Not in traffic. At four, over a cold lemonade.',
        '막히는 차 안에서는 하지 마세요. 네 시, 시원한 레모네이드를 마시면서요.',
      ],
    },
  ],
  17: [
    {
      any: [
        'Not on the phone. Sunday at five, on a walk around the block.',
        '전화로 하지 마세요. 일요일 다섯 시, 동네 한 바퀴를 걸으면서요.',
      ],
    },
    {
      any: [
        'Not the minute somebody walks in. At five, once the shoes are off.',
        '들어오자마자는 하지 마세요. 다섯 시, 신발부터 벗고요.',
      ],
    },
  ],
  18: [
    {
      any: [
        'Not while somebody is hungry. At six, once the food is on the table.',
        '배고플 때는 하지 마세요. 여섯 시, 음식을 차려 놓고요.',
      ],
    },
    {
      any: [
        'Not in front of company. At six, while you cook together.',
        '손님 앞에서는 하지 마세요. 여섯 시, 같이 요리하면서요.',
      ],
    },
  ],
  19: [
    {
      any: [
        'Not with the TV on. At seven, when the dishes are done.',
        '텔레비전을 켜 둔 채로는 하지 마세요. 일곱 시, 설거지를 끝내고요.',
      ],
    },
    {
      any: [
        'Not with a phone in your hand. At seven, on a walk after dinner.',
        '휴대폰을 든 채로는 하지 마세요. 일곱 시, 저녁 먹고 걸으면서요.',
      ],
    },
  ],
  20: [
    {
      any: [
        'Not in the group chat. Around eight, in the car.',
        '단체 대화방에서는 하지 마세요. 여덟 시쯤, 차 안에서요.',
      ],
      young: [
        'Not in the group chat. On a call, around eight.',
        '단체 대화방에서는 하지 마세요. 여덟 시쯤, 통화로요.',
      ],
    },
    {
      any: [
        'Not while the show is on. At eight, once it’s over.',
        '드라마 보는 중에는 하지 마세요. 여덟 시, 끝나고 나서요.',
      ],
    },
  ],
  21: [
    {
      any: [
        'Not in a row of texts. At nine, over tea, face to face.',
        '문자 여러 통으로 하지 마세요. 아홉 시, 차를 앞에 두고 마주 앉아서요.',
      ],
      young: [
        'Not in the group chat. On a call, around nine.',
        '단체 대화방에서는 하지 마세요. 아홉 시쯤, 통화로요.',
      ],
    },
    {
      any: [
        'Not with your coats on. At nine, with two mugs on the table.',
        '외투를 입은 채로는 하지 마세요. 아홉 시, 컵 두 개를 놓고요.',
      ],
      young: [
        'Not in a hurry. On a call, around nine.',
        '급하게 하지 마세요. 아홉 시쯤, 통화로요.',
      ],
    },
  ],
  22: [
    {
      any: [
        'Not from another room. At ten, phones away, one lamp on.',
        '다른 방에서 소리쳐 묻지 마세요. 열 시, 휴대폰은 치우고 등 하나만 켜고요.',
      ],
      friends: [
        'Not in the group chat. At ten, on the phone.',
        '단체 대화방에서는 하지 마세요. 열 시, 전화로요.',
      ],
    },
    {
      any: [
        'Not in bed. At ten, at the kitchen table.',
        '침대에서는 하지 마세요. 열 시, 식탁에 앉아서요.',
      ],
      friends: ['Not by text. On a call, around ten.', '문자로 하지 마세요. 열 시쯤, 통화로요.'],
    },
    {
      any: [
        'Not in the parking lot. At ten, at home, with the TV off.',
        '주차장에서 하지 마세요. 밤 열 시, 집에서 텔레비전을 끄고요.',
      ],
      friends: [
        'Not at the table with everybody. At ten, on the phone.',
        '다 같이 있는 자리에서는 하지 마세요. 밤 열 시, 전화로요.',
      ],
    },
    {
      any: [
        'Not with your shoes on. At ten, in pajamas. Nobody wins in pajamas.',
        '신발 신은 채로 하지 마세요. 밤 열 시, 잠옷을 입고요. 잠옷 입고 이기는 사람은 없어요.',
      ],
      friends: [
        'Not in a voice memo. At ten, on a call, in pajamas.',
        '음성 메시지로 하지 마세요. 밤 열 시, 잠옷 입고 통화로요.',
      ],
    },
    {
      any: [
        'Not while the water’s running. At ten, over the last piece of cake.',
        '물을 틀어 놓고 하지 마세요. 밤 열 시, 마지막 케이크 한 조각을 나눠 먹으면서요.',
      ],
      friends: [
        'Not between two errands. At ten, on a call, feet up.',
        '볼일 사이에 급하게 하지 마세요. 밤 열 시, 발 올리고 통화로요.',
      ],
    },
    {
      any: [
        'Not by email. At ten, on the couch, under one blanket.',
        '메일로 하지 마세요. 밤 열 시, 소파에서 담요 하나를 같이 덮고요.',
      ],
      friends: [
        'Not by email. At ten, on a call, once the day is over.',
        '메일로 하지 마세요. 밤 열 시, 하루가 끝나고 통화로요.',
      ],
    },
  ],
}
