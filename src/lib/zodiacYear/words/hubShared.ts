/** What the hub says every year. The part that belongs to one year is in words/<year>/hub.ts. */
import type { Locale } from '../format'

export interface HubShared {
  /** Under the three leaves. */
  leaves: { saju: string; china: string; korea: string }
  animals: string
  starts: { title: string; columns: readonly [string, string, string]; note: string }
  cities: Record<
    'newYork' | 'chicago' | 'denver' | 'losAngeles' | 'honolulu' | 'beijing' | 'seoul',
    string
  >
  january: string
  korea: (year: number) => string
  split: readonly [string, string, string]
  digits: { title: string; note: string }
  samjae: {
    title: string
    text: string
    columns: readonly [string, string]
    note: string
    years: (first: number, last: number) => string
  }
  seollal: string
  goatSheep: { title: string; text: string }
  how: { title: string; months: string; days: string; limits: string }
  sources: { title: string; text: (day: string) => string }
  more: {
    title: string
    today: string
    todayNote: string
    pairs: string
    pairsNote: string
    saju: string
    sajuNote: string
    calendar: string
    calendarNote: string
  }
}

export const HUB: Record<Locale, HubShared> = {
  en: {
    leaves: { saju: 'By saju', china: 'US and China', korea: 'Korea' },
    animals: 'The twelve, one by one',
    starts: {
      title: 'When does it start where you live?',
      columns: ['City', 'Day', 'Time'],
      note: 'Start of the year by saju. Lunar New Year goes by the day alone: it starts at midnight.',
    },
    cities: {
      newYork: 'New York',
      chicago: 'Chicago',
      denver: 'Denver',
      losAngeles: 'Los Angeles',
      honolulu: 'Honolulu',
      beijing: 'Beijing',
      seoul: 'Seoul',
    },
    january: 'Born in January or February?',
    korea: (year) => `Why Korea is a day later in ${year}`,
    split: ['Year', 'US and China', 'Korea'],
    digits: {
      title: 'What the last digit of your birth year adds',
      note: 'Born in January or early February? Take the digit of the year before.',
    },
    samjae: {
      title: 'Samjae, the three quiet years',
      text: 'Samjae means “three misfortunes”. By old Korean belief they come to every animal once in twelve years and stay for three, so people take those years quietly. We read it as a custom, not a warning. It comes to three animals at a time.',
      columns: ['Animals', 'Their samjae'],
      note: 'We count from the start of the saju year. Some families count from the lunar new year.',
      years: (first, last) => `${first} to ${last}`,
    },
    seollal: 'How Korea keeps the day',
    goatSheep: {
      title: 'Goat, sheep or ram?',
      text: 'The old word covers all three, so every list is right. Korea pictures a sheep, most American lists say goat. Some of our own older pages say Sheep too. It’s the same animal and the same year.',
    },
    how: {
      title: 'How we work it out',
      months:
        'In saju, any two of the twelve animals stand in a fixed relation: fixed partners, a trio, straight across the circle, or one of a few in between. Every month has an animal of its own, so that relation gives each month its word, from “Goes with you” to “Go easy”. Our daily pages use the same table.',
      days: 'Every day has an animal too. The three days to use are the first weekend days in your three best months whose animal goes with yours. The day to go easy is the first one, in the month that faces you, that belongs to that month’s own animal. We skip the big holidays for it, Korea’s Seollal and Chuseok too.',
      limits:
        'All of this looks at the year you were born and nothing else. About one person in twelve shares your animal. Your own chart also uses the month, the day and the hour, and it can say something else.',
    },
    sources: {
      title: 'Where this comes from',
      text: (day) =>
        `All dates and times are worked out from the position of the sun and the moon. We checked them against two other calendar programs on ${day}. For customs and days off we lean on these pages:`,
    },
    more: {
      title: 'Read on',
      today: 'Today for all twelve animals',
      todayNote: 'New every day',
      pairs: 'Two animals together',
      pairsNote: 'All 78 pairs',
      saju: 'What saju is',
      sajuNote: 'The Korean way to read a birth date',
      calendar: 'Your free calendar',
      calendarNote: 'Goes by your whole birthday',
    },
  },
  ko: {
    leaves: { saju: '사주', china: '미국과 중국', korea: '한국' },
    animals: '열두 띠, 하나씩',
    starts: {
      title: '내가 사는 곳에서는 언제 시작할까요?',
      columns: ['도시', '날', '시각'],
      note: '사주로 해가 시작하는 때예요. 음력설은 날짜만 따져서 밤 12시에 시작해요.',
    },
    cities: {
      newYork: '뉴욕',
      chicago: '시카고',
      denver: '덴버',
      losAngeles: '로스앤젤레스',
      honolulu: '호놀룰루',
      beijing: '베이징',
      seoul: '서울',
    },
    january: '1월이나 2월에 태어났나요?',
    korea: (year) => `${year}년에 한국이 하루 늦은 이유`,
    split: ['해', '미국과 중국', '한국'],
    digits: {
      title: '태어난 해의 끝자리가 더해 주는 것',
      note: '1월이나 2월 초에 태어났다면 한 해 앞의 끝자리를 보세요.',
    },
    samjae: {
      title: '삼재, 조용히 지내는 세 해',
      text: '삼재는 세 가지 재난이라는 뜻이에요. 옛사람들은 어느 띠에게나 열두 해에 한 번 찾아와 세 해를 머문다고 믿었고, 그 세 해를 조용히 보냈어요. 우리는 경고가 아니라 풍습으로 읽어요. 한 번에 세 띠에게 와요.',
      columns: ['띠', '삼재'],
      note: '우리는 사주의 해가 시작하는 때부터 세요. 음력설부터 세는 집도 있어요.',
      years: (first, last) => `${first}년부터 ${last}년`,
    },
    seollal: '한국은 이날을 어떻게 보낼까요?',
    goatSheep: {
      title: '염소일까요, 양일까요?',
      text: '옛말은 염소와 양을 모두 가리켜서 어느 띠 표나 맞아요. 한국은 양을 떠올리고, 미국의 띠 표는 대개 염소라고 해요. 우리의 오래된 글 가운데에도 Sheep이라고 적은 것이 있어요. 같은 동물, 같은 해예요.',
    },
    how: {
      title: '어떻게 계산하나요?',
      months:
        '사주에서는 열두 동물 가운데 어느 둘이나 정해진 관계가 있어요. 하나뿐인 짝, 삼합, 맞은편, 그리고 그 사이의 몇 가지예요. 달마다 동물이 하나씩 있으니, 그 관계가 “잘 맞아요”에서 “천천히”까지 달의 말을 정해요. 오늘의 운세도 같은 표를 써요.',
      days: '날에도 저마다 동물이 있어요. 쓸 날 셋은 가장 좋은 세 달에서 나와 잘 맞는 동물의 첫 주말이에요. 천천히 갈 날은 나와 마주 서는 달에서 그 달과 같은 동물의 첫날이에요. 큰 공휴일은 건너뛰고, 한국의 설날과 추석도 피해요.',
      limits:
        '이 모든 것은 태어난 해만 본 것이에요. 열두 사람 가운데 한 사람은 나와 같은 띠예요. 내 사주는 달과 날과 시까지 함께 보고, 다른 이야기를 할 수도 있어요.',
    },
    sources: {
      title: '어디에서 온 내용인가요',
      text: (day) =>
        `모든 날짜와 시각은 해와 달의 위치로 계산했어요. ${day}에 다른 달력 프로그램 두 가지와 맞춰 보았어요. 풍습과 쉬는 날은 이 글들을 따랐어요.`,
    },
    more: {
      title: '더 읽기',
      today: '열두 띠 오늘의 운세',
      todayNote: '날마다 새로워요',
      pairs: '두 띠가 만나면',
      pairsNote: '78가지 짝 모두',
      saju: '사주란 무엇일까요',
      sajuNote: '태어난 날을 읽는 한국의 방식',
      calendar: '나의 무료 달력',
      calendarNote: '생년월일 전체로 봐요',
    },
  },
}
