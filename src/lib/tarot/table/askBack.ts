// src/lib/tarot/table/askBack.ts
//
// 카드를 섞기 전에 리더가 되묻는 질문 하나. 답은 짧은 보기 넷, 직접 쓰기, 건너뛰기.
// 질문에 이미 답이 들어 있으면("헤어졌어요") 그걸 다시 묻지 않고 다른 것을 묻는다.
//
// 요청에는 id 만 실린다(문장은 서버가 이 표에서 찾는다). 직접 쓴 답만 글자가 가고, 질문과 똑같이
// 위기 확인과 정리를 거친다. id 는 저장된 요청에도 남으므로 한 번 내보낸 값은 바꾸지 않는다.

import { isAwaiting, isHeavy, isLeaving, isLooking, isTwoWay, kindOf } from './topic'
import {
  LIMITS,
  type AskAnswer,
  type AskBack,
  type AskOption,
  type Pair,
  type TableLang,
} from './types'

type OptionRow = readonly [id: string, en: string, ko: string, ackEn: string, ackKo: string]

const ask = (id: string, en: string, ko: string, rows: readonly OptionRow[]): AskBack => ({
  id,
  question: { en, ko },
  options: rows.map(
    ([optionId, labelEn, labelKo, ackEn, ackKo]): AskOption => ({
      id: optionId,
      label: { en: labelEn, ko: labelKo },
      ack: { en: ackEn, ko: ackKo },
    })
  ),
})

const TORN: OptionRow = [
  'torn',
  'I’m torn',
  '정말 반반이에요',
  'Torn is honest. Mix until it feels like enough.',
  '반반이라는 것도 솔직한 답이에요. 됐다 싶을 때까지 섞으세요.',
]
const SCARED: OptionRow = [
  'scared',
  'I know. I’m just scared',
  '답은 아는데 겁나요',
  'That’s an answer too. Take your time with these.',
  '그것도 답이에요. 천천히 하세요.',
]

const LIST = [
  ask(
    'stayOrGo.lean',
    'If nobody else had a say, which way would you lean?',
    '아무도 뭐라고 안 한다면, 어느 쪽으로 기울어요?',
    [
      [
        'stay',
        'I’d stay',
        '남을래요',
        'You’d stay. Keep that in mind while you mix.',
        '남는 쪽이군요. 그 마음을 두고 섞어 보세요.',
      ],
      [
        'go',
        'I’d go',
        '떠날래요',
        'You’d go. Keep that in mind while you mix.',
        '떠나는 쪽이군요. 그 마음을 두고 섞어 보세요.',
      ],
      TORN,
      SCARED,
    ]
  ),
  ask(
    'choice.lean',
    'If nobody else had a say, which way would you lean?',
    '아무도 뭐라고 안 한다면, 어느 쪽으로 기울어요?',
    [
      [
        'do',
        'I’d go for it',
        '해 볼래요',
        'You’d go for it. Keep that in mind while you mix.',
        '해 보는 쪽이군요. 그 마음을 두고 섞어 보세요.',
      ],
      [
        'leave',
        'I’d leave it',
        '그냥 둘래요',
        'You’d leave it. Keep that in mind while you mix.',
        '그냥 두는 쪽이군요. 그 마음을 두고 섞어 보세요.',
      ],
      TORN,
      SCARED,
    ]
  ),
  ask('love.stand', 'Where do things stand between you two?', '두 분은 지금 어떤 사이예요?', [
    [
      'together',
      'We’re together',
      '사귀는 중이에요',
      'Together. Keep them in mind while you mix.',
      '사귀는 중이군요. 그분을 떠올리면서 섞어 보세요.',
    ],
    [
      'talking',
      'We’re talking',
      '알아 가는 중이에요',
      'Still finding out, then. Take your time.',
      '아직 알아 가는 중이군요. 천천히 하세요.',
    ],
    [
      'broke_up',
      'We broke up',
      '헤어졌어요',
      'Then go gently. There’s no hurry here.',
      '그렇군요. 살살 하세요. 서두를 것 없어요.',
    ],
    [
      'crush',
      'They don’t know yet',
      '그 사람은 아직 몰라요',
      'So it’s been just yours. Thank you for telling me.',
      '혼자만 알고 있었군요. 말해 줘서 고마워요.',
    ],
  ]),
  ask(
    'love.want',
    'If it were only up to you, what would you want from them?',
    '내 마음대로 된다면, 그 사람에게 뭘 바라요?',
    [
      [
        'them',
        'Them, honestly',
        '솔직히, 그 사람이요',
        'Thank you for being straight with me. Take your time.',
        '솔직하게 말해 줘서 고마워요. 천천히 하세요.',
      ],
      [
        'answer',
        'Just an answer',
        '대답만이라도요',
        'Just an answer. Keep that in mind while you mix.',
        '대답 하나군요. 그걸 두고 섞어 보세요.',
      ],
      TORN,
      [
        'sad',
        'I know. I’m just sad',
        '답은 아는데 슬퍼요',
        'Then go gently. There’s no hurry here.',
        '그럼 살살 하세요. 서두를 것 없어요.',
      ],
    ]
  ),
  ask('love.someone', 'Is there someone in the picture?', '지금 마음에 있는 사람이 있어요?', [
    [
      'together',
      'Yes, we’re together',
      '네, 사귀는 중이에요',
      'Together. Keep them in mind while you mix.',
      '사귀는 중이군요. 그분을 떠올리면서 섞어 보세요.',
    ],
    [
      'early',
      'Sort of. It’s early',
      '있긴 한데 아직 초반이에요',
      'Early days, then. Take your time.',
      '아직 초반이군요. 천천히 하세요.',
    ],
    [
      'past',
      'Someone from before',
      '예전 그 사람이요',
      'Then go gently. There’s no hurry here.',
      '그렇군요. 살살 하세요. 서두를 것 없어요.',
    ],
    [
      'nobody',
      'No one yet',
      '아직 없어요',
      'No one yet. Keep the question in mind while you mix.',
      '아직이군요. 질문만 마음에 두고 섞어 보세요.',
    ],
  ]),
  ask('single.hard', 'What’s been the hard part so far?', '지금까지 뭐가 제일 어려웠어요?', [
    [
      'meeting',
      'Meeting anyone at all',
      '만날 기회가 없어요',
      'That’s tiring in its own way. Take your time.',
      '그것도 은근히 지치죠. 천천히 하세요.',
    ],
    [
      'trust',
      'Trusting someone again',
      '다시 믿는 거요',
      'That makes sense. Go at your own speed.',
      '그럴 만해요. 편한 속도로 하세요.',
    ],
    [
      'fades',
      'It always fizzles out',
      '늘 흐지부지돼요',
      'I hear you. Keep that in mind while you mix.',
      '그랬군요. 그걸 두고 섞어 보세요.',
    ],
    [
      'unsure',
      'Not sure I even want to',
      '하고 싶은지도 모르겠어요',
      'That’s allowed. Let’s see what comes up.',
      '그래도 괜찮아요. 뭐가 나오는지 봐요.',
    ],
  ]),
  ask('work.now', 'What’s going on at work right now?', '일 쪽은 지금 어떤 상황이에요?', [
    [
      'waiting',
      'Waiting to hear back',
      '결과를 기다려요',
      'Waiting is its own kind of tired. Take your time.',
      '기다리는 것도 지치는 일이에요. 천천히 하세요.',
    ],
    [
      'person',
      'Trouble with someone',
      '사람 때문에 힘들어요',
      'So it has a face. Keep that in mind while you mix.',
      '사람 문제군요. 그걸 두고 섞어 보세요.',
    ],
    [
      'stuck',
      'Feeling stuck',
      '제자리 같아요',
      'Stuck. I’ll look for where it gives a little.',
      '제자리 같군요. 어디가 조금 풀리는지 볼게요.',
    ],
    [
      'between',
      'Between jobs',
      '쉬는 중이에요',
      'Then there’s no rush at this table.',
      '그럼 이 자리에서는 서두를 것 없어요.',
    ],
  ]),
  ask(
    'money.first',
    'When it feels tight, what’s the first thing you think of?',
    '빠듯하다 싶을 때 제일 먼저 뭐가 떠올라요?',
    [
      [
        'bills',
        'The next bill',
        '다음에 낼 돈',
        'The next bill. Keep it in mind while you mix.',
        '다음에 낼 돈이군요. 그걸 두고 섞어 보세요.',
      ],
      [
        'no',
        'Saying no to things again',
        '또 못 한다고 말하는 거',
        'Saying no again. I hear you.',
        '또 참아야 한다는 거군요. 알겠어요.',
      ],
      [
        'others',
        'Who else needs it from me',
        '나한테 기대는 사람들',
        'So it isn’t only yours. I’ll look for that.',
        '나 혼자만의 돈이 아니군요. 그 부분을 볼게요.',
      ],
      [
        'scared',
        'I’m scared to look',
        '들여다보기 겁나요',
        'Then we’ll look together. Take your time.',
        '그럼 같이 봐요. 천천히 하세요.',
      ],
    ]
  ),
  ask('money.about', 'What’s the money question mostly about?', '돈 고민은 어느 쪽에 가까워요?', [
    [
      'bills',
      'Getting through the month',
      '이번 달 생활비',
      'This month, then. Keep it in mind while you mix.',
      '이번 달이군요. 그걸 두고 섞어 보세요.',
    ],
    [
      'big',
      'A big purchase',
      '큰 지출',
      'A big one. Take your time with it.',
      '큰 결정이군요. 천천히 하세요.',
    ],
    [
      'debt',
      'Debt',
      '빚',
      'Thank you for saying it. We’ll go slowly.',
      '말해 줘서 고마워요. 천천히 볼게요.',
    ],
    [
      'close',
      'Money with someone close',
      '가까운 사람과의 돈 문제',
      'So there’s a person in it. I’ll look for that.',
      '사람이 걸려 있군요. 그 부분을 볼게요.',
    ],
  ]),
  ask('outcome.feel', 'How are you feeling about it, honestly?', '솔직히 지금 마음은 어때요?', [
    [
      'ready',
      'Ready',
      '준비됐어요',
      'Good. Keep that in mind while you mix.',
      '좋아요. 그 마음을 두고 섞어 보세요.',
    ],
    [
      'nervous',
      'Nervous',
      '떨려요',
      'That means it matters. Take your time.',
      '그만큼 중요한 일이라는 거죠. 천천히 하세요.',
    ],
    [
      'tired',
      'Tired of waiting',
      '기다리다 지쳤어요',
      'Waiting is its own kind of tired. Go slowly here.',
      '기다리는 것도 지치는 일이에요. 여기서는 천천히 해요.',
    ],
    [
      'know',
      'I think I already know',
      '이미 알 것 같아요',
      'Then let’s see if the cards agree with you.',
      '그럼 카드도 같은 생각인지 볼까요?',
    ],
  ]),
  // 떠난 사람 · 많이 아픈 사람 이야기. 카드가 답을 안다고 말하지 않는다.
  ask(
    'heavy.part',
    'I’m sorry. What’s the heaviest part right now?',
    '많이 힘들겠어요. 지금 뭐가 제일 무거워요?',
    [
      [
        'missing',
        'Missing them',
        '보고 싶은 마음이요',
        'Of course. There’s no hurry here.',
        '그럼요. 서두를 것 없어요.',
      ],
      [
        'enough',
        'Whether I did enough',
        '내가 할 만큼 했는지',
        'That’s a hard one to carry. Take your time.',
        '혼자 묻기엔 무거운 말이에요. 천천히 하세요.',
      ],
      [
        'next',
        'Not knowing what’s next',
        '앞으로 어떻게 될지',
        'Not knowing is heavy too. Go slowly here.',
        '모른다는 것도 무거워요. 여기서는 천천히 해요.',
      ],
      [
        'alone',
        'Carrying it alone',
        '혼자 감당하는 거',
        'Thank you for telling me. Go as slowly as you like.',
        '말해 줘서 고마워요. 편한 만큼 천천히 하세요.',
      ],
    ]
  ),
  // 검사나 결과를 기다리는 사람. 누가 떠난 것이 아니므로 위의 물음을 쓰지 않는다.
  ask(
    'waiting.part',
    'That’s a hard wait. What’s the heaviest part right now?',
    '기다리는 게 쉽지 않겠어요. 지금 뭐가 제일 무거워요?',
    [
      [
        'unknown',
        'Not knowing',
        '아직 모른다는 거요',
        'Not knowing is heavy too. Go slowly here.',
        '모른다는 것도 무거워요. 여기서는 천천히 해요.',
      ],
      [
        'brave',
        'Acting like I’m fine',
        '괜찮은 척하는 거요',
        'You don’t have to do that here. Take your time.',
        '여기서는 안 그래도 돼요. 천천히 하세요.',
      ],
      [
        'alone',
        'Carrying it alone',
        '혼자 감당하는 거요',
        'Thank you for telling me. Go as slowly as you like.',
        '말해 줘서 고마워요. 편한 만큼 천천히 하세요.',
      ],
    ]
  ),
  ask('open.today', 'What’s today been like?', '오늘은 어떤 하루였어요?', [
    [
      'lot',
      'A lot',
      '정신없었어요',
      'A lot. Then go slowly here.',
      '정신없었군요. 그럼 여기서는 천천히 해요.',
    ],
    [
      'fine',
      'Nothing’s wrong, exactly',
      '딱히 문제는 없는데요',
      'Nothing’s wrong, exactly. I know that one.',
      '딱히 문제는 없는데… 그 마음 알아요.',
    ],
    [
      'wait',
      'I’m waiting on something',
      '뭔가를 기다려요',
      'Waiting is its own kind of tired. Take your time.',
      '기다리는 것도 지치는 일이에요. 천천히 하세요.',
    ],
    [
      'strong',
      'Tired of being the strong one',
      '늘 버티는 역할에 지쳤어요',
      'Then you don’t have to be, for five minutes.',
      '그럼 5분만이라도 안 그래도 돼요.',
    ],
  ]),
] as const

const BY_ID = new Map<string, AskBack>(LIST.map((a) => [a.id, a]))

/** 건너뛰기와 직접 쓰기는 어느 질문에서나 같다. */
export const SKIP_LABEL: Pair = { en: 'Skip, let the cards go first', ko: '그냥 뽑을게요' }
export const SKIP_ACK: Pair = {
  en: 'That’s fine. Just keep the question in mind.',
  ko: '괜찮아요. 질문만 마음에 두세요.',
}
export const OWN_LABEL: Pair = { en: 'Or say it your way', ko: '직접 말해도 돼요' }
export const OWN_ACK: Pair = {
  en: 'Thank you for telling me. I’ll look for that.',
  ko: '말해 줘서 고마워요. 그 부분을 볼게요.',
}

/** 두 사람이 어떤 사이인지 질문에 이미 나와 있는가. */
const TOLD_STANDING =
  /\b(my ex|exes|broke up|break ?up|broken up|back together|come back|came back|get(?:ting)? over|divorced?|separated|boyfriend|girlfriend|husband|wife|spouse|fianc[eé]+|partner|married|marriage|crush|left me|leav(?:e|ing) (?:him|her|me)|we(?:[’']re| are|[’']ve been| have been) (?:together|dating|talking|seeing))\b|헤어[지졌진]|전남친|전여친|이혼|남자 ?친구|여자 ?친구|남친|여친|남편|아내|와이프|짝사랑|사귀|재회|돌아올/i
const FEELS_TIGHT =
  /\b(tight|short|broke|stretched|never enough|always worr\w*|stress\w*|anxious|why)\b|빠듯|모자라|부족|쪼들|왜/i

function askIdFor(question: string): (typeof LIST)[number]['id'] {
  if (isHeavy(question)) return isAwaiting(question) ? 'waiting.part' : 'heavy.part'
  const lean = isLeaving(question) ? 'stayOrGo.lean' : 'choice.lean'
  switch (kindOf(question)) {
    case 'stayOrGo':
      return 'stayOrGo.lean'
    case 'choice':
      return lean
    case 'love':
      if (!TOLD_STANDING.test(question)) return 'love.stand'
      return isTwoWay(question) ? lean : 'love.want'
    case 'single':
      return isLooking(question) ? 'single.hard' : 'love.someone'
    case 'work':
      return 'work.now'
    case 'money':
      return FEELS_TIGHT.test(question) ? 'money.first' : 'money.about'
    case 'outcome':
      return 'outcome.feel'
    default:
      return 'open.today'
  }
}

export const askBackFor = (question: string): AskBack => BY_ID.get(askIdFor(question)) as AskBack

export function askBackById(id: string): AskBack | null {
  return BY_ID.get(id) ?? null
}

export const allAskBacks: readonly AskBack[] = LIST

/** 고른 답 뒤에 리더가 하는 말. */
export function ackFor(answer: AskAnswer | null): Pair {
  if (!answer || answer.kind === 'skip') return SKIP_ACK
  if (answer.kind === 'own') return OWN_ACK
  return askBackById(answer.askId)?.options.find((o) => o.id === answer.optionId)?.ack ?? SKIP_ACK
}

/** 프롬프트에 넣을 물음과 답. 건너뛰었거나 모르는 id 면 null. 직접 쓴 글은 정리하기 전 그대로다. */
export function toldInWords(
  answer: AskAnswer | null,
  lang: TableLang
): { readonly asked: string; readonly told: string } | null {
  if (!answer || answer.kind === 'skip') return null
  const back = askBackById(answer.askId)
  if (!back) return null
  const told =
    answer.kind === 'own'
      ? answer.text.trim().slice(0, LIMITS.context)
      : back.options.find((o) => o.id === answer.optionId)?.label[lang]
  return told ? { asked: back.question[lang], told } : null
}
