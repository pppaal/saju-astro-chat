// What the server writes on /pricing. Its other words are in src/i18n/locales (pricing.*).
import type { SiteLocale } from '@/components/site/links'
import type { Point } from '@/components/site/Points'
import { CREDIT_COSTS } from '@/lib/config/creditCosts'
import { YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'

interface PricingWords {
  /** `year`: only while /2027 is on sale, `yearReport` instead of it with the new report (TWO_REPORTS). */
  credits: Record<'title' | 'uses' | 'year' | 'yearReport' | 'free' | 'lasting', string>
  why: { title: string; lead: string; points: readonly Point[] }
}

export const PRICING_WORDS: Record<SiteLocale, PricingWords> = {
  en: {
    credits: {
      title: 'How credits work',
      uses: 'What a credit buys',
      year: `Your whole ${YEAR_REPORT_TARGET_YEAR} calendar costs ${CREDIT_COSTS.yearReport} credits, once.`,
      yearReport: `Your whole ${YEAR_REPORT_TARGET_YEAR} report costs ${CREDIT_COSTS.yearReport} credits, once.`,
      free: 'What’s free',
      lasting: 'How long credits last',
    },
    why: {
      title: 'Worked out, not guessed',
      lead: 'Our code works out your charts and the dates first. Then an AI puts them into plain words and answers your question.',
      points: [
        {
          art: 'wheel',
          title: 'Same birthday, same chart',
          text: 'The rules are fixed. The same birth details always give the same chart and the same dates.',
        },
        {
          art: 'star',
          title: 'The real sky',
          text: 'The places of the Sun, the Moon and the planets come from the Swiss Ephemeris, a well-known set of astronomical tables.',
        },
        {
          art: 'rings',
          title: 'Two traditions, side by side',
          text: 'We compare saju and Western astrology, and tell you where they agree and where they don’t.',
        },
      ],
    },
  },
  ko: {
    credits: {
      title: '크레딧은 이렇게 써요',
      uses: '크레딧으로 할 수 있는 것',
      year: `나의 ${YEAR_REPORT_TARGET_YEAR} 달력 전체는 ${CREDIT_COSTS.yearReport}크레딧이고, 한 번만 내요.`,
      yearReport: `나의 ${YEAR_REPORT_TARGET_YEAR} 리포트 전체는 ${CREDIT_COSTS.yearReport}크레딧이고, 한 번만 내요.`,
      free: '무료로 볼 수 있는 것',
      lasting: '크레딧 유효 기간',
    },
    why: {
      title: '짐작하지 않고 계산해요',
      lead: '먼저 코드가 차트와 날짜를 계산해요. 그다음 AI가 쉬운 말로 옮겨 질문에 답해요.',
      points: [
        {
          art: 'wheel',
          title: '생일이 같으면 차트도 같아요',
          text: '규칙이 정해져 있어요. 출생 정보가 같으면 차트와 날짜도 늘 똑같이 나와요.',
        },
        {
          art: 'star',
          title: '실제 하늘 그대로',
          text: '해와 달, 행성의 위치는 널리 쓰이는 천문 계산표인 스위스 천체력에서 가져와요.',
        },
        {
          art: 'rings',
          title: '두 전통을 나란히',
          text: '사주와 서양 점성술을 비교해서, 서로 맞는 점과 다른 점을 알려 드려요.',
        },
      ],
    },
  },
}
