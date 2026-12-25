'use client'

/* ============================================================
   예전 5 티어 화면(킬 스위치 CALENDAR_V2=off 에서만 그린다)과 푸시 배너의 문.
   ───────────────────────────────────────────────────────────
   페이지가 PreviewClient 를 바로 import 하면 쉬운 달력을 보는 사람도 아무것도 그리지 않는 티어 코드와
   사전(gzip 약 160 KB)을 받는다. 여기서 dynamic 으로 떼어 두면 그 화면을 실제로 그릴 때만 받는다.
   ssr 은 기본(켜짐) 그대로 — 킬 스위치를 켠 화면은 예전처럼 서버에서 그려진다.
   ============================================================ */

import { Suspense } from 'react'
import dynamic from 'next/dynamic'
import { sampleNote } from './sample'

export const PreviewClient = dynamic(() => import('./PreviewClient'))

const PushBanner = dynamic(() => import('@/components/push/DailyFortunePushBanner'))

/**
 * 매일 푸시 배너 — 달력 옆에 서지만 기다림은 제 것이다. dynamic 은 스스로 Suspense 로 감싸지 않아, 그냥
 * 두면 배너 조각을 받는 동안 바로 위 경계(달력 전체)가 멈추고 그 사이에 누른 날이 열리지 않는다.
 */
export function DailyFortunePushBanner(props: { locale: 'ko' | 'en' }) {
  return (
    <Suspense fallback={null}>
      <PushBanner {...props} />
    </Suspense>
  )
}

/** 예전 화면의 예시 달 아래 한 줄. */
export function SampleFooter({ lang }: { lang: 'ko' | 'en' }) {
  return (
    <p
      style={{
        margin: '24px 16px',
        fontSize: 13,
        lineHeight: 1.5,
        color: '#54585f',
        textAlign: 'center',
      }}
    >
      {sampleNote(lang)}{' '}
      <a href="/calendar" style={{ color: '#6f592a', fontWeight: 700 }}>
        {lang === 'ko' ? '내 달력 보기' : 'See my calendar'}
      </a>
    </p>
  )
}
