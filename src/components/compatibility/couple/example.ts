/**
 * The example on the form page: how a report reads, for two made-up people. The facts are the real ones
 * for EXAMPLE_BIRTHDAYS, and the sentences are written by hand and stand in no table. So nobody who
 * gets a report finds a line in it that this page has shown before. A test looks after both.
 */
import type {
  ArgumentTurn,
  Bi,
  CouplePersonView,
  InShort,
  Line,
  Why,
} from '@/lib/compatibility/coupleReport/types'

export const EXAMPLE_BIRTHDAYS = { paula: '1987-12-05', sam: '1990-08-23' }

const why = (from: Why['from'], en: string, ko: string): Why => ({
  text: { en, ko },
  from,
  ours: false,
})

export const EXAMPLE: {
  people: [CouplePersonView, CouplePersonView]
  pairName: Bi
  lead: Line
  inShort: InShort
  turn: ArgumentTurn
} = {
  people: [
    {
      name: 'Paula',
      label: { en: 'Paula', ko: '폴라 님' },
      picture: 'mountain',
      pictureName: { en: 'The Mountain', ko: '산' },
    },
    {
      name: 'Sam',
      label: { en: 'Sam', ko: '샘 님' },
      picture: 'steel',
      pictureName: { en: 'The Steel', ko: '쇠' },
    },
  ],
  pairName: { en: 'The Mountain and the Steel', ko: '산과 쇠' },
  lead: {
    id: 'example.lead',
    text: {
      en: 'Sam never brings a jacket. Paula always brings two.',
      ko: '샘 님은 겉옷을 안 챙겨요. 폴라 님은 늘 두 벌 챙기고요.',
    },
    why: why(
      'saju',
      'Why: in saju, Korean birthday reading, Paula was born on an earth day and Sam on a metal day. Earth makes metal, so Paula is the one who gives.',
      '근거: 사주로 보면 폴라 님은 흙의 날, 샘 님은 쇠의 날에 태어났어요. 흙이 쇠를 만드니 폴라 님이 주는 쪽이에요.'
    ),
  },
  inShort: {
    pull: {
      id: 'example.pull',
      title: { en: 'The pull: Sam doesn’t say it, Sam does it', ko: '끌림: 말 대신 행동' },
      text: {
        en: 'Sam fixes the wobbly table before the food comes. Paula stays for dessert.',
        ko: '음식이 나오기 전에 샘 님이 흔들리는 식탁을 고쳐요. 폴라 님은 디저트까지 먹고 가요.',
      },
      why: why(
        'sky',
        'Why: Paula’s Venus (what Paula falls for) is in Capricorn, Sam’s Mars (how Sam makes a move) in Taurus. Two signs that trust what gets done.',
        '근거: 폴라 님의 금성(반하는 포인트)은 염소자리, 샘 님의 화성(다가가는 방식)은 황소자리예요. 둘 다 말보다 해 놓은 걸 믿는 별자리예요.'
      ),
    },
    easy: {
      id: 'example.easy',
      title: { en: 'Easy: carrying things', ko: '쉬운 것: 손발 맞추기' },
      text: {
        en: 'Paula holds the door, Sam lifts the couch. Nobody gave an order.',
        ko: '폴라 님이 문을 잡고, 샘 님이 소파를 들어요. 시킨 사람은 없어요.',
      },
      why: why(
        'saju',
        'Why: Paula was born on a Rat day, Sam on a Monkey day. In the old books those two work well together.',
        '근거: 폴라 님은 쥐의 날, 샘 님은 원숭이의 날에 태어났어요. 옛 책에서 손발이 잘 맞는다는 두 동물이에요.'
      ),
    },
    work: {
      id: 'example.work',
      title: { en: 'Takes work: planning a trip', ko: '노력이 필요한 것: 여행 계획' },
      text: {
        en: 'Paula texts, “Let’s just go somewhere!” Sam sends a packing list.',
        ko: '폴라 님은 “그냥 어디든 가자!” 하고 보내요. 샘 님은 준비물 목록을 보내고요.',
      },
      why: why(
        'sky',
        'Why: Mercury shows how each of you talks. Paula’s is in Sagittarius, which says it first and thinks later. Sam’s is in Virgo, which checks twice.',
        '근거: 말하는 방식은 수성으로 봐요. 폴라 님은 말부터 하고 보는 사수자리, 샘 님은 두 번 확인하는 처녀자리예요.'
      ),
    },
  },
  turn: {
    speaker: 0,
    says: { en: 'So. Anything you want to tell me?', ko: '나한테 할 말 있지?' },
    hears: { en: 'I already know.', ko: '다 알고 있어.' },
  },
}
