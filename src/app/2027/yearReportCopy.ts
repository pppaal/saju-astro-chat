/**
 * The words of /2027 while the new yearly report is on sale (TWO_REPORTS on), English and Korean side
 * by side. What the page says about a person comes from lib/destiny/twoReports; here is only what stands
 * around it. Nothing is promised that a report may not have: the list of what is inside is made from the
 * person's own report (how many days, which parts). Never "only yours": friends will compare.
 */
import type { InLanguage } from '@/lib/destiny/twoReports/inLanguage'
import type { PartId, YearFree } from '@/lib/destiny/twoReports/types'
import { yearLandingCopy, type YearLandingCopy } from './yearLandingCopy'

type Lang = 'ko' | 'en'
const pick = (lang: Lang) => (ko: string, en: string) => (lang === 'ko' ? ko : en)

export interface YearReportLandingCopy extends YearLandingCopy {
  /** What the twelve portraits show, for somebody who does not see them. */
  facesAlt: string
  /** For readers who are not looking for anybody. */
  others: string
}

/** The first screen without a birthday. Price, pack line and price note are those of before. */
export function yearReportLandingCopy(
  lang: Lang,
  year: number,
  price: number
): YearReportLandingCopy {
  const L = pick(lang)
  return {
    ...yearLandingCopy(lang, year, price),
    kicker: L(`나의 ${year}년`, `Your ${year}`),
    headline: L(
      `내 ${year}년에는 이\u00a0중 누가 있을까요?`,
      `Which of these faces is in your ${year}?`
    ),
    what: L(
      '생일을 넣으면 출생 차트가 가리키는 얼굴을 고르고, 언제 만나기 쉬운지와 그 이유를 알려 드려요.',
      'Enter your birthday. We pick the face your birth chart points to, tell you which month to look, and why.'
    ),
    cta: L('내 결과 무료로 보기', 'See mine, free'),
    ctaNote: L(
      '생년월일, 태어난 시간과 도시만 있으면 돼요. 로그인은 필요 없어요.',
      'Just your birth date, time and city. No sign-in needed.'
    ),
    facesAlt: L('판화로 그린 열두 사람의 얼굴.', 'Twelve portraits, printed in ink.'),
    others: L(
      '만나는 사람이 있으면 둘을 위한 글이 나와요. 19살 미만이면 학교와 친구 이야기예요.',
      'With someone? You get a version for the two of you. Under 19, it is about school and friends.'
    ),
    freeTitle: L('무료로 보는 것', 'Free'),
    free: [
      L('얼굴 그림(태어난 시간이 있을 때)', 'The face, if you know your birth time'),
      L('눈여겨볼 달', 'The month to look'),
      L('왜 그런지, 쉬운 말로', 'Why, in everyday words'),
    ],
    fullTitle: L(`${year} 리포트 전체`, `The whole ${year} report`),
    full: [
      L('정확한 날짜', 'The exact days'),
      L('장면 하나: 어디서, 무엇을 물어볼지', 'One scene: where it happens, and what to ask'),
      L('달마다 할 일 하나, 할 말까지', 'One thing to do each month, with the words to say'),
      L(
        '모든 날짜를 캘린더에 넣기(Apple, Outlook, Google)',
        'Every date for your calendar app (Apple, Outlook, Google)'
      ),
    ],
    formTitle: L(`나의 ${year}년: 생년 정보`, `Your ${year}: birth info`),
    formSubmit: L('내 결과 무료로 보기', 'See mine, free'),
  }
}

/** Everything on the free page that does not come from the report itself. */
export function yearFreeWords(lang: Lang, year: number) {
  const L = pick(lang)
  return {
    seeDay: L('정확한 날짜 받기', 'Get the exact day'),
    seeDates: L('정확한 날짜 받기', 'Get the exact dates'),
    openOwn: L(`내 ${year} 리포트 열기`, `Open your ${year} report`),
    haveOwn: L('이 생일의 리포트가 이미 있어요.', 'You already have the report for this birthday.'),
    toWith: L('만나는 사람이 있어요? 둘의 글 보기', 'With someone? See that version'),
    toSingle: L('혼자예요? 만날 사람 보기', 'Single? See who to meet'),
    askFriend: L('친구에게 물어보기: 이 사람 누구야?', 'Ask a friend: who is this?'),
    askFriendWho: L('친구에게 물어보기: 누구 소개해 줄래?', 'Ask a friend: who should I meet?'),
    oneLine: L('리포트에 있는 한 줄, 나에 대해서:', 'One line from your report, about you:'),
    opensWith: L('리포트는 이렇게 시작해요:', 'Your report opens with this:'),
    getAll: L(`나의 ${year} 리포트 전체 받기`, `Get your whole ${year} report`),
    working: L('리포트를 만드는 중…', 'Making your report…'),
    saved: L(`계정에 보관된 ${year} 리포트 보기`, `See the ${year} reports saved to your account`),
    calendar: L('이달의 날도 무료로 보기', "See this month's days, free"),
  }
}

const PART_WORDS: Record<PartId, { en: string; ko: string }> = {
  person: { en: 'the person', ko: '그 사람' },
  together: { en: 'the two of you', ko: '둘 사이' },
  work: { en: 'work', ko: '일' },
  you: { en: 'one habit of yours', ko: '내 습관 하나' },
  hard: { en: 'the hard weeks', ko: '힘든 몇 주' },
  before: { en: 'someone from before', ko: '예전 사람' },
}

const inOneLine = (names: string[]) =>
  names.length < 3
    ? names.join(' and ')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/** What the report on sale has inside, for this person and this version. */
export function yearReportInside(
  lang: Lang,
  { version, days, parts }: InLanguage<Pick<YearFree, 'version' | 'days' | 'parts'>>
): string[] {
  const L = pick(lang)
  const names = parts.map((id) =>
    version === 'young' && id === 'work' ? { en: 'school', ko: '학교' } : PART_WORDS[id]
  )
  const more = days - 1
  return [
    ...(days === 0
      ? []
      : version === 'young'
        ? [L('학교에서 말하기 좋은 정확한 날짜', 'The exact dates to speak up at school')]
        : [
            more > 0
              ? L(`정확한 날짜, 그리고 좋은 날 ${more}일 더`, `The exact day, and ${more} more`)
              : L('정확한 날짜', 'The exact day'),
            version === 'with'
              ? L('그날 저녁에 물어볼 말', 'What to ask that evening, and what to listen for')
              : L(
                  '장면 하나: 어디서 만나고, 무엇을 물어볼지',
                  'The scene: where you meet, and one question to ask'
                ),
          ]),
    L('달마다 할 일 하나, 할 말까지', 'One thing to do each month, with the words to say'),
    L(`그리고: ${names.map((n) => n.ko).join(', ')}`, `Also: ${inOneLine(names.map((n) => n.en))}`),
    L(
      '모든 날짜를 캘린더에 넣기(Apple, Outlook, Google)',
      'Every date for your calendar app (Apple, Outlook, Google)'
    ),
  ]
}

/** Title and description for search and link previews. */
export function yearReportMeta(year: number) {
  return {
    en: {
      title: `Your ${year} Report`,
      description: `Enter your birthday. See the face your birth chart points to, which month of ${year} to look, and why. From Korean saju and Western astrology. The first part is free.`,
      keywords: [`${year} horoscope`, `Fire Goat ${year}`, `saju ${year}`, 'DestinyPal'],
    },
    ko: {
      title: `나의 ${year} 리포트`,
      description: `생일을 넣으면 출생 차트가 가리키는 얼굴, ${year}년의 어느 달인지, 그 이유를 볼 수 있어요. 사주와 서양 점성술로 계산해요. 첫 부분은 무료예요.`,
      keywords: [`${year} 운세`, '정미년', `${year} 사주`, 'DestinyPal'],
    },
  }
}

/** The picture a messenger shows for the link: no birthday, the same for everybody. */
export function yearReportOgText(lang: Lang, year: number) {
  const L = pick(lang)
  return {
    alt: L(`내 ${year}년에는 이 중 누가 있을까요?`, `Which of these faces is in your ${year}?`),
    headline: L(
      `내 ${year}년에는 이 중 누가 있을까요?`,
      `Which of these faces is in your\u00a0${year}?`
    ),
    sub: L(
      '생일을 넣으면 얼굴과 달, 이유가 나와요.',
      'Enter your birthday: the face, the month, and why.'
    ),
    cta: L(`무료 · destinypal.com/${year}`, `Free · destinypal.com/${year}`),
  }
}
