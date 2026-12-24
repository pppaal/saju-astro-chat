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
        en: 'In saju every birth day has one of ten pictures. Paula’s is the Mountain, Sam’s is the Steel. How two of them meet is an old rule.',
        ko: '사주에서 태어난 날은 열 가지 그림 가운데 하나예요. 폴라 님은 산, 샘 님은 쇠예요. 두 그림이 어떻게 만나는지는 오래된 규칙이에요.',
      },
    },
  },
  inShort: {
    pull: {
      id: 'short.pull.one.1',
      title: {
        en: 'The pull: one of you flirts better',
        ko: '끌림: 한 사람이 더 잘 꼬셔요',
      },
      text: {
        en: 'Sam says, “Nice jacket,” and Paula beams all day. Paula says it, and Sam looks for a stain.',
        ko: '샘 님이 “그 옷 예쁘다” 하면 폴라 님은 하루 종일 웃어요. 폴라 님이 그러면 샘 님은 뭐 묻었나 봐요.',
      },
      why: {
        text: {
          en: 'Why: what Paula likes (Venus) fits how Sam flirts (Mars), but not the other way round.',
          ko: '근거: 폴라 님이 끌리는 것(금성)과 샘 님이 다가가는 방식(화성)이 잘 맞아요. 반대쪽은 아니고요.',
        },
        from: 'sky',
        ours: false,
        how: {
          en: 'Venus is in Capricorn for Paula and in Leo for Sam. Mars is in Scorpio for Paula and in Taurus for Sam. Fire and air signs get along, and so do earth and water signs.',
          ko: '금성은 폴라 님 쪽이 염소자리, 샘 님 쪽이 사자자리예요. 화성은 폴라 님 쪽이 전갈자리, 샘 님 쪽이 황소자리예요. 불과 공기, 흙과 물의 별자리는 서로 잘 맞아요.',
        },
      },
    },
    easy: {
      id: 'short.easy.days.feeds.2',
      title: {
        en: 'Easy: looking after each other',
        ko: '쉬운 것: 챙기기',
      },
      text: {
        en: 'Paula holds the umbrella. Sam is the dry one.',
        ko: '우산은 폴라 님이 들어요. 안 젖는 건 샘 님이고요.',
      },
      why: {
        text: {
          en: 'Why: your two birth days again, as in the headline.',
          ko: '근거: 제목에서 본 두 분의 태어난 날이 여기서도 이유예요.',
        },
        from: 'saju',
        ours: false,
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
      why: {
        text: {
          en: 'Why: Paula’s Mercury, the planet of messages, is in Sagittarius, Sam’s in Virgo. Fire signs say it right away, earth signs take one thing at a time.',
          ko: '근거: 연락의 별 수성이 폴라 님은 사수자리, 샘 님은 처녀자리에 있어요. 불의 별자리는 바로 말하고, 흙의 별자리는 하나씩 말해요.',
        },
        from: 'sky',
        ours: false,
      },
    },
  },
  turn: {
    speaker: 1,
    says: {
      en: 'I’m not changing my mind.',
      ko: '난 생각 안 바꿔.',
    },
    hears: {
      en: 'Your feelings don’t change it.',
      ko: '네 기분이 어떻든 안 바뀌어.',
    },
  },
}
