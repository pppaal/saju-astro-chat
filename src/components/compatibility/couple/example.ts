/** The example on the form page: a piece of a report about two made-up people, Ethan and Maya. */
import type {
  ArgumentTurn,
  Bi,
  CouplePersonView,
  Line,
  WeekRow,
} from '@/lib/compatibility/coupleReport/types'

export const EXAMPLE: {
  people: [CouplePersonView, CouplePersonView]
  pairName: Bi
  lead: Line
  week: WeekRow
  turn: ArgumentTurn
} = {
  people: [
    {
      name: 'Ethan',
      label: { en: 'Ethan', ko: '이선 님' },
      picture: 'flower',
      pictureName: { en: 'The Flower', ko: '꽃' },
    },
    {
      name: 'Maya',
      label: { en: 'Maya', ko: '마야 님' },
      picture: 'mountain',
      pictureName: { en: 'The Mountain', ko: '산' },
    },
  ],
  pairName: { en: 'The Flower and the Mountain', ko: '꽃과 산' },
  lead: {
    id: 'example.lead',
    text: {
      en: 'Ethan has a type, and it’s Maya.',
      ko: '이선 님에게는 취향이 있어요. 마야 님이에요.',
    },
    why: {
      text: {
        en: 'Why: Maya’s Sun lines up with Ethan’s Venus, the planet of attraction.',
        ko: '근거: 마야 님의 태양이 이선 님의 금성(끌리는 마음을 보는 별)과 좋은 각도로 이어져요.',
      },
      from: 'sky',
      ours: false,
    },
  },
  week: {
    id: 'example.week',
    topic: 'decides',
    title: { en: 'Who decides', ko: '누가 정하나' },
    text: {
      en: 'Maya looks like the one in charge. Then Friday comes and you’re at the restaurant Ethan mentioned on Monday.',
      ko: '겉으로는 마야 님이 정하는 것 같아요. 그런데 금요일이 되면 이선 님이 월요일에 말한 그 식당에 가 있어요.',
    },
    why: {
      text: {
        en: 'Why: Ethan’s day letter is wood, Maya’s is earth. In saju wood holds earth.',
        ko: '근거: 이선 님의 날 글자는 나무, 마야 님의 날 글자는 흙이에요. 사주에서는 나무가 흙을 붙잡아요.',
      },
      from: 'saju',
      ours: false,
    },
  },
  turn: {
    speaker: 1,
    says: { en: 'It’s fine.', ko: '괜찮아.' },
    hears: { en: 'Guess what you did.', ko: '뭘 잘못했는지 맞혀 봐.' },
  },
}
