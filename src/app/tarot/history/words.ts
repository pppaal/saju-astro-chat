import type { SiteLocale } from '@/components/site/links'

interface HistoryWords {
  title: string
  lead: string
  start: string
  daily: string
  loading: string
  find: {
    label: string
    example: string
    /** `more`: older ones are still in the account and not loaded yet. */
    count: (readings: number, more: boolean) => string
    found: (readings: number, search: string) => string
    looking: string
    newestFirst: string
    oldestFirst: string
    none: (search: string) => string
    noneText: string
    all: string
    more: string
    moreBusy: string
    moreFailed: string
  }
  empty: { title: string; text: string }
  signedOut: { title: string; text: string; button: string }
  failed: { title: string; text: string; button: string }
  onDevice: { title: string; text: string }
  /** Where a reading came from, when it wasn't the tarot page. */
  sources: Record<string, string>
  reversed: (card: string) => string
  andMore: (cards: number) => string
  most: {
    title: string
    about: (readings: number, more: boolean) => string
    times: (drawn: number, reversed: number) => string
  }
  open: {
    back: string
    reading: string
    advice: string
    cards: string
    place: (place: string, card: string) => string
    meaning: (card: string) => string
    extra: string
    drewExtra: (card: string) => string
    later: string
    you: string
    ai: string
    askMore: string
    share: string
    delete: string
  }
  remove: {
    label: (reading: string) => string
    title: string
    text: (reading: string) => string
    yes: string
    no: string
    done: string
    failed: string
  }
  moved: (readings: number) => string
  share: {
    title: string
    text: string
    question: string
    size: string
    sizes: { post: string; story: string }
    preview: string
    drawing: string
    noPicture: string
    picture: string
    save: string
    link: string
    linkBusy: string
    linkCopied: string
    linkFailed: string
    linkHere: string
    close: string
  }
}

const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

export const HISTORY_WORDS: Record<SiteLocale, HistoryWords> = {
  en: {
    title: 'Your tarot readings',
    lead: 'Every reading you do while you’re signed in is kept here.',
    start: 'New reading',
    daily: 'Draw today’s card',
    loading: 'Getting your readings',
    find: {
      label: 'Find a reading',
      example: 'A word you used, or a card',
      count: (n, more) => (more ? `Your latest ${n} readings` : many(n, 'reading', 'readings')),
      found: (n, search) => `${many(n, 'reading', 'readings')} with “${search}”`,
      looking: 'Looking through your older readings too',
      newestFirst: 'Newest first',
      oldestFirst: 'Oldest first',
      none: (search) => `No reading with “${search}”`,
      noneText: 'Try one word from your question, or the name of a card.',
      all: 'Show all readings',
      more: 'Show older readings',
      moreBusy: 'Getting older readings',
      moreFailed: 'Your older readings didn’t load. Please try again.',
    },
    empty: {
      title: 'No saved readings yet',
      text: 'Do a tarot reading while you’re signed in, and you’ll find it here afterward.',
    },
    signedOut: {
      title: 'Sign in to see your readings',
      text: 'They’re kept in your account, so nothing is lost when you sign out.',
      button: 'Sign in',
    },
    failed: {
      title: 'Your readings didn’t load',
      text: 'Nothing is lost. Please try again.',
      button: 'Try again',
    },
    onDevice: {
      title: 'Only on this device',
      text: 'These readings are saved in this browser, not in your account.',
    },
    sources: {
      'counselor-destiny': 'From a chat about your chart',
      'counselor-compat': 'From a chat about you two',
      counselor: 'From a chat',
    },
    reversed: (card) => `${card} (reversed)`,
    andMore: (n) => `and ${n} more`,
    most: {
      title: 'Cards you draw most',
      about: (n, more) =>
        `Counted over ${more ? `your latest ${n}` : `all ${n}`} readings. Choose a card to see its readings.`,
      times: (drawn, reversed) =>
        reversed ? `${drawn} times, ${reversed} reversed` : `${drawn} times`,
    },
    open: {
      back: 'All readings',
      reading: 'The reading',
      advice: 'Advice',
      cards: 'Card by card',
      place: (place, card) => `${place}: ${card}`,
      meaning: (card) => `More about ${card}`,
      extra: 'One more card',
      drewExtra: (card) => `One more card: ${card}`,
      later: 'What you asked next',
      you: 'You',
      ai: 'DestinyPal AI',
      askMore: 'Ask more about this reading',
      share: 'Share',
      delete: 'Delete this reading',
    },
    remove: {
      label: (reading) => `Delete: ${reading}`,
      title: 'Delete this reading?',
      text: (reading) => `“${reading}” can’t be brought back.`,
      yes: 'Delete',
      no: 'Keep it',
      done: 'Reading deleted',
      failed: 'It wasn’t deleted. Please try again.',
    },
    moved: (n) =>
      n === 1
        ? '1 reading from this device is in your account now'
        : `${n} readings from this device are in your account now`,
    share: {
      title: 'Share this reading',
      text: 'Your name stays off it. Your question shows only if you tick the box.',
      question: 'Show my question',
      size: 'Size',
      sizes: { post: 'Post', story: 'Story' },
      preview: 'The picture to share',
      drawing: 'Drawing the picture',
      noPicture: 'The picture can’t be made in this browser. A screenshot works too.',
      picture: 'Share the picture',
      save: 'Save the picture',
      link: 'Share a link',
      linkBusy: 'Making the link',
      linkCopied: 'Link copied',
      linkFailed: 'The link wasn’t made. Please try again.',
      linkHere: 'Here is your link:',
      close: 'Close',
    },
  },
  ko: {
    title: '내 타로 기록',
    lead: '로그인하고 본 리딩은 모두 여기에 남아요.',
    start: '새 리딩',
    daily: '오늘의 카드 뽑기',
    loading: '기록을 불러오고 있어요',
    find: {
      label: '리딩 찾기',
      example: '질문에 쓴 말이나 카드 이름',
      count: (n, more) => (more ? `최근 리딩 ${n}개` : `리딩 ${n}개`),
      found: (n, search) => `“${search}” 리딩 ${n}개`,
      looking: '예전 리딩도 찾아보고 있어요',
      newestFirst: '최근 것부터',
      oldestFirst: '오래된 것부터',
      none: (search) => `“${search}” 리딩이 없어요`,
      noneText: '질문에 쓴 낱말 하나나 카드 이름으로 찾아보세요.',
      all: '모든 리딩 보기',
      more: '예전 리딩 더 보기',
      moreBusy: '예전 리딩을 불러오고 있어요',
      moreFailed: '예전 리딩을 불러오지 못했어요. 다시 시도해 주세요.',
    },
    empty: {
      title: '아직 저장된 리딩이 없어요',
      text: '로그인하고 타로를 보면 여기에 남아요.',
    },
    signedOut: {
      title: '로그인하면 내 리딩이 보여요',
      text: '리딩은 계정에 남아 있어서, 로그아웃해도 사라지지 않아요.',
      button: '로그인',
    },
    failed: {
      title: '기록을 불러오지 못했어요',
      text: '사라진 건 없어요. 다시 시도해 주세요.',
      button: '다시 불러오기',
    },
    onDevice: {
      title: '이 기기에만 있는 리딩',
      text: '계정이 아니라 이 브라우저에 저장된 리딩이에요.',
    },
    sources: {
      'counselor-destiny': '운명 상담 중에 뽑음',
      'counselor-compat': '궁합 상담 중에 뽑음',
      counselor: '상담 중에 뽑음',
    },
    reversed: (card) => `${card} (역방향)`,
    andMore: (n) => `외 ${n}장`,
    most: {
      title: '자주 나온 카드',
      about: (n, more) =>
        `${more ? `최근 리딩 ${n}개` : `리딩 ${n}개 전체`}에서 셌어요. 카드를 고르면 그 리딩만 보여요.`,
      times: (drawn, reversed) =>
        reversed ? `${drawn}번, 그중 ${reversed}번은 역방향` : `${drawn}번`,
    },
    open: {
      back: '모든 리딩',
      reading: '리딩',
      advice: '조언',
      cards: '카드별 풀이',
      place: (place, card) => `${place}: ${card}`,
      meaning: (card) => `${card} 카드 더 알아보기`,
      extra: '한 장 더',
      drewExtra: (card) => `한 장 더 뽑은 카드: ${card}`,
      later: '이어서 물어본 것',
      you: '나',
      ai: 'DestinyPal AI',
      askMore: '이 리딩에 더 물어보기',
      share: '공유하기',
      delete: '이 리딩 지우기',
    },
    remove: {
      label: (reading) => `지우기: ${reading}`,
      title: '이 리딩을 지울까요?',
      text: (reading) => `“${reading}” 리딩은 지우면 되돌릴 수 없어요.`,
      yes: '지우기',
      no: '그대로 두기',
      done: '리딩을 지웠어요',
      failed: '지우지 못했어요. 다시 시도해 주세요.',
    },
    moved: (n) => `이 기기에 있던 리딩 ${n}개를 계정으로 옮겼어요`,
    share: {
      title: '이 리딩 공유하기',
      text: '이름은 들어가지 않아요. 질문은 아래를 켤 때만 보여요.',
      question: '내 질문도 보이기',
      size: '크기',
      sizes: { post: '게시물', story: '스토리' },
      preview: '공유할 그림',
      drawing: '그림을 그리고 있어요',
      noPicture: '이 브라우저에서는 그림을 만들 수 없어요. 화면을 캡처해 주세요.',
      picture: '그림 공유',
      save: '그림 저장',
      link: '링크로 공유',
      linkBusy: '링크를 만들고 있어요',
      linkCopied: '링크를 복사했어요',
      linkFailed: '링크를 만들지 못했어요. 다시 시도해 주세요.',
      linkHere: '링크예요:',
      close: '닫기',
    },
  },
}
