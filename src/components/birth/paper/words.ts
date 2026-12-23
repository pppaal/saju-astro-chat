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
    genderNote: 'In saju it decides which way your 10-year cycles run.',
    male: 'Male',
    female: 'Female',
    city: 'City of birth',
    cityExample: 'e.g. Chicago',
    cityNote: 'You can leave this out. It gives us the right time zone.',
    cityPick: 'Pick the city from the list, so we get the right time zone.',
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
    genderNote: '사주에서 대운이 흐르는 방향을 정하는 데 써요.',
    male: '남성',
    female: '여성',
    city: '태어난 도시',
    cityExample: '예: 서울',
    cityNote: '비워 두어도 돼요. 시간대를 맞추는 데 써요.',
    cityPick: '목록에서 도시를 골라 주세요. 그래야 시간대가 맞아요.',
    cities: '도시 목록',
  },
}
