import type { SiteLocale } from '@/components/site/links'
import type { ShareKind } from '@/lib/share/shareUtm'

/** What a link can hold. A couple's result has a view of its own, CoupleView. */
export type SharedKind = Exclude<ShareKind, 'compatibility'>

interface KindWords {
  /** Under the title: what this is, and that it is about somebody else. */
  lead: string
  /** The way to the same thing about yourself. */
  own: { title: string; text: string; button: string; note: string }
}

interface SharedWords {
  kinds: Record<SharedKind, KindWords>
  what: string
  month: { compared: string; curve: string }
  day: { score: (n: number) => string; curve: string; here: string }
  life: {
    curve: string
    birth: string
    age: (n: number) => string
    high: (age: number | null) => string
    now: string
    type: string
    says: string
  }
  type: { agree: string; differ: string; saju: string; stars: string; both: string }
  tarot: { title: string; reversed: string }
}

export const SHARED_WORDS: Record<SiteLocale, SharedWords> = {
  en: {
    kinds: {
      calendar: {
        lead: 'Someone shared their month with you. It’s worked out from their birth date, so yours can look quite different.',
        own: {
          title: 'What does your month look like?',
          text: 'Put in your birth date and see your good days and your take-it-easy days this month, each with its reason.',
          button: 'See your own month free',
          note: 'No sign-in needed.',
        },
      },
      day: {
        lead: 'Someone shared one of their days with you. It’s worked out from their birth date, so the same day can be different for you.',
        own: {
          title: 'What about your days?',
          text: 'Put in your birth date and see your good days and your take-it-easy days this month on a calendar.',
          button: 'See your own days free',
          note: 'No sign-in needed.',
        },
      },
      life: {
        lead: 'Someone shared their life curve with you. It’s drawn from their birth date, from birth to old age.',
        own: {
          title: 'What does your curve look like?',
          text: 'Put in your birth date and see where your own life runs high, where it runs low and when it turns next.',
          button: 'See your life curve free',
          note: 'No sign-in needed.',
        },
      },
      report: {
        lead: 'Someone shared their type with you. It’s read from their birth date, by Korean saju and by Western astrology.',
        own: {
          title: 'What’s your type?',
          text: 'Put in your birth date and read what saju and Western astrology each say about you, side by side.',
          button: 'See your own type free',
          note: 'No sign-in needed.',
        },
      },
      tarot: {
        lead: 'Someone shared a tarot reading with you. The “you” in it is the person who drew the cards.',
        own: {
          title: 'Want a card of your own?',
          text: 'Draw today’s card and read what it says for you.',
          button: 'Pull your own card',
          note: 'Free, and no sign-in needed.',
        },
      },
    },
    what: 'What is DestinyPal?',
    month: {
      compared:
        'Each day is compared with the other days of the same month, not with other people.',
      curve: 'A line for the month, high on the good days and low on the slow ones.',
    },
    day: {
      score: (n) => `${n} out of 100`,
      curve: 'A line for the month, high on the good days and low on the slow ones.',
      here: 'This day',
    },
    life: {
      curve: 'A line from birth to old age, high in the good stretches and low in the hard ones.',
      birth: 'Birth',
      age: (n) => `Age ${n}`,
      high: (age) => (age === null ? 'Highest' : `Highest around ${age}`),
      now: 'Now',
      type: 'Life type',
      says: 'What it says',
    },
    type: {
      agree: 'Both agree on',
      differ: 'They differ on',
      saju: 'Saju says',
      stars: 'The stars say',
      both: 'Both are true.',
    },
    tarot: { title: 'A tarot reading, shared with you', reversed: 'upside down' },
  },
  ko: {
    kinds: {
      calendar: {
        lead: '누군가가 자기 한 달을 보내 줬어요. 그 사람의 생년월일로 본 거라, 내 달력은 꽤 다를 수 있어요.',
        own: {
          title: '내 한 달은 어떨까요?',
          text: '생년월일을 넣으면 이달의 좋은 날과 쉬어 갈 날을 이유와 함께 볼 수 있어요.',
          button: '내 달력도 무료로 보기',
          note: '로그인은 필요 없어요.',
        },
      },
      day: {
        lead: '누군가가 자기 하루를 보내 줬어요. 그 사람의 생년월일로 본 날이라, 같은 날도 나에게는 다를 수 있어요.',
        own: {
          title: '내 날들은 어떨까요?',
          text: '생년월일을 넣으면 이달의 좋은 날과 쉬어 갈 날을 달력에서 볼 수 있어요.',
          button: '내 날들도 무료로 보기',
          note: '로그인은 필요 없어요.',
        },
      },
      life: {
        lead: '누군가가 자기 인생 곡선을 보내 줬어요. 그 사람의 생년월일로 태어난 때부터 노년까지 그린 곡선이에요.',
        own: {
          title: '내 곡선은 어떤 모양일까요?',
          text: '생년월일을 넣으면 내 인생이 언제 높고 언제 낮은지, 다음 전환점은 언제인지 볼 수 있어요.',
          button: '내 인생 곡선도 무료로 보기',
          note: '로그인은 필요 없어요.',
        },
      },
      report: {
        lead: '누군가가 자기 유형을 보내 줬어요. 그 사람의 생년월일을 사주와 서양 점성술로 읽은 결과예요.',
        own: {
          title: '나는 어떤 유형일까요?',
          text: '생년월일을 넣으면 사주와 서양 점성술이 나를 각각 뭐라고 하는지 나란히 볼 수 있어요.',
          button: '내 유형도 무료로 보기',
          note: '로그인은 필요 없어요.',
        },
      },
      tarot: {
        lead: '누군가가 타로 리딩을 보내 줬어요. 글이 말을 거는 상대는 카드를 뽑은 사람이에요.',
        own: {
          title: '내 카드도 한 장 뽑아 볼까요?',
          text: '오늘의 카드를 뽑고 나에게 무슨 말을 하는지 읽어 보세요.',
          button: '나도 카드 뽑아보기',
          note: '무료이고 로그인은 필요 없어요.',
        },
      },
    },
    what: 'DestinyPal이 뭐예요?',
    month: {
      compared: '하루하루를 다른 사람이 아니라 같은 달의 다른 날과 비교한 표시예요.',
      curve: '한 달을 그린 선이에요. 좋은 날은 높고 쉬어 갈 날은 낮아요.',
    },
    day: {
      score: (n) => `100점 만점에 ${n}점`,
      curve: '한 달을 그린 선이에요. 좋은 날은 높고 쉬어 갈 날은 낮아요.',
      here: '이날',
    },
    life: {
      curve: '태어난 때부터 노년까지 그린 선이에요. 좋은 시기는 높고 힘든 시기는 낮아요.',
      birth: '태어난 때',
      age: (n) => `${n}세`,
      high: (age) => (age === null ? '가장 높은 때' : `${age}세 무렵이 가장 높아요`),
      now: '지금',
      type: '인생 유형',
      says: '풀이',
    },
    type: {
      agree: '둘이 같은 말',
      differ: '둘이 다른 말',
      saju: '사주',
      stars: '별자리',
      both: '둘 다 맞아요.',
    },
    tarot: { title: '함께 보는 타로 리딩', reversed: '거꾸로' },
  },
}
