/**
 * The example on the form page: a piece of a finished report about two made-up people. It is word for
 * word what the text machine writes for EXAMPLE_BIRTHDAYS, and a test compares the two. So nobody is
 * shown something here that the report does not do.
 */
import type {
  ArgumentTurn,
  Bi,
  CouplePersonView,
  Line,
  WeekRow,
} from '@/lib/compatibility/coupleReport/types'

export const EXAMPLE_BIRTHDAYS = { ethan: '1991-07-14', maya: '1995-08-25' }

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
    id: 'lead.Sun-Venus.same.0',
    text: {
      en: 'Ethan has a type, and it’s Maya.',
      ko: '이선 님에게는 취향이 있어요. 마야 님이에요.',
    },
    why: {
      text: {
        en: 'Why: Maya’s Sun sits close to Ethan’s Venus, the planet of attraction.',
        ko: '근거: 마야 님의 태양과 이선 님의 금성(끌리는 마음의 별)이 가까이 있어요.',
      },
      from: 'sky',
      ours: false,
      odds: {
        oneIn: 90,
        how: 'counted',
        text: {
          en: 'About 1 in 90 pairs of birthdays.',
          ko: '생일 약 90쌍에 1쌍이에요.',
        },
      },
    },
  },
  week: {
    topic: 'decides',
    title: { en: 'Who decides', ko: '누가 정하나' },
    id: 'week.decides.flower+mountain',
    text: {
      en: 'Maya looks like the one in charge. Then Friday comes and you’re at the restaurant Ethan mentioned on Monday.',
      ko: '겉으로는 마야 님이 정하는 것 같아요. 그런데 금요일이 되면 이선 님이 월요일에 말한 그 식당에 가 있어요.',
    },
    why: {
      text: {
        en: 'Why: in saju Ethan’s birth day is wood and Maya’s is earth. Roots hold the earth. So Ethan quietly steers Maya.',
        ko: '근거: 사주에서 이선 님의 태어난 날은 나무, 마야 님은 흙이에요. 나무뿌리는 흙을 붙잡아요. 그래서 이선 님이 티 안 나게 마야 님을 움직여요.',
      },
      how: {
        en: 'In saju Ethan’s birth day is the Flower and Maya’s is the Mountain. How two days meet is an old rule. The scene is ours.',
        ko: '사주에서 이선 님의 태어난 날은 꽃, 마야 님은 산이에요. 두 날이 어떻게 만나는지는 오래된 규칙이고, 장면은 저희가 썼어요.',
      },
      from: 'saju',
      ours: false,
    },
  },
  turn: {
    speaker: 1,
    says: { en: 'I’m only trying to be fair.', ko: '난 그냥 공평하려는 거야.' },
    hears: { en: 'You’re wrong, but politely.', ko: '네가 틀렸어, 예의 바르게 말하면.' },
  },
}
