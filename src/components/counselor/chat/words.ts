import type { SiteLocale } from '@/components/site/links'
import type { Relation } from '@/lib/compatibility/relationTypes'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'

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
  readingTime: 'A full reading takes a minute or two. You can read along while it’s being written.',
  tryingAgain: (n: number, of: number) => `Still working on it (try ${n} of ${of})`,
  /** The connection broke while the server writes on: the browser asks for the finished answer. */
  pickingUp: 'The connection dropped. The rest is still being written and will show up here.',
  /** Trying again sends the same question with the same key, which is never charged twice. */
  cutOff: 'This answer stopped early. You can try again without paying more.',
  tryAgain: 'Try again',
  onlySaju: 'From your saju only',
  onlyAstro: 'From your birth chart only',
  onlySajuTwo: 'From saju only',
  onlyAstroTwo: 'From the birth charts only',
  next: 'Ask next',
  each: (n: number) => `${credits(n)} each`,
  oneMoreCard: 'Draw one more card',
  cardDrawn: (card: string) => `One more card: ${card}`,
  table: 'Table',
  parts: 'In this answer',
  newTab: '(opens in a new tab)',

  // The box to write in
  box: 'Ask your question',
  send: 'Send',
  writing: 'Writing',
  stillWriting: 'Wait until this answer is complete, then send your question.',
  cost: (n: number) => `${credits(n)} per question.`,
  newAccounts: (n: number) => `First ${n} free.`,
  credits,
  getCredits: 'Get credits',
  offline: 'We lost the connection. Check your internet, then ask again.',
  signInFirst: 'Please sign in to ask a question.',
  peopleFailed: 'We couldn’t read the two people in this link. Please add them again.',
  tools: 'Tools',
  file: 'Attach a file',
  fileNote: 'PDF or text, for more about you',
  tarot: 'Ask the cards',
  tarotNote: 'Tarot cards for your next question',
  chart: { destiny: 'My chart', compat: 'Couple chart' },
  chartNote: { destiny: 'Everything your birthday says', compat: 'Your two charts side by side' },
  chartWaiting: 'We’re still drawing the two charts',
  flow: 'My calendar',
  flowNote: 'Your days, month by month',
  needPeople: 'Add the two of you first',
  readingFile: 'Reading the file',
  attached: (name: string) => `${name} goes with your question`,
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
  // With both and a birth time, the Zi Wei chart is read too.
  sourceTextZiwei: 'We recommend all three. When they say the same, you can trust it more.',
  withZiwei: [
    'Saju, birth chart and Zi Wei',
    'Three old ways of reading a birthday, checked against each other. Zi Wei comes from China and is only read with the other two.',
  ],
  done: 'Done',

  // What we know about you
  about: { destiny: 'What we know about you', compat: 'The two people in this chat' },
  you: 'You',
  partner: 'Your partner',
  pair: (first: string, second: string) => `${first} and ${second}`,
  born: (name: string | undefined, day: string) => (name ? `${name}, born ${day}` : `Born ${day}`),
  noBirthday: 'Add your birthday',
  noPeople: 'Add the two of you',
  nothingYet: 'You haven’t told us anything yet.',
  name: 'Name',
  date: 'Birth date',
  time: 'Birth time',
  city: 'City of birth',
  sex: 'Gender',
  relation: 'Relationship',
  missing: 'Not given',
  timeUnknown: 'Not known (we count from noon)',
  female: 'Female',
  male: 'Male',
  correct: 'Correct this',
  someoneElse: { destiny: 'Ask about someone else', compat: 'Pick someone else' },
  recentPairs: 'Your other pairs',
  hideLine: 'Hide the line under the title',
  showLine: 'Show the line under the title',

  // The forms
  yourBirth: 'Your birth details',
  yourBirthText: 'We read your answers from your birthday. You tell us only once.',
  theirBirthText: 'We use their birthday in this chat only. Yours stays as it is.',
  pairBirth: 'The two of you',
  pairBirthText:
    'We read your answers from both birthdays. Birth times and cities make them more exact.',
  restarts: 'Saving starts a new chat.',
  other: 'The other person',
  nameNote: 'You can leave this out.',
  saved: 'Someone you saved',
  pickSaved: 'Choose',
  youNamed: (name: string) => `You (${name})`,
  change: 'Change',
  relations: {
    lover: 'Partner',
    crush: 'Crush',
    spouse: 'Spouse',
    engaged: 'Engaged',
    ex: 'Ex',
    family: 'Family',
    sibling: 'Sibling',
    friend: 'Friend',
    colleague: 'Coworker',
    business: 'Business partner',
    other: 'Something else',
  } as Record<Relation, string>,
  noDate: ['Please add your birth date.', 'Please add the other person’s birth date.'],
  pickCity: 'Pick a city from the list, or leave it out.',
  save: 'Save',
  saving: 'Saving',
  startOther: 'Start a chat about them',
  startPair: 'Start the chat',
  deleteBirth: 'Delete my birthday',
  deleteBirthAsk: {
    title: 'Delete your birth details?',
    text: 'You’ll need to enter them again next time. Your saved chats stay as they are.',
    yes: 'Delete',
  },

  // The start
  steps: 'How it works',

  // The menu
  chats: 'Past chats',
  newChat: 'New chat',
  thisChat: 'This chat',
  untitled: 'Untitled chat',
  when: { today: 'Today', week: 'Previous 7 days', older: 'Older' },
  allChats: (n: number) => `Show all ${n} chats`,
  edit: 'Edit',
  rename: 'Rename',
  renameChat: (name: string) => `Rename “${name}”`,
  remove: 'Delete',
  removeChat: (name: string) => `Delete “${name}”`,
  failed: {
    rename: 'We couldn’t rename this chat. Please try again.',
    delete: 'We couldn’t delete this chat. Please try again.',
  },
  signInAgain: 'Please sign in again.',
  loadingChats: 'Loading your chats',
  openingChat: 'Opening your chat',
  openFailed: 'We couldn’t open this chat.',
  chatsFailed: 'We couldn’t load your past chats.',
  noChats: 'No saved chats yet.',
  signInForChats: 'Sign in to keep your chats and find them here.',
  signIn: 'Sign in',
  signOut: 'Sign out',
  signedInAs: (who: string) => `Signed in as ${who}`,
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
  readingTime: '긴 답이라 다 나오기까지 2~3분 걸려요. 나오는 대로 바로 읽을 수 있어요.',
  tryingAgain: (n, of) => `다시 연결하고 있어요 (${of}번 중 ${n}번째)`,
  pickingUp: '연결이 끊겼어요. 나머지는 계속 쓰고 있고, 다 되면 여기에 나와요.',
  cutOff: '답이 중간에 끊겼어요. 다시 시도해도 크레딧은 더 들지 않아요.',
  tryAgain: '다시 시도',
  onlySaju: '사주만으로 본 답',
  onlyAstro: '점성만으로 본 답',
  onlySajuTwo: '사주만으로 본 답',
  onlyAstroTwo: '점성만으로 본 답',
  next: '이어서 물어보기',
  each: (n) => `질문마다 ${n} 크레딧`,
  oneMoreCard: '카드 한 장 더 뽑기',
  cardDrawn: (card) => `한 장 더: ${card}`,
  table: '표',
  parts: '이 답의 차례',
  newTab: '(새 탭에서 열려요)',

  box: '질문을 적어 주세요',
  send: '보내기',
  writing: '답변 중',
  stillWriting: '이 답변이 끝나면 질문을 보내 주세요.',
  cost: (n) => `질문 1개에 ${n} 크레딧이에요.`,
  newAccounts: (n) => `처음 ${n}번은 무료예요.`,
  credits: (n) => `${n} 크레딧`,
  getCredits: '크레딧 충전',
  offline: '연결이 끊겼어요. 인터넷을 확인하고 다시 물어봐 주세요.',
  signInFirst: '질문하려면 로그인해 주세요.',
  peopleFailed: '이 링크에서 두 사람 정보를 읽지 못했어요. 다시 넣어 주세요.',
  tools: '도구',
  file: '파일 첨부',
  fileNote: '나를 더 알려 줄 PDF나 글 파일',
  tarot: '타로 카드에 묻기',
  tarotNote: '다음 질문을 타로 카드로 봐요',
  chart: { destiny: '내 차트', compat: '궁합 차트' },
  chartNote: { destiny: '생일로 보는 나의 모든 것', compat: '두 사람의 차트를 나란히 봐요' },
  chartWaiting: '두 차트를 아직 그리고 있어요',
  flow: '내 캘린더',
  flowNote: '한 달씩 보는 나의 하루하루',
  needPeople: '두 사람 정보를 먼저 넣어 주세요',
  readingFile: '파일을 읽고 있어요',
  attached: (name) => `${name} 파일을 질문과 함께 보내요`,
  takeOff: (name) => `${name} 빼기`,

  source: '무엇으로 읽을까요',
  sourceText: '둘 다 보는 걸 추천해요. 둘이 같은 말을 하면 더 믿을 만해요.',
  sources: {
    both: ['사주와 점성', '생일을 읽는 두 가지 오래된 방법을 서로 견주어 봐요.'],
    saju: ['사주만', '한국의 방식이에요. 어떤 사람인지, 해마다 어떻게 달라지는지 봐요.'],
    astro: ['점성만', '서양 점성술이에요. 지금 어떻게 느끼고 사랑하고 지내는지 봐요.'],
  },
  sourceTextZiwei: '셋 다 보는 걸 추천해요. 셋이 같은 말을 하면 더 믿을 만해요.',
  withZiwei: [
    '사주, 점성, 자미두수',
    '생일을 읽는 세 가지 오래된 방법을 서로 견주어 봐요. 중국에서 온 자미두수는 사주와 점성을 둘 다 볼 때만 함께 봐요.',
  ],
  done: '완료',

  about: { destiny: '우리가 알고 있는 내 정보', compat: '이 대화의 두 사람' },
  you: '나',
  partner: '상대',
  pair: (first, second) => `${first} · ${second}`,
  born: (name, day) => (name ? `${name}, ${day}생` : `${day}생`),
  noBirthday: '생일 넣기',
  noPeople: '두 사람 정보 넣기',
  nothingYet: '아직 알려 주신 정보가 없어요.',
  name: '이름',
  date: '태어난 날',
  time: '태어난 시간',
  city: '태어난 도시',
  sex: '성별',
  relation: '관계',
  missing: '없음',
  timeUnknown: '모름 (정오를 기준으로 계산해요)',
  female: '여성',
  male: '남성',
  correct: '고치기',
  someoneElse: { destiny: '다른 사람에 대해 묻기', compat: '다른 사람으로 보기' },
  recentPairs: '최근에 본 관계',
  hideLine: '제목 아래 줄 숨기기',
  showLine: '제목 아래 줄 보이기',

  yourBirth: '내 출생 정보',
  yourBirthText: '생일을 보고 답해 드려요. 한 번만 알려 주시면 돼요.',
  theirBirthText: '이 사람의 생일은 이 대화에서만 써요. 내 정보는 그대로예요.',
  pairBirth: '두 사람 정보',
  pairBirthText: '두 사람의 생일을 보고 답해 드려요. 시간과 도시를 알면 더 정확해져요.',
  restarts: '저장하면 새 대화가 시작돼요.',
  other: '상대',
  nameNote: '비워 두어도 돼요.',
  saved: '저장해 둔 사람',
  pickSaved: '선택',
  youNamed: (name) => `나 (${name})`,
  change: '고치기',
  relations: {
    lover: '연인',
    crush: '썸',
    spouse: '배우자',
    engaged: '예비부부',
    ex: '헤어진 사이',
    family: '가족',
    sibling: '형제자매',
    friend: '친구',
    colleague: '동료',
    business: '사업 파트너',
    other: '기타',
  },
  noDate: ['내 생일을 넣어 주세요.', '상대의 생일을 넣어 주세요.'],
  pickCity: '도시를 목록에서 고르거나 비워 주세요.',
  save: '저장',
  saving: '저장하는 중이에요',
  startOther: '이 사람으로 대화 시작',
  startPair: '대화 시작',
  deleteBirth: '내 생일 정보 삭제',
  deleteBirthAsk: {
    title: '저장된 출생 정보를 삭제할까요?',
    text: '다음에 다시 입력해야 해요. 저장된 대화는 그대로 있어요.',
    yes: '삭제',
  },

  steps: '이렇게 진행돼요',

  chats: '지난 대화',
  newChat: '새 대화',
  thisChat: '지금 대화',
  untitled: '제목 없는 대화',
  when: { today: '오늘', week: '지난 7일', older: '그 전' },
  allChats: (n) => `대화 ${n}개 모두 보기`,
  edit: '편집',
  rename: '이름 바꾸기',
  renameChat: (name) => `‘${name}’ 이름 바꾸기`,
  remove: '삭제',
  removeChat: (name) => `‘${name}’ 삭제`,
  failed: {
    rename: '대화 이름을 바꾸지 못했어요. 다시 시도해 주세요.',
    delete: '대화를 삭제하지 못했어요. 다시 시도해 주세요.',
  },
  signInAgain: '다시 로그인해 주세요.',
  loadingChats: '지난 대화를 불러오고 있어요',
  openingChat: '대화를 열고 있어요',
  openFailed: '이 대화를 열지 못했어요.',
  chatsFailed: '지난 대화를 불러오지 못했어요.',
  noChats: '저장된 대화가 아직 없어요.',
  signInForChats: '로그인하면 대화가 저장되고 여기서 다시 볼 수 있어요.',
  signIn: '로그인',
  signOut: '로그아웃',
  signedInAs: (who) => `${who} 계정으로 로그인됨`,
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
