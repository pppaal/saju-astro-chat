import type { InkArtName } from '@/components/site/InkArt'
import type { SiteLocale } from '@/components/site/links'

interface FreeWords {
  title: string
  lead: string
  button: string
  note: string
  list: string
  listLead: string
  home: string
}

export const FREE_WORDS: Record<SiteLocale, FreeWords> = {
  en: {
    title: 'Saju and the stars, strangely, describe the same person — you.',
    lead: 'Korean and Western astrology, read together, not apart. We work out each one on its own, then show you where both reach the same conclusion.',
    button: 'See my result',
    note: 'Free, no sign-up, about 30 seconds.',
    list: 'Where to start',
    listLead: 'Love, work, people, timing: begin with what’s on your mind.',
    home: 'Go to the home page',
  },
  ko: {
    title: '사주도 별자리도, 이상하게 너를 같은 사람이라 말해.',
    lead: '동양의 사주와 서양의 별자리를 따로 말고 겹쳐서 봐요. 둘을 각각 계산한 다음, 같은 결론이 나온 지점을 보여 드려요.',
    button: '내 결과 보기',
    note: '무료이고, 가입 없이 30초쯤이면 돼요.',
    list: '뭐부터 볼까요?',
    listLead: '연애, 일, 관계, 타이밍. 지금 궁금한 것부터 골라 보세요.',
    home: '홈으로 가기',
  },
}

/**
 * The button at the top. The title promises that both systems describe the same person, and this page
 * shows exactly that, without an account and without credits. The admin counts it as a free tool.
 */
export const FREE_RESULT_HREF = '/integrated-report'

interface FreeTool {
  href: string
  art: InkArtName
  en: { title: string; text: string }
  ko: { title: string; text: string }
}

/** Everything here gives a result without an account. Same order as FREE_TOOL_PATHS, which the admin counts. */
export const FREE_TOOLS: readonly FreeTool[] = [
  {
    href: '/destiny',
    art: 'rose',
    en: {
      title: 'When does my life bloom?',
      text: 'Every rise and dip from birth to now, in one curve. Plus your life type.',
    },
    ko: {
      title: '내 인생, 언제 피어날까',
      text: '태어나서 지금까지, 오를 때와 눌릴 때를 한 곡선으로. 내 인생유형까지.',
    },
  },
  {
    href: '/tarot/daily',
    art: 'sun',
    en: {
      title: 'Today’s card for you',
      text: 'One tarot card: today’s flow and one thing to try. New every day.',
    },
    ko: {
      title: '오늘 나에게 오는 카드',
      text: '타로 한 장으로 오늘의 흐름과 해볼 행동 하나. 매일 새로.',
    },
  },
  {
    href: '/compatibility/free',
    art: 'cups',
    en: {
      title: 'How well do we match?',
      text: 'Two charts side by side: your relationship chemistry. Friend or partner, right away.',
    },
    ko: {
      title: '우리 둘, 얼마나 맞을까',
      text: '두 사람의 사주·별자리를 맞대 보는 관계 케미. 친구든 연인이든 바로.',
    },
  },
  {
    href: FREE_RESULT_HREF,
    art: 'key',
    en: {
      title: 'Who am I, really?',
      text: 'Your four pillars and birth chart, layered into one read. Personality, strengths, blind spots.',
    },
    ko: {
      title: '나는 어떤 사람일까',
      text: '사주 네 기둥과 출생 별자리를 겹쳐 한 장으로. 성격·강점·약점까지.',
    },
  },
  {
    href: '/calendar',
    art: 'sunrise',
    en: {
      title: 'Which days are good this month?',
      text: 'Your good and take-it-easy days this month on a calendar, with the reason for each.',
    },
    ko: {
      title: '이번 달, 좋은 날은 언제',
      text: '이달의 좋은 날과 쉬어 갈 날을 달력으로, 날마다 그 이유까지.',
    },
  },
  {
    href: '/2027',
    art: 'goat',
    en: {
      title: 'When does your 2027 start?',
      text: 'A free preview from your birth date: your Korean new year in your time zone, and your first key weeks.',
    },
    ko: {
      title: '나의 2027은 언제 시작할까',
      text: '생년월일로 보는 무료 미리보기 — 내 시간대의 사주 새해와 첫 중요한 몇 주.',
    },
  },
  {
    href: '/fortune',
    art: 'rooster',
    en: {
      title: 'How’s my sign’s day?',
      text: 'Every day has an animal of its own. See how today’s gets on with yours. New every day.',
    },
    ko: {
      title: '내 띠, 오늘 어떤 날일까',
      text: '오늘 일진과 내 띠의 합·충으로 읽는 하루의 흐름. 매일 새로.',
    },
  },
  {
    href: '/compatibility/zodiac',
    art: 'rabbit',
    en: {
      title: 'Do our signs match?',
      text: 'Every pair of the 12 signs, by the classic rules of harmony and clash. Pick two.',
    },
    ko: {
      title: '우리 띠, 잘 맞을까',
      text: '12띠 모든 조합의 궁합을 삼합·육합·충으로. 두 띠만 고르면 바로.',
    },
  },
  {
    href: '/tarot/cards',
    art: 'star',
    en: {
      title: 'What does that card mean?',
      text: 'Upright and reversed meanings for all 78 cards, card by card.',
    },
    ko: {
      title: '그 카드, 무슨 뜻일까',
      text: '타로 78장의 정방향·역방향 의미와 조언을 카드별로 찾아보세요.',
    },
  },
]

/** /2027 while the new yearly report is on sale (TWO_REPORTS). */
export const YEAR_REPORT_TOOL: Pick<FreeTool, SiteLocale> = {
  en: {
    title: 'Who will you meet in 2027?',
    text: 'Free from your birthday: the month to look, the face if you know your birth time, and why. With someone, or under 19? Yours is about the two of you, or about school.',
  },
  ko: {
    title: '2027년에는 누구를 만날까',
    text: '생일만 넣으면 무료: 눈여겨볼 달과 그 이유, 태어난 시간을 알면 얼굴까지. 만나는 사람이 있으면 둘의 이야기, 19살 미만이면 학교 이야기예요.',
  },
}
