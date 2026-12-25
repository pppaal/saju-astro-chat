import type { SiteLocale } from '@/components/site/links'
import type { CompatBandScores } from '@/lib/compatibility/compatBandVerdict'

interface MatchWords {
  title: string
  lead: string
  first: string
  second: string
  name: string
  nameNote: string
  genderNote: string
  see: string
  seeing: string
  need: string
  failed: string
  offline: string
  pair: (a: string, b: string) => string
  score: string
  of: string
  lifted: (list: string) => string
  weighed: (list: string) => string
  missing: { title: string; text: string; button: string }
  /** The five measured parts. The two about friction count the other way round: a long bar is little of it. */
  parts: Record<keyof CompatBandScores, { label: string; none: string }>
  themes: string
  themesLead: (count: number) => string
  more: (count: number) => string
  glossary: string
  share: { title: string; text: string; names: string }
  /** For somebody who came through a friend's link: the picture goes back to that friend. */
  sendBack: { title: (friend: string) => string; text: (friend: string) => string }
  even: string
  ask: { title: string; button: string }
  again: string
}

export const MATCH_WORDS: Record<SiteLocale, MatchWords> = {
  en: {
    title: 'Your compatibility, free right now',
    lead: 'Two birthdays are enough. Birth times and cities make it more exact. No sign-in needed.',
    first: 'Person A',
    second: 'Person B',
    name: 'Name',
    nameNote: 'You can leave this out.',
    genderNote: 'You can leave this out. Saju reads partners differently for men and women.',
    see: 'See our match',
    seeing: 'Reading your match…',
    need: 'Add both birth dates to see your match.',
    failed: 'We couldn’t work out your match. Check the birth details and try again.',
    offline: 'We couldn’t reach the server. Check your connection and try again.',
    pair: (a, b) => `${a} and ${b}`,
    score: 'Our match',
    of: 'of 100',
    lifted: (list) => `Lifted by ${list}.`,
    weighed: (list) => `Weighed down by ${list}.`,
    missing: {
      title: 'What we had to guess or leave out',
      text: 'Fill these in and the score can change.',
      button: 'Add the missing details',
    },
    parts: {
      eastern_hap: { label: 'Bonds in saju', none: 'none' },
      eastern_chung: { label: 'Few clashes in saju', none: 'many clashes' },
      elements_match: { label: 'Elements that fill each other’s gaps', none: 'few' },
      synastry_harmonic: { label: 'Ease between the birth charts', none: 'little' },
      synastry_tension: { label: 'Little tension between the birth charts', none: 'much tension' },
    },
    themes: 'Start with what you’re curious about',
    themesLead: (count) => (count === 1 ? 'One question.' : `${count} questions.`),
    more: (count) => `Read ${count} more`,
    glossary: 'What the words mean',
    share: {
      title: 'What score would your friends get?',
      text: 'Share this card. Your friends add their birth dates and get their own match.',
      names: 'Tip: with your names filled in above, they’ll appear on the card.',
    },
    sendBack: {
      title: (friend) => `${friend} is waiting to see this`,
      text: (friend) =>
        `Send this card back to ${friend}, and you’ll both be looking at the same result.`,
    },
    even: 'A balanced mix of pull and friction.',
    ask: { title: 'Want to go deeper?', button: 'Ask the counselor' },
    again: 'Match me with someone else',
  },
  ko: {
    title: '두 사람의 궁합, 지금 무료로',
    lead: '두 사람의 생일만 있으면 돼요. 태어난 시간과 도시를 넣으면 더 정확해져요. 로그인은 필요 없어요.',
    first: '첫 번째 사람',
    second: '두 번째 사람',
    name: '이름',
    nameNote: '비워 두어도 돼요.',
    genderNote: '비워 두어도 돼요. 사주는 남녀에 따라 짝의 자리를 다르게 봐요.',
    see: '궁합 보기',
    seeing: '궁합을 보고 있어요…',
    need: '두 사람의 생년월일을 넣으면 볼 수 있어요.',
    failed: '궁합을 계산하지 못했어요. 입력을 확인하고 다시 시도해 주세요.',
    offline: '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
    pair: (a, b) => `${a} · ${b}`,
    score: '우리 궁합',
    of: '100점 중',
    lifted: (list) => `점수를 올린 것: ${list}.`,
    weighed: (list) => `점수를 내린 것: ${list}.`,
    missing: {
      title: '비어 있어서 짐작하거나 뺀 것',
      text: '채우면 점수가 달라질 수 있어요.',
      button: '빠진 칸 채우기',
    },
    parts: {
      eastern_hap: { label: '사주의 합', none: '없음' },
      eastern_chung: { label: '사주의 충이 적은 정도', none: '충이 많음' },
      elements_match: { label: '오행을 서로 채워 주는 정도', none: '적음' },
      synastry_harmonic: { label: '두 출생 차트의 조화', none: '적음' },
      synastry_tension: { label: '두 출생 차트의 긴장이 적은 정도', none: '긴장이 많음' },
    },
    themes: '궁금한 것부터',
    themesLead: (count) => `질문 ${count}가지예요.`,
    more: (count) => `${count}개 더 보기`,
    glossary: '용어 풀이',
    share: {
      title: '친구는 몇 점 나올까?',
      text: '이 카드를 공유하면, 친구는 생년월일만 넣고 바로 자기 궁합을 확인해요.',
      names: '위에서 이름을 넣으면 카드에도 이름이 들어가요.',
    },
    sendBack: {
      title: (friend) => `${friend}님도 결과를 기다려요`,
      text: (friend) => `이 카드를 ${friend}님에게 보내면, 두 사람이 같은 결과를 같이 봐요.`,
    },
    even: '끌림과 마찰이 고르게 섞인 사이예요.',
    ask: { title: '더 깊이 알고 싶나요?', button: '상담사에게 더 묻기' },
    again: '나로 다른 사람이랑 또 보기',
  },
}
