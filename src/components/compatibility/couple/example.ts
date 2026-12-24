/**
 * The example on the form page: a piece of a finished report about two made-up people. It is word for
 * word what the text machine writes for EXAMPLE_BIRTHDAYS, and a test compares the two. It has only
 * parts that need two dates and nothing more, so nobody is shown something here that is missing
 * later. (One pair in twenty has no argument without birth times, because Mars changed its sign on one
 * of the two days. Their report says so.)
 */
import type {
  ArgumentTurn,
  Bi,
  CouplePersonView,
  InShort,
  Line,
} from '@/lib/compatibility/coupleReport/types'

export const EXAMPLE_BIRTHDAYS = { paula: '1987-12-05', sam: '1990-08-23' }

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
      label: {
        en: 'Paula',
        ko: '폴라 님',
      },
      picture: 'mountain',
      pictureName: {
        en: 'The Mountain',
        ko: '산',
      },
    },
    {
      name: 'Sam',
      label: {
        en: 'Sam',
        ko: '샘 님',
      },
      picture: 'steel',
      pictureName: {
        en: 'The Steel',
        ko: '쇠',
      },
    },
  ],
  pairName: {
    en: 'The Mountain and the Steel',
    ko: '산과 쇠',
  },
  lead: {
    id: 'lead.decides.mountain+steel',
    text: {
      en: 'Sam orders in ten seconds. Paula says, “Same for me.”',
      ko: '샘 님은 십 초면 주문해요. 폴라 님은 “나도 같은 걸로” 해요.',
    },
    why: {
      text: {
        en: 'Why: in saju, Korean birthday reading, Paula’s birth day is earth and Sam’s is metal. Metal comes out of the earth. So Paula lets Sam go first.',
        ko: '근거: 사주에서 폴라 님의 태어난 날은 흙, 샘 님은 쇠예요. 쇠는 흙에서 나와요. 그래서 폴라 님은 샘 님이 먼저 하게 둬요.',
      },
      from: 'saju',
      ours: false,
      how: {
        en: 'In saju Paula’s birth day is the Mountain and Sam’s is the Steel. How two days meet is an old rule. The scene is ours.',
        ko: '사주에서 폴라 님의 태어난 날은 산, 샘 님은 쇠예요. 두 날이 어떻게 만나는지는 오래된 규칙이고, 장면은 저희가 썼어요.',
      },
    },
  },
  inShort: {
    easy: {
      id: 'short.easy.Mars.earth+water.0',
      title: {
        en: 'Easy: making up',
        ko: '쉬운 것: 화해',
      },
      text: {
        en: 'Sam is still sitting there. Paula comes back with two ice creams.',
        ko: '샘 님은 아직 그 자리에 앉아 있어요. 폴라 님이 아이스크림 두 개를 들고 돌아와요.',
      },
    },
    work: {
      id: 'short.work.Mercury.fire+earth.1',
      title: {
        en: 'Takes work: talking',
        ko: '노력이 필요한 것: 대화',
      },
      text: {
        en: 'Paula says, “It’ll be great.” Sam asks, “When exactly?”',
        ko: '폴라 님은 “진짜 재밌을 거야” 해요. 샘 님은 “정확히 몇 시?” 하고 물어요.',
      },
    },
    why: {
      text: {
        en: 'Why: the planet of temper was in two signs that get along. The planet of messages wasn’t.',
        ko: '근거: 욱하는 마음의 별은 서로 잘 맞는 두 별자리에 있었어요. 연락의 별은 아니었고요.',
      },
      from: 'sky',
      ours: false,
      how: {
        en: 'Temper (Mars): Scorpio, a water sign, for Paula, and Taurus, an earth sign, for Sam. Messages (Mercury): Sagittarius, a fire sign, for Paula, and Virgo, an earth sign, for Sam. Which kinds of signs get along is an old rule. The scenes are ours.',
        ko: '욱하는 마음(화성): 폴라 님은 물의 별자리 전갈자리, 샘 님은 흙의 별자리 황소자리. 연락(수성): 폴라 님은 불의 별자리 사수자리, 샘 님은 흙의 별자리 처녀자리. 어떤 별자리끼리 잘 맞는지는 오래된 규칙이고, 장면은 저희가 썼어요.',
      },
    },
  },
  turn: {
    speaker: 1,
    says: {
      en: 'The answer is still no.',
      ko: '안 된다니까.',
    },
    hears: {
      en: 'Your feelings don’t change it.',
      ko: '네 기분이 어떻든 안 바뀌어.',
    },
  },
}
