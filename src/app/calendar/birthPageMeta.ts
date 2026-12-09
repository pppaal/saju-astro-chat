/* ============================================================
   /calendar · /destiny 검색 메타 (감사 ui-run-22)
   ───────────────────────────────────────────────────────────
   출생 쿼리(?date=&name=&place=…) 보기는 다른 사람의 개인 결과라 색인하지
   않는다(robots noindex). canonical 은 맨 경로, 제목은 화면 이름 — 예전엔
   generateMetadata 가 없어 'index, follow' + 사이트 루트 canonical + 일반
   사이트 제목이었다.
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

const COPY = {
  calendar: {
    path: '/calendar',
    en: {
      title: 'Fortune Calendar',
      description:
        'Good days, caution days and key days this month, computed from your saju and birth chart together — with the reason behind each day.',
      keywords: ['fortune calendar', 'saju calendar', 'good days', 'astrology', 'DestinyPal'],
    },
    ko: {
      title: '운세 달력',
      description:
        '사주와 출생 차트를 함께 계산해 이달의 좋은 날 · 조심할 날 · 큰 날을 짚어요. 날마다 왜 그런지도 보여 줘요.',
      keywords: ['운세 달력', '운세 캘린더', '좋은 날', '사주', 'DestinyPal'],
    },
  },
  destiny: {
    path: '/destiny',
    en: {
      title: 'Life Flow',
      description:
        'Your life shape, 10-year cycles and next life turn, computed from your saju and birth chart together.',
      keywords: ['life flow', 'saju 10-year cycle', 'daeun', 'birth chart', 'DestinyPal'],
    },
    ko: {
      title: '인생 흐름',
      description: '사주와 출생 차트로 인생의 모양, 10년 대운, 다음 인생 전환을 함께 계산해요.',
      keywords: ['인생 흐름', '대운', '사주', '출생 차트', 'DestinyPal'],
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
    },
    locale
  )
  return hasBirthQuery(sp) ? { ...meta, robots: { index: false, follow: false } } : meta
}
