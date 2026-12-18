/* /2027 첫 화면 문구(ko/en 짝) — 순수 함수. 주장은 미리보기·구매 화면이 실제로 주는 것만:
   - 무료: 만나는 횟수(view.count) · 사주의 새해(입춘)를 보는 사람 시간으로 · 첫 구간 전체(StretchCard).
   - 전체: 구간마다 두 쪽의 이유 · 달마다 표시한 날(한 문장) · 달력에 넣기(Apple/Outlook/Google) ·
     생년월일 없는 공유 카드(page.tsx 의 inside 목록과 같은 항목, 개수는 출생 정보가 있어야 알아서 뺀다).
   - 가격: YEAR_REPORT_PRICE_CREDITS 그대로 표시 — 크레딧은 한 번 사는 팩(구독 없음). 그 옆에 실제 돈 한 줄
     (packCover — pricing.ts 의 그리드 팩 값, 표시만).
   - 삶의 쪽 이름은 엔진 영역 다섯(areas.ts AREA_TABLE: You · Love & people · Work & money · Home & roots ·
     Ideas & creative work)에서 돈 · 건강 말을 뺀 것(광고 안전 문구 — 건강 영역은 엔진에 없다). 구간이
     'you' 에 닿기도 하니 다섯 모두 적는다. */

import { packCoverLine } from './packCover'

type Lang = 'ko' | 'en'

export interface YearLandingCopy {
  kicker: string
  headline: string
  what: string
  cta: string
  ctaNote: string
  freeTitle: string
  free: string[]
  fullTitle: string
  full: string[]
  price: string
  /** 'Covered by the $9.99 pack (30 credits)' — pricing.ts 에서 고른 팩 값. 맞는 팩이 없으면 null. */
  priceCover: string | null
  priceNote: string
  formTitle: string
  formSubmit: string
}

export function yearLandingCopy(lang: Lang, year: number, price: number): YearLandingCopy {
  const ko = lang === 'ko'
  return {
    kicker: ko ? `나의 ${year} 달력` : `Your ${year} calendar`,
    headline: ko ? `나의 ${year}을 한 달력에` : `Your ${year}, on one calendar`,
    what: ko
      ? '한국 사주와 내 출생 차트가 삶의 같은 쪽(나·사랑과 사람·일·집·내 생각)에 닿는 몇 주를, 진짜 달력 위에 쉬운 말로 보여 드려요.'
      : 'The weeks when Korean saju and your birth chart land on the same part of your life — you, love and people, work, home, your ideas — on a real calendar, in plain words.',
    cta: ko ? '무료 미리보기 보기' : 'See my free preview',
    ctaNote: ko
      ? '생년월일·시간·도시만 있으면 돼요. 로그인은 필요 없어요.'
      : 'Just your birth date, time and city. No sign-in needed.',
    freeTitle: ko ? '무료로 보는 것' : 'Free preview',
    free: ko
      ? [
          `${year}에 사주와 내 별이 몇 번 만나는지`,
          '사주의 새해(입춘)가 내 시간대로 언제 시작하는지',
          '첫 구간 전체 — 사주 쪽과 내 별 쪽의 이유까지',
        ]
      : [
          `How many times saju and your stars meet in ${year}`,
          'When the Korean new year (Ipchun) starts, in your time zone',
          'Your first stretch in full, with the reasons from both sides',
        ],
    fullTitle: ko ? `${year} 달력 전체` : `The whole ${year} calendar`,
    full: ko
      ? [
          '두 읽기가 만나는 모든 구간 — 구간마다 이유',
          '달마다 표시한 날, 날마다 쉬운 한 문장',
          '모든 날짜를 달력에 넣기(Apple, Outlook, Google)',
          '생년월일이 없는 공유 카드',
        ]
      : [
          'Every stretch where the two readings meet, each with its reason',
          'Marked days month by month, each in one plain sentence',
          'Add-to-calendar for every date (Apple, Outlook, Google)',
          'A card to share, with no birth date on it',
        ],
    price: ko ? `${price}크레딧 · 한 번만` : `${price} credits, one time`,
    priceCover: packCoverLine(lang, price),
    priceNote: ko
      ? '구독이 아니에요. 무료 미리보기를 먼저 보고 결정하세요.'
      : 'No subscription. See your free preview first, then decide.',
    formTitle: ko ? `나의 ${year} 미리보기 — 생년 정보` : `Your ${year} preview — birth info`,
    formSubmit: ko ? '무료 미리보기 보기' : 'See my free preview',
  }
}
