import type { SiteLocale } from '@/components/site/links'

interface ReadingWords {
  asked: string
  waiting: { ready: string; laying: string; reading: string }
  backs: { title: string; lead: (cards: number) => string; go: (cards: number) => string }
  signIn: string
  pick: {
    title: (cards: number) => string
    lead: (cards: number) => string
    count: (picked: number, cards: number) => string
    again: string
    row: string
    card: (n: number) => string
    picked: (n: number) => string
  }
  guest: { label: string; signUp: string; other: string }
  problem: Record<'credits' | 'signIn', { title: string; text: string; go: string }> & {
    other: string
    again: string
    back: string
  }
  results: {
    title: string
    reversed: string
    upright: string
    card: (n: number) => string
    turn: string
    locked: string
    saved: string
    save: string
    saveFailed: string
    saving: string
    whole: string
    /** While the reading is being written, and after 25 seconds. */
    writing: string
    longer: string
    each: string
    usual: string
    forYou: string
    writingCard: string
    noText: string
    failed: { title: string; text: string; again: string }
    advice: string
    share: { title: string; text: string }
    next: string
    history: string
  }
  followUp: {
    title: string
    label: string
    box: string
    example: string
    cost: (credits: number) => string
    send: string
    thinking: string
    asked: string
    answer: string
  }
}

const cardsEn = (n: number) => (n === 1 ? 'one card' : `${n} cards`)

/** Everything a reading says on the screen, besides the reading itself. */
export const READING_WORDS: Record<SiteLocale, ReadingWords> = {
  en: {
    asked: 'Your question',
    waiting: {
      ready: 'Getting your cards ready',
      laying: 'Laying out your cards',
      reading: 'Reading your cards',
    },
    backs: {
      title: 'Choose your card backs',
      lead: (n) => `Then you pick ${cardsEn(n)} yourself, face down.`,
      go: (n) => (n === 1 ? 'Pick my card' : 'Pick my cards'),
    },
    signIn: 'Sign in',
    pick: {
      title: (n) => `Pick ${cardsEn(n)}`,
      lead: (n) =>
        `Take the first ${n === 1 ? 'one that catches' : 'ones that catch'} your eye. Slide the row to see more.`,
      count: (picked, n) => `${picked} of ${n} picked`,
      again: 'Shuffle again',
      row: 'The deck, face down',
      card: (n) => `Card ${n}`,
      picked: (n) => `Card ${n}, picked`,
    },
    guest: {
      label: 'Sign up to see your reading',
      signUp: 'Sign up free to see my reading',
      other: 'Pick different cards',
    },
    problem: {
      credits: {
        title: 'Not enough credits',
        text: 'You need more credits for this reading. Get some and try again.',
        go: 'Get credits',
      },
      signIn: {
        title: 'Please sign in again',
        text: 'Your sign-in has expired. Sign in again to go on with your reading.',
        go: 'Sign in',
      },
      other: 'We couldn’t draw your cards',
      again: 'Try again',
      back: 'Back to tarot',
    },
    results: {
      title: 'What your cards say',
      reversed: 'Reversed',
      upright: 'Upright',
      card: (n) => `Card ${n}`,
      turn: 'Turn it over',
      locked: 'Turn the cards over in order',
      saved: 'Saved to your readings',
      save: 'Save to my readings',
      saveFailed: 'We couldn’t save it. Please try again.',
      saving: 'Saving…',
      whole: 'The whole reading',
      writing: 'The AI is reading all your cards for your question',
      longer:
        'More cards take a little longer, usually 30 to 60 seconds. Please don’t reload the page.',
      each: 'Card by card',
      usual: 'What it usually means',
      forYou: 'For your question',
      writingCard: 'The AI is on this card now',
      noText: 'There’s no reading for this card yet.',
      failed: {
        title: 'We couldn’t load the reading',
        text: 'The connection broke off, you’re out of credits, or it took too long. For now you see what each card usually means.',
        again: 'Try again',
      },
      advice: 'What the cards suggest',
      share: {
        title: 'What would your friends draw?',
        text: 'Send them this. They can draw a card right away, without signing up.',
      },
      next: 'New reading',
      history: 'Your saved readings',
    },
    followUp: {
      title: 'Ask about this reading',
      label: 'Your next question',
      box: 'Ask another question',
      example: 'For example, “Why did the third card come up there?”',
      cost: (n) => (n === 1 ? 'A question costs 1 credit.' : `A question costs ${n} credits.`),
      send: 'Send',
      thinking: 'Reading the cards again',
      asked: 'You asked',
      answer: 'The answer',
    },
  },
  ko: {
    asked: '질문',
    waiting: {
      ready: '카드를 준비하고 있어요',
      laying: '카드를 펼치고 있어요',
      reading: '카드를 읽고 있어요',
    },
    backs: {
      title: '카드 뒷면 고르기',
      lead: (n) => `그다음 뒤집힌 카드 중에서 ${n}장을 직접 골라요.`,
      go: () => '카드 고르기',
    },
    signIn: '로그인',
    pick: {
      title: (n) => `카드 ${n}장을 골라 주세요`,
      lead: () => '먼저 눈에 들어오는 카드를 고르세요. 옆으로 밀면 더 볼 수 있어요.',
      count: (picked, n) => `${n}장 중 ${picked}장 골랐어요`,
      again: '다시 섞기',
      row: '뒤집어 놓은 카드',
      card: (n) => `${n}번째 카드`,
      picked: (n) => `${n}번 카드, 골랐어요`,
    },
    guest: {
      label: '가입 안내',
      signUp: '무료로 가입하고 리딩 보기',
      other: '다른 카드 고르기',
    },
    problem: {
      credits: {
        title: '크레딧이 부족해요',
        text: '이 리딩에 쓸 크레딧이 부족해요. 충전한 뒤 다시 시도해 주세요.',
        go: '크레딧 충전',
      },
      signIn: {
        title: '다시 로그인해 주세요',
        text: '로그인이 만료됐어요. 다시 로그인하면 리딩을 이어 갈 수 있어요.',
        go: '로그인',
      },
      other: '카드를 뽑지 못했어요',
      again: '다시 시도',
      back: '타로로 돌아가기',
    },
    results: {
      title: '카드가 전하는 답',
      reversed: '역방향',
      upright: '정방향',
      card: (n) => `${n}번 카드`,
      turn: '뒤집기',
      locked: '순서대로 뒤집어 주세요',
      saved: '기록에 저장했어요',
      save: '기록에 저장',
      saveFailed: '저장하지 못했어요. 다시 눌러 주세요.',
      saving: '저장 중…',
      whole: '전체 해석',
      writing: 'AI가 펼친 카드 전체를 질문에 맞춰 읽고 있어요',
      longer: '카드가 많으면 조금 더 걸려요. 보통 30~60초예요. 새로고침하지 말고 기다려 주세요.',
      each: '카드별 해석',
      usual: '보통 이런 뜻이에요',
      forYou: '내 질문에 대해',
      writingCard: 'AI가 지금 이 카드를 읽고 있어요',
      noText: '이 카드의 해석은 아직 없어요.',
      failed: {
        title: '해석을 불러오지 못했어요',
        text: '네트워크나 크레딧, 시간 문제로 끊겼어요. 그동안 카드의 기본 뜻을 보여 드려요.',
        again: '다시 시도',
      },
      advice: '카드의 조언',
      share: {
        title: '친구는 무슨 카드가 나올까요?',
        text: '이 결과를 보내면 친구도 가입 없이 바로 카드를 뽑아 볼 수 있어요.',
      },
      next: '새로 읽기',
      history: '저장된 리딩 보기',
    },
    followUp: {
      title: '이 리딩에 대해 더 묻기',
      label: '다음 질문',
      box: '더 궁금한 점을 적어주세요',
      example: '예: “3번 카드가 왜 거기 나왔나요?”',
      cost: (n) => `질문 하나에 ${n}크레딧이 들어요.`,
      send: '보내기',
      thinking: '카드를 다시 읽고 있어요',
      asked: '질문',
      answer: '답',
    },
  },
}
