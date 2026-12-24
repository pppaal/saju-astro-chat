import type { SiteLocale } from '@/components/site/links'

interface BirthWords {
  /** The three parts of the birth date, in the order people say them. */
  month: string
  day: string
  year: string
  /** First line of each list, while nothing is chosen. */
  pick: { month: string; day: string; year: string; gender: string }
  time: string
  noTime: string
  noTimeNote: string
  gender: string
  /** Why we ask. */
  genderNote: string
  male: string
  female: string
  city: string
  cityExample: string
  /** Under the city, while it is empty. */
  cityNote: string
  /** Under the city, when it was typed but not picked. */
  cityPick: string
  /** When the list has no such city, or didn't come. */
  cityProblem: Record<'none' | 'failed', string>
  /** What the list of cities is called, for a screen reader. */
  cities: string
}

export const BIRTH_WORDS: Record<SiteLocale, BirthWords> = {
  en: {
    month: 'Birth month',
    day: 'Day',
    year: 'Year',
    pick: { month: 'Month', day: 'Day', year: 'Year', gender: 'Choose' },
    time: 'Birth time',
    noTime: 'I don’t know the time',
    noTimeNote: 'That’s fine. We count from noon and leave out what depends on the hour.',
    gender: 'Gender',
    genderNote:
      'Korean astrology reads men and women a little differently, so a few results change.',
    male: 'Male',
    female: 'Female',
    city: 'City of birth',
    cityExample: 'e.g. Chicago',
    cityNote: 'You can leave this out. It gives us the right time zone.',
    cityPick: 'Pick the city from the list, so we get the right time zone.',
    cityProblem: {
      none: 'We don’t have that city. Try a bigger one nearby.',
      failed: 'The list of cities didn’t load. Please type it again.',
    },
    cities: 'Cities',
  },
  ko: {
    month: '월',
    day: '일',
    year: '태어난 해',
    pick: { month: '월', day: '일', year: '연도', gender: '선택' },
    time: '태어난 시간',
    noTime: '시간을 몰라요',
    noTimeNote: '괜찮아요. 정오를 기준으로 계산하고, 시간에 따라 달라지는 내용은 빼 드려요.',
    gender: '성별',
    genderNote: '사주는 남녀를 조금 다르게 읽어서, 결과가 조금 달라져요.',
    male: '남성',
    female: '여성',
    city: '태어난 도시',
    cityExample: '예: 서울',
    cityNote: '비워 두어도 돼요. 시간대를 맞추는 데 써요.',
    cityPick: '목록에서 도시를 골라 주세요. 그래야 시간대가 맞아요.',
    cityProblem: {
      none: '목록에 없는 도시예요. 가까운 큰 도시를 골라 주세요.',
      failed: '도시 목록을 불러오지 못했어요. 다시 입력해 주세요.',
    },
    cities: '도시 목록',
  },
}

interface StartWords {
  /** While the result is on its way. */
  opening: string
  name: string
  nameNote: string
  /** Under the button: how long it takes, and what happens to the birthday. */
  soon: string
  kept: string
  /** The same for somebody signed in. */
  keptInProfile: string
  /** The same when the birthday to correct may be somebody else's. */
  notKept: string
  /** Before the names of the people somebody saved. */
  people: string
  /** The heading of what comes out of it. */
  get: string
  edit: { title: string; lead: string }
  failed: string
  link: string
}

/** The page that asks for a birthday before it can show anything. */
export const START_WORDS: Record<SiteLocale, StartWords> = {
  en: {
    opening: 'Opening your reading',
    name: 'Name',
    nameNote: 'You can leave this out.',
    soon: 'It opens in a few seconds.',
    kept: 'We keep your birthday on this device, so you won’t have to type it again.',
    keptInProfile:
      'We keep your birthday on this device and in your profile, so you won’t have to type it again.',
    notKept: 'These details won’t be saved as your own.',
    people: 'Or open it for somebody you saved:',
    get: 'What you’ll get',
    edit: {
      title: 'Correct your birth details',
      lead: 'Change what’s wrong, and open your reading again.',
    },
    failed:
      'Last time we couldn’t build this page with your saved details. That was a problem on our side. Check them and try again.',
    link: 'We couldn’t read the birth details in this link. Please check them below.',
  },
  ko: {
    opening: '풀이를 여는 중이에요',
    name: '이름',
    nameNote: '비워 두어도 돼요.',
    soon: '몇 초면 열려요.',
    kept: '다시 입력하지 않아도 되게 이 기기에 저장해 둬요.',
    keptInProfile: '다시 입력하지 않아도 되게 이 기기와 내 프로필에 저장해 둬요.',
    notKept: '이 정보는 내 정보로 저장하지 않아요.',
    people: '저장해 둔 사람으로 볼 수도 있어요.',
    get: '이런 걸 볼 수 있어요',
    edit: {
      title: '출생 정보 고치기',
      lead: '틀린 곳을 고치고 풀이를 다시 열어 보세요.',
    },
    failed:
      '지난번엔 저장된 정보로 이 화면을 만들지 못했어요. 저희 쪽 문제였어요. 정보를 확인하고 다시 보내 주세요.',
    link: '이 링크의 생년월일 정보를 읽지 못했어요. 아래에서 확인해 주세요.',
  },
}
