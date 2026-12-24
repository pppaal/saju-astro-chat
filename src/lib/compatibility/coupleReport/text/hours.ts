/**
 * Best hours by the animal of the birth day, two hours each. Our own rule. This row and the hour to
 * talk are the only places of the report where a clock time stands, so that no two lines disagree.
 */
import type { Animal } from '../facts/letters'
import type { Row } from './fill'

export interface Hours {
  /** "7 to 9 am" */
  when: Row
  lines: readonly [Row, Row]
  /** For the animals of the night: nobody under 18 is told to be up at one. */
  young?: Row
  /** When only one of the two is under 18: that one, and the adult next to them. */
  child?: Row
  adult?: Row
  /** Both were born on a day of this animal. */
  both: Row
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
    ],
    young: [
      '{N} has the best ideas right after “lights out.”',
      '{N}의 제일 좋은 생각은 불 끄고 나서 나와요.',
    ],
    both: [
      'You both come alive at eleven at night. Nobody says, “It’s late.”',
      '둘 다 밤 열한 시에 살아나요. 아무도 “늦었다”고 안 해요.',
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
      'At one in the morning you’re both still fixing something that could wait.',
      '새벽 한 시에 둘 다 내일 해도 될 걸 고치고 있어요.',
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
      'You’re both up before the alarm. Nobody has to whisper.',
      '둘 다 알람보다 먼저 일어나요. 소곤거릴 필요가 없어요.',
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
    ],
    both: [
      'At six in the morning you two are the only ones texting.',
      '아침 여섯 시에 메시지를 주고받는 건 두 분뿐이에요.',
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
    ],
    both: [
      'By eight you’ve both been out already. Other people’s Saturday starts at lunch.',
      '여덟 시면 둘 다 벌써 밖에 다녀왔어요. 남들 토요일은 점심때 시작되는데요.',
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
    ],
    both: [
      'Neither of you is open for questions before nine, so neither of you asks.',
      '둘 다 아홉 시 전에는 질문을 안 받아요. 그래서 둘 다 안 물어요.',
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
    ],
    both: [
      'You both call at noon, and both have lunch in one hand.',
      '둘 다 정오에 전화해요. 둘 다 한 손에 점심을 들고요.',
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
    ],
    adult: [
      '{N} gets the good ideas at two in the afternoon, right after lunch.',
      '{N}의 좋은 생각은 점심 먹고 난 오후 두 시에 나와요.',
    ],
    both: [
      'At two you’re both lying down, and that’s where the good idea comes from.',
      '두 시에는 둘 다 누워 있어요. 좋은 생각은 거기서 나와요.',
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
    ],
    both: [
      'Nothing happens until three. By five you two have done a day’s work.',
      '세 시까지는 아무 일도 없어요. 다섯 시면 두 분이 하루치 일을 끝내 놨고요.',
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
    ],
    both: [
      'At six you both want the day wrapped up. Dinner is on time, every time.',
      '여섯 시면 둘 다 하루를 마무리하고 싶어요. 저녁은 늘 제때예요.',
    ],
  },
  dog: {
    when: ['7 to 9 pm', '저녁 7~9시'],
    lines: [
      ['{N} wakes up after dinner.', '{N}은 저녁을 먹어야 깨어나요.'],
      ['By eight {N} has plans again.', '저녁 여덟 시면 {N}에게 다시 계획이 생겨요.'],
    ],
    both: [
      'You both wake up after dinner. By eight you’re in the car getting fries.',
      '둘 다 저녁을 먹어야 깨어나요. 여덟 시면 감자튀김을 사러 차에 타 있어요.',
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
    ],
    adult: [
      'At ten at night {N} remembers the one thing nobody put on the list.',
      '밤 열 시면 {N}은 아무도 목록에 안 적은 그 하나를 떠올려요.',
    ],
    both: [
      'The real conversation starts at ten, and neither of you looks at the clock.',
      '진짜 얘기는 열 시에 시작돼요. 시계는 둘 다 안 봐요.',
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

/** When to talk instead, by the full hour from 8 am to 10 pm. */
export const TALK: Readonly<Record<number, TalkScene>> = {
  8: {
    any: [
      'Not last thing at night. At eight in the morning, before the phones wake up.',
      '잠들기 직전에는 하지 마세요. 아침 여덟 시, 휴대폰이 울리기 전에요.',
    ],
  },
  9: {
    any: [
      'Not at midnight. Saturday at nine, once the coffee is poured.',
      '밤 열두 시에는 하지 마세요. 토요일 아침 아홉 시, 커피부터 따라 놓고요.',
    ],
    young: [
      'Not at midnight. Saturday at nine, once breakfast is on the table.',
      '밤 열두 시에는 하지 마세요. 토요일 아침 아홉 시, 아침밥부터 차려 놓고요.',
    ],
  },
  10: {
    any: [
      'Not in the heat of it. Saturday at ten, after the second coffee.',
      '한창 다툴 때는 하지 마세요. 토요일 아침 열 시, 커피를 두 잔째 마신 뒤에요.',
    ],
    young: [
      'Not in the heat of it. Saturday at ten, after the pancakes.',
      '한창 다툴 때는 하지 마세요. 토요일 아침 열 시, 팬케이크를 먹은 뒤에요.',
    ],
  },
  11: {
    any: [
      'Not over text. At eleven, on the way to lunch.',
      '문자로 하지 마세요. 열한 시, 점심 먹으러 가는 길에요.',
    ],
  },
  12: {
    any: [
      'Not in a hurry. At noon, on a bench with a sandwich.',
      '급하게 하지 마세요. 정오에, 벤치에서 샌드위치를 먹으면서요.',
    ],
  },
  13: {
    any: [
      'Not in front of everybody. At one, on a walk after lunch.',
      '다들 보는 데서는 하지 마세요. 한 시, 점심 먹고 걸으면서요.',
    ],
  },
  14: {
    any: [
      'Not while one of you is busy. At two, side by side on the front steps.',
      '한 사람이 바쁠 때는 하지 마세요. 두 시, 현관 계단에 나란히 앉아서요.',
    ],
  },
  15: {
    any: [
      'Not at the door. At three, with something sweet between you.',
      '문 앞에 선 채로는 하지 마세요. 세 시, 달콤한 걸 사이에 두고요.',
    ],
  },
  16: {
    any: [
      'Not by text. At four, when the day has slowed down.',
      '문자로 하지 마세요. 네 시, 하루가 느려질 때요.',
    ],
  },
  17: {
    any: [
      'Not on the phone. Sunday at five, on a walk around the block.',
      '전화로 하지 마세요. 일요일 다섯 시, 동네 한 바퀴를 걸으면서요.',
    ],
  },
  18: {
    any: [
      'Not while somebody is hungry. At six, once the food is on the table.',
      '배고플 때는 하지 마세요. 여섯 시, 음식을 차려 놓고요.',
    ],
  },
  19: {
    any: [
      'Not with the TV on. At seven, when the dishes are done.',
      '텔레비전을 켜 둔 채로는 하지 마세요. 일곱 시, 설거지를 끝내고요.',
    ],
  },
  20: {
    any: [
      'Not in the group chat. Around eight, in the car.',
      '단체 대화방에서는 하지 마세요. 여덟 시쯤, 차 안에서요.',
    ],
    young: [
      'Not in the group chat. On a call, around eight.',
      '단체 대화방에서는 하지 마세요. 여덟 시쯤, 통화로요.',
    ],
  },
  21: {
    any: [
      'Not in a row of texts. At nine, over tea, face to face.',
      '문자 여러 통으로 하지 마세요. 아홉 시, 차를 앞에 두고 마주 앉아서요.',
    ],
    young: [
      'Not in the group chat. On a call, around nine.',
      '단체 대화방에서는 하지 마세요. 아홉 시쯤, 통화로요.',
    ],
  },
  22: {
    any: [
      'Not from another room. At ten, phones away, one lamp on.',
      '다른 방에서 소리쳐 묻지 마세요. 열 시, 휴대폰은 치우고 등 하나만 켜고요.',
    ],
    friends: [
      'Not in the group chat. At ten, on the phone.',
      '단체 대화방에서는 하지 마세요. 열 시, 전화로요.',
    ],
  },
}
