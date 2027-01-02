/* /2027 첫 화면 문구(ko/en 짝) — 순수 함수. 주장은 미리보기·구매 화면이 실제로 주는 것만:
   - 무료: 사주의 새해(입춘)를 보는 사람 시간으로 · 첫 중요한 몇 주 전체(FirstWeeksCard) · 해 막대의 자리와
     개수(view.strip · view.count) · 새해와 첫 몇 주를 담은 카드(Year2027Card — 성장 계획 #5, 주인 결정으로
     무료). 영어는 'stretch' 대신 'key weeks'(성장 계획 #6).
   - 폼 위 한 줄(ipchunLine): 입춘 순간(엔진 · 출생 정보 없음)을 기기 존의 시계로.
   - 전체: 구간마다 두 쪽의 이유 · 달마다 표시한 날(한 문장) · 달력에 넣기(Apple/Outlook/Google)
     (page.tsx 의 inside 목록과 같은 항목, 개수는 출생 정보가 있어야 알아서 뺀다). 공유 카드는 이제 무료
     쪽이라 이 목록에서 뺐다(글만 — 산 리포트가 담는 것은 그대로).
   - 가격: YEAR_REPORT_PRICE_CREDITS 그대로 표시 — 크레딧은 한 번 사는 팩(구독 없음). 그 옆에 실제 돈 한 줄
     (packCover — pricing.ts 의 그리드 팩 값, 표시만).
   - 삶의 쪽 이름은 엔진 영역 다섯(areas.ts AREA_TABLE: You · Love & people · Work & money · Home & roots ·
     Ideas & creative work)에서 돈 · 건강 말을 뺀 것(광고 안전 문구 — 건강 영역은 엔진에 없다). 구간이
     'you' 에 닿기도 하니 다섯 모두 적는다. */

import type { NewYearClock } from '@/lib/destiny/yearReport/newYearClock'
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
    kicker: ko ? `나의 ${year} 운세 달력` : `Your ${year} destiny calendar`,
    headline: ko ? `나의 ${year}을 한 달력에` : `Your ${year}, on one calendar`,
    what: ko
      ? '한국 사주와 내 서양 출생 차트가 삶의 같은 쪽(나·사랑과 사람·일·집·내 생각)에 닿는 몇 주를, 진짜 달력 위에 쉬운 말로 보여 드려요.'
      : 'The weeks when Korean saju and your Western birth chart land on the same part of your life — you, love and people, work, home, your ideas — on a real calendar, in plain words.',
    cta: ko ? '무료 미리보기 보기' : 'See my free preview',
    ctaNote: ko
      ? '생년월일·시간·도시만 있으면 돼요. 로그인은 필요 없어요.'
      : 'Just your birth date, time and city. No sign-in needed.',
    freeTitle: ko ? '무료로 보는 것' : 'Free preview',
    free: ko
      ? [
          '사주의 새해(입춘)가 내 시간대로 언제 시작하는지',
          '첫 중요한 몇 주 전체 — 사주 쪽과 내 별 쪽의 이유까지',
          `${year}에 중요한 몇 주가 어디에, 몇 번 있는지`,
          '새해와 첫 중요한 몇 주를 담은 카드 — 이름 · 생년월일 없이',
        ]
      : [
          'When the Korean new year (Ipchun) starts, in your time zone',
          'Your first key weeks in full, with the reasons from both sides',
          `Where your key weeks fall in ${year}, and how many there are`,
          'A card with your new year and first key weeks, with no name or birth date on it',
        ],
    fullTitle: ko ? `${year} 달력 전체` : `The whole ${year} calendar`,
    full: ko
      ? [
          '두 읽기가 만나는 모든 중요한 몇 주 — 각각의 이유',
          '달마다 표시한 날, 날마다 쉬운 한 문장',
          '모든 날짜를 달력에 넣기(Apple, Outlook, Google)',
        ]
      : [
          'All your key weeks, each with the reason from both sides',
          'Marked days month by month, each in one plain sentence',
          'Add-to-calendar for every date (Apple, Outlook, Google)',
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

/** 무료 결과 맨 위의 한 줄(YearOffer) — 전체 달력이 무엇이고 얼마인지, 그리고 구매 카드로 내려가는 말. */
export interface YearOfferWords {
  what: string
  cost: string
  jump: string
}

/** 값을 덮는 팩이 없으면 null — 살 수 없는 것은 말하지 않는다. */
export function yearOfferWords(lang: Lang, year: number, price: number): YearOfferWords | null {
  const cover = packCoverLine(lang, price)
  if (!cover) return null
  return lang === 'ko'
    ? {
        what: `${year}년의 중요한 몇 주와 표시한 날 전체가 ${price}크레딧이에요.`,
        cost: `${cover}.`,
        jump: '무엇을 받는지 보기',
      }
    : {
        what: `All your key weeks and marked days of ${year} are ${price} credits.`,
        cost: `${cover}.`,
        jump: 'See what you get',
      }
}

/** 폼 위 입춘 한 줄의 조각 — when 은 굵게. 'The Korean new year starts **Wed, Feb 3, 8:46 PM** your time (Eastern time).' */
export interface IpchunLine {
  before: string
  when: string
  after: string
  /** 입춘을 한 번, 쉬운 말로. */
  note: string
}

/**
 * /2027 첫 화면의 입춘 한 줄(성장 계획 #6) — 엔진의 입춘 순간을 보는 사람의 시계로 읽은 값(newYearClockIn)만
 * 쓴다. 출생 정보는 없다: 누구에게나 같은 순간, 시계만 다르다.
 */
export function ipchunLine(lang: Lang, clock: NewYearClock): IpchunLine {
  if (lang === 'ko')
    return {
      before: '한국 사주의 새해는 내 시간으로 ',
      when: `${clock.date} ${clock.time}`,
      after: `에 시작돼요(${clock.zone}).`,
      note: '1월 1일이 아니에요. 한국 사주는 봄이 시작되는 날, 입춘에 해를 바꿔요.',
    }
  return {
    before: 'The Korean new year starts ',
    when: `${clock.date}, ${clock.time}`,
    after: ` your time (${clock.zone}).`,
    note: 'Not Jan 1. Korean saju turns the year at Ipchun, the first day of spring.',
  }
}

/**
 * 구매 카드(UnlockYearReport)의 '열면 받는 것' 목록 — 개수는 이 사람의 엔진 달력(preview.counts)에서.
 * 산 리포트가 담는 것은 바꾸지 않는다: 말만(영어는 'stretch' 대신 'key weeks' — 성장 계획 #6).
 */
export function yearInsideList(
  lang: Lang,
  c: { more: number; calls: number; days: number }
): string[] {
  const L = (ko: string, en: string) => (lang === 'ko' ? ko : en)
  return [
    ...(c.more > 0
      ? [
          L(
            `중요한 몇 주 ${c.more}번 더 — 각각 사주 쪽과 내 별 쪽의 이유`,
            `${c.more} more ${c.more === 1 ? 'set of key weeks' : 'sets of key weeks'}, each with the reason from saju and from your stars`
          ),
        ]
      : []),
    ...(c.calls > 0
      ? [
          L(
            `내가 정하는 구간 ${c.calls}개 — 한 읽기만 바쁜 때`,
            `${c.calls} ${c.calls === 1 ? 'set' : 'sets'} of “your call” weeks, where only one reading is busy`
          ),
        ]
      : []),
    L(
      `표시한 날 ${c.days}개 — 달마다, 날마다 쉬운 한 문장`,
      `${c.days} marked days, month by month, each in one plain sentence`
    ),
    L(
      '모든 날짜를 달력에 넣기(Apple, Outlook, Google)',
      'Add-to-calendar for every date (Apple, Outlook, Google)'
    ),
  ]
}
