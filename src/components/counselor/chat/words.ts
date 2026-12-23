import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import type { SiteLocale } from '@/components/site/links'

/** Which counselor: one person, or two people. */
export type ChatKind = 'destiny' | 'compat'

/** What one question costs. The number comes from the same place as the charge. */
export const QUESTION_COST: Record<ChatKind, number> = {
  destiny: CREDIT_COSTS.counselorTurn,
  compat: CREDIT_COSTS.compatibilityTurn,
}

const credits = (n: number) => `${n} ${n === 1 ? 'credit' : 'credits'}`

const EN = {
  title: { destiny: 'Destiny Counselor', compat: 'Compatibility Counselor' },
  menu: 'Menu',
  close: 'Close',
  cancel: 'Cancel',

  // The thread
  thread: 'Chat messages',
  asked: 'You asked',
  answer: 'Answer',
  reading: { destiny: 'Reading your chart', compat: 'Reading both charts' },
  tryingAgain: (n: number, of: number) => `Still working on it (try ${n} of ${of})`,
  cutOff: 'This answer stopped early.',
  tryAgain: 'Try again',
  onlySaju: 'From your Saju only',
  onlyAstro: 'From your birth chart only',
  onlySajuTwo: 'From Saju only',
  onlyAstroTwo: 'From the birth charts only',
  next: 'Ask next',
  each: (n: number) => `${credits(n)} each`,
  oneMoreCard: 'Draw one more card',
  table: 'Table',
  newTab: '(opens in a new tab)',

  // The box to write in
  box: 'Ask your question',
  send: 'Send',
  writing: 'Writing',
  cost: (n: number) => `${credits(n)} per question.`,
  newAccounts: (n: number) => `New accounts get ${n} free.`,
  credits,
  getCredits: 'Get credits',
  offline: 'You’re offline. Your question stays here until you’re back.',
  tools: 'Tools',
  file: 'Attach a file',
  fileNote: 'PDF or text, for more about you',
  tarot: 'Ask the cards',
  tarotNote: 'Tarot cards for your next question',
  chart: { destiny: 'My chart', compat: 'Couple chart' },
  chartNote: { destiny: 'Everything your birthday says', compat: 'Your two charts side by side' },
  flow: 'My calendar',
  flowNote: 'Your days, month by month',
  needPeople: 'Add the two of you first',
  readingFile: 'Reading the file',
  takeOff: (name: string) => `Remove ${name}`,

  // What an answer is read from
  source: 'What we read from',
  sourceText: 'We recommend both. When they say the same, you can trust it more.',
  sources: {
    both: [
      'Saju and birth chart',
      'Two old ways of reading a birthday, checked against each other.',
    ],
    saju: ['Saju only', 'The Korean reading: who you are and how your years change.'],
    astro: ['Birth chart only', 'Western astrology: how you feel, love and live now.'],
  },
  done: 'Done',

  // What we know about you
  about: { destiny: 'What we know about you', compat: 'The two people in this chat' },
  you: 'You',
  partner: 'Your partner',
  pair: (first: string, second: string) => `${first} and ${second}`,
  about1: (name: string | undefined, day: string) => `For ${name || 'you'}, born ${day}`,
  noBirthday: 'Add your birthday',
  noPeople: 'Add the two of you',
  name: 'Name',
  date: 'Date of birth',
  time: 'Time of birth',
  city: 'City of birth',
  sex: 'Sex',
  relation: 'Relationship',
  missing: 'Not given',
  timeUnknown: 'Unknown (we read it at noon)',
  female: 'Female',
  male: 'Male',
  correct: 'Correct this',
  someoneElse: { destiny: 'Ask about someone else', compat: 'Ask about two others' },
  recentPairs: 'Your other pairs',
  hideLine: 'Hide this from the top',
  showLine: 'Show this at the top',

  // The start
  steps: 'How it works',

  // The menu
  chats: 'Your chats',
  newChat: 'New chat',
  thisChat: 'This chat',
  rename: 'Rename',
  remove: 'Delete',
  edit: 'Edit',
  loadingChats: 'Loading your chats',
  chatsFailed: 'We couldn’t load your chats.',
  noChats: 'No saved chats yet.',
  signInForChats: 'Sign in to keep your chats and find them here.',
  signIn: 'Sign in',
  signOut: 'Sign out',
  signedInAs: 'Signed in as',
  home: 'Home',
}

type Words = typeof EN

const KO: Words = {
  title: { destiny: '운명 상담사', compat: '궁합 상담사' },
  menu: '메뉴',
  close: '닫기',
  cancel: '취소',

  thread: '대화 내용',
  asked: '내 질문',
  answer: '답변',
  reading: { destiny: '차트를 읽고 있어요', compat: '두 사람의 차트를 읽고 있어요' },
  tryingAgain: (n, of) => `다시 연결하고 있어요 (${of}번 중 ${n}번째)`,
  cutOff: '답변이 중간에 끊겼어요.',
  tryAgain: '다시 시도',
  onlySaju: '사주만으로 본 답',
  onlyAstro: '점성만으로 본 답',
  onlySajuTwo: '사주만으로 본 답',
  onlyAstroTwo: '점성만으로 본 답',
  next: '이어서 물어보기',
  each: (n) => `질문마다 ${n} 크레딧`,
  oneMoreCard: '카드 한 장 더 뽑기',
  table: '표',
  newTab: '(새 탭에서 열려요)',

  box: '질문을 적어 주세요',
  send: '보내기',
  writing: '답변 중',
  cost: (n) => `질문 1개에 ${n} 크레딧이에요.`,
  newAccounts: (n) => `새로 가입하면 ${n} 크레딧을 드려요.`,
  credits: (n) => `${n} 크레딧`,
  getCredits: '크레딧 충전',
  offline: '인터넷 연결이 끊겼어요. 적은 질문은 그대로 있어요.',
  tools: '도구',
  file: '파일 첨부',
  fileNote: '나를 더 알려 줄 PDF나 글 파일',
  tarot: '타로 카드에 묻기',
  tarotNote: '다음 질문을 타로 카드로 봐요',
  chart: { destiny: '내 차트', compat: '궁합 차트' },
  chartNote: { destiny: '생일로 보는 나의 모든 것', compat: '두 사람의 차트를 나란히 봐요' },
  flow: '내 캘린더',
  flowNote: '한 달씩 보는 나의 하루하루',
  needPeople: '두 사람 정보를 먼저 넣어 주세요',
  readingFile: '파일을 읽고 있어요',
  takeOff: (name) => `${name} 빼기`,

  source: '무엇으로 읽을까요',
  sourceText: '둘 다 보는 걸 추천해요. 둘이 같은 말을 하면 더 믿을 만해요.',
  sources: {
    both: ['사주와 점성', '생일을 읽는 두 가지 오래된 방법을 서로 견주어 봐요.'],
    saju: ['사주만', '한국의 방식이에요. 어떤 사람인지, 해마다 어떻게 달라지는지 봐요.'],
    astro: ['점성만', '서양 점성술이에요. 지금 어떻게 느끼고 사랑하고 지내는지 봐요.'],
  },
  done: '완료',

  about: { destiny: '우리가 알고 있는 내 정보', compat: '이 대화의 두 사람' },
  you: '나',
  partner: '상대',
  pair: (first, second) => `${first} · ${second}`,
  about1: (name, day) => `${name ? `${name}님` : '나'}, ${day}생`,
  noBirthday: '생일 넣기',
  noPeople: '두 사람 정보 넣기',
  name: '이름',
  date: '태어난 날',
  time: '태어난 시간',
  city: '태어난 도시',
  sex: '성별',
  relation: '관계',
  missing: '없음',
  timeUnknown: '모름 (낮 12시로 읽어요)',
  female: '여성',
  male: '남성',
  correct: '고치기',
  someoneElse: { destiny: '다른 사람에 대해 묻기', compat: '다른 두 사람에 대해 묻기' },
  recentPairs: '최근에 본 관계',
  hideLine: '맨 위에서 숨기기',
  showLine: '맨 위에 보이기',

  steps: '이렇게 진행돼요',

  chats: '지난 대화',
  newChat: '새 대화',
  thisChat: '지금 대화',
  rename: '이름 바꾸기',
  remove: '삭제',
  edit: '편집',
  loadingChats: '지난 대화를 불러오고 있어요',
  chatsFailed: '지난 대화를 불러오지 못했어요.',
  noChats: '저장된 대화가 아직 없어요.',
  signInForChats: '로그인하면 대화가 저장되고 여기서 다시 볼 수 있어요.',
  signIn: '로그인',
  signOut: '로그아웃',
  signedInAs: '로그인한 계정',
  home: '홈',
}

export const CHAT_WORDS: Record<SiteLocale, Words> = { en: EN, ko: KO }

/** "Mar 4, 1991", from "1991-03-04". The date is a calendar day, so no time zone may move it. */
export function dayWords(date: string, locale: SiteLocale): string {
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return date
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(Date.UTC(year, month - 1, day))
}

/** "2:35 PM", from "14:35". */
export function clockWords(time: string, locale: SiteLocale): string {
  const [hour, minute] = time.split(':').map(Number)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return time
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(Date.UTC(2000, 0, 1, hour, minute))
}
