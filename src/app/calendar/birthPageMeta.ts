/* ============================================================
   /calendar · /destiny · /integrated-report 검색 메타 (감사 ui-run-22)
   ───────────────────────────────────────────────────────────
   출생 쿼리(?date=&name=&place=…) 보기는 다른 사람의 개인 결과라 색인하지
   않는다(robots noindex). canonical 은 맨 경로, 제목은 화면 이름 — 예전엔
   generateMetadata 가 없어 'index, follow' + 사이트 루트 canonical + 일반
   사이트 제목이었다.

   Each title says what people type ("destiny calendar by birth date") and what the page shows.
   The root layout adds " | DestinyPal". Keep a title with that ending under about 60 letters and a
   description under about 155, or Google cuts the end off.
   ============================================================ */

import type { Metadata } from 'next'
import { generateLocalizedMetadata } from '@/components/seo/SEO'

type SP = Record<string, string | string[] | undefined>

/** 출생 쿼리 키 — parseBirthOverrideQuery 가 읽는 것과 같다. */
export const BIRTH_QUERY_KEYS = [
  'date',
  'time',
  'tu',
  'lat',
  'lng',
  'tz',
  'gender',
  'place',
  'name',
] as const

const one = (v: string | string[] | undefined): string | undefined => (Array.isArray(v) ? v[0] : v)

/** 출생 쿼리가 하나라도 있으면 true — 그런 URL 은 개인 결과라 색인하지 않는다. */
export function hasBirthQuery(sp: SP): boolean {
  return BIRTH_QUERY_KEYS.some((k) => {
    const v = one(sp[k])
    return typeof v === 'string' && v.trim() !== ''
  })
}

/** /calendar 링크 미리보기 — 예시 달 칸(src/app/calendar/opengraph-image.tsx, 개인 데이터 없음). */
export const CALENDAR_OG_IMAGE = '/calendar/opengraph-image'

const COPY = {
  calendar: {
    path: '/calendar',
    og: CALENDAR_OG_IMAGE,
    en: {
      title: 'Destiny Calendar by Birth Date, Free',
      description:
        'Your good days and take-it-easy days this month, from your birth date, by Korean saju and Western astrology, each with its reason. Free, no sign-in.',
      keywords: ['destiny calendar', 'good days by birth date', 'saju calendar', 'DestinyPal'],
    },
    ko: {
      title: '생년월일로 보는 운세 달력, 무료',
      description:
        '생년월일로 이번 달의 좋은 날과 쉬어 갈 날을 짚어 드려요. 한국 사주와 서양 점성술로 보고, 날마다 이유도 알려 드려요. 무료이고 로그인은 필요 없어요.',
      keywords: ['운세 달력', '좋은 날', '사주 달력', 'DestinyPal'],
    },
  },
  destiny: {
    path: '/destiny',
    og: '/og/destiny',
    en: {
      title: 'Destiny Timeline by Birth Date: 10-Year Cycles',
      description:
        'Your life on one curve: 10-year cycles and your next turning point, worked out from your birth date by Korean saju and astrology. Free, no sign-in.',
      keywords: ['destiny timeline', '10-year luck cycle', 'saju', 'birth chart', 'DestinyPal'],
    },
    ko: {
      title: '생년월일로 보는 인생 흐름: 10년 대운',
      description:
        '내 인생을 곡선 하나로. 10년마다 바뀌는 흐름과 다음 전환점을 생년월일로 계산해요. 무료이고 로그인은 필요 없어요.',
      keywords: ['인생 흐름', '대운', '사주', '출생 차트', 'DestinyPal'],
    },
  },
  report: {
    path: '/integrated-report',
    og: '/og/integrated-report',
    en: {
      title: 'Free Saju Reading: Korean Destiny by Birth Date',
      description:
        'Your birth date read two ways: Korean saju (the Four Pillars of Destiny) and your Western birth chart, side by side. Free, no sign-in.',
      keywords: [
        'free saju reading',
        'korean destiny reading',
        'four pillars of destiny',
        'birth chart',
        'DestinyPal',
      ],
    },
    ko: {
      title: '생년월일로 보는 무료 사주 풀이',
      description:
        '생년월일 하나를 두 가지로 읽어 드려요. 한국 사주와 서양 출생 차트를 나란히. 무료이고 로그인은 필요 없어요.',
      keywords: ['무료 사주', '사주 풀이', '사주팔자', '출생 차트', 'DestinyPal'],
    },
  },
} as const

export function birthPageMetadata(page: keyof typeof COPY, sp: SP, locale: 'ko' | 'en'): Metadata {
  const c = COPY[page]
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'
  const meta = generateLocalizedMetadata(
    {
      en: { ...c.en, keywords: [...c.en.keywords] },
      ko: { ...c.ko, keywords: [...c.ko.keywords] },
      canonicalUrl: `${baseUrl}${c.path}`,
      // 파일 OG(opengraph-image)는 이 단계 메타가 images 를 안 줄 때만 붙는데, generateLocalizedMetadata 는
      // 늘 기본 이미지를 준다 — 그래서 경로를 직접 넘긴다. 출생 쿼리 URL 도 같은 예시 그림이다.
      ogImage: c.og,
    },
    locale
  )
  return hasBirthQuery(sp) ? { ...meta, robots: { index: false, follow: false } } : meta
}
