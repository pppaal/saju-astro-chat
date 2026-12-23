// Why the readings here are different. The other words of this page are in src/i18n/locales (pricing.*).
import type { SiteLocale } from '@/components/site/links'
import type { Point } from '@/components/site/Points'

export const WHY_DIFFERENT: Record<
  SiteLocale,
  { title: string; lead: string; points: readonly Point[] }
> = {
  en: {
    title: 'Not an AI guessing — a verified engine computing',
    lead: 'The code computes your four-pillars, luck cycles and natal chart deterministically first — the AI only turns that judgment into warm, readable language.',
    points: [
      {
        art: 'wheel',
        title: 'Deterministic engine',
        text: 'The same chart always yields the same reading — not mood-of-the-day output.',
      },
      {
        art: 'star',
        title: 'Real astronomy',
        text: 'Solar terms & true solar time to the minute; charts from Swiss Ephemeris.',
      },
      {
        art: 'rings',
        title: 'Saju × astrology cross-check',
        text: 'The code surfaces where the two systems reinforce or contradict each other.',
      },
    ],
  },
  ko: {
    title: 'AI가 찍어주는 게 아니라, 엔진이 계산합니다',
    lead: '사주팔자·대운, 별자리 차트를 코드가 먼저 결정론적으로 판정하고, AI는 그 결과를 따뜻하고 읽기 쉽게 풀어줄 뿐입니다.',
    points: [
      {
        art: 'wheel',
        title: '결정론 엔진',
        text: '같은 사주는 언제 봐도 같은 판정. 그날 기분 따라 안 바뀝니다.',
      },
      {
        art: 'star',
        title: '실제 천문 계산',
        text: '24절기·진태양시까지 분 단위. 별자리는 스위스 천체력 기반.',
      },
      {
        art: 'rings',
        title: '사주 × 별자리 교차검증',
        text: '두 체계가 서로 보강·상충하는 지점까지 코드가 짚어줍니다.',
      },
    ],
  },
}
