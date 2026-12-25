// src/components/tarot/table/nextWords.ts
//
// 다음 카드로 가는 단추. "다음"이라고 쓰는 대신 읽는 사람이 할 만한 말로 적는다. 다음 자리가 무엇인지에
// 따라 다르고(seats.ts 의 id), 모르는 자리면 "다음 카드"다.

import type { Pair, Seat } from '@/lib/tarot/table/types'

const TO_SEAT: Readonly<Record<string, Pair>> = {
  look: { en: 'And if I look?', ko: '움직여 보면요?' },
  leave: { en: 'And if I leave it?', ko: '그냥 두면요?' },
  tips: { en: 'So what tips it?', ko: '그럼 뭐가 결정을 가르나요?' },
  between: { en: 'And what’s between us?', ko: '우리 사이는요?' },
  way: { en: 'And what’s in the way?', ko: '막고 있는 건요?' },
  helps: { en: 'So what helps?', ko: '그럼 뭐가 도움이 돼요?' },
  opens: { en: 'So what opens things up?', ko: '그럼 문을 여는 건요?' },
  behind: { en: 'And what’s behind that?', ko: '그 뒤에는요?' },
  loosens: { en: 'So what loosens it?', ko: '그럼 숨통을 틔우는 건요?' },
  leans: { en: 'So where does it lean?', ko: '그럼 어디로 기울어요?' },
  shifting: { en: 'And what’s shifting?', ko: '달라지고 있는 건요?' },
  hear: { en: 'So what do I need to hear?', ko: '제가 들어야 할 말은요?' },
  under: { en: 'What’s under it?', ko: '그 밑에는요?' },
  canHelp: { en: 'And what can help?', ko: '뭐가 도움이 될까요?' },
  putDown: { en: 'What do I put down?', ko: '뭘 내려놓을까요?' },
  noChange: { en: 'And if nothing changes?', ko: '이대로 가면요?' },
  holdOn: { en: 'What do I hold on to?', ko: '뭘 붙잡고 갈까요?' },
  unsaid: { en: 'What haven’t I said?', ko: '아직 말 못 한 건요?' },
}
const NEXT_CARD: Pair = { en: 'Next card', ko: '다음 카드' }

/** 답은 첫 카드 앞에서 이미 들었다. 남은 것은 할 일이다. */
const WHAT_NOW: Pair = { en: 'So, what do I do now?', ko: '그럼 이제 어떻게 하면 돼요?' }
const ONE_CARD: Pair = { en: 'So, what does that mean?', ko: '그래서, 무슨 뜻이에요?' }
const STAY_OR_LOOK: Pair = { en: 'So, stay or look?', ko: '그래서, 있을까요 움직일까요?' }
const GO_OR_NOT: Pair = { en: 'So, do I go for it?', ko: '그래서, 해 볼까요?' }
const ALL_OF_IT: Pair = { en: 'So, what’s it all saying?', ko: '그래서, 다 합치면요?' }

/** at 번째 카드를 다 읽은 다음의 단추. 마지막 카드면 답으로 가는 말이다. */
export function nextWords(
  seats: readonly Pick<Seat, 'id'>[],
  at: number,
  answeredFirst = false
): Pair {
  const next = seats[at + 1]
  if (next) return TO_SEAT[next.id] ?? NEXT_CARD
  if (answeredFirst) return WHAT_NOW
  if (seats.length === 1) return ONE_CARD
  if (seats[0]?.id === 'stay') return STAY_OR_LOOK
  if (seats[0]?.id === 'go') return GO_OR_NOT
  return ALL_OF_IT
}
