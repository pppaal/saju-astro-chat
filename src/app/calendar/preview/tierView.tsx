'use client'

/* ============================================================
   예전 5 티어 화면(킬 스위치 CALENDAR_V2=off 에서만 그린다)의 문.
   ───────────────────────────────────────────────────────────
   페이지가 PreviewClient 를 바로 import 하면 쉬운 달력을 보는 사람도 아무것도 그리지 않는 티어 코드와
   사전(gzip 약 160 KB)을 받는다. 여기서 dynamic 으로 떼어 두면 그 화면을 실제로 그릴 때만 받는다.
   ssr 은 기본(켜짐) 그대로 — 킬 스위치를 켠 화면은 예전처럼 서버에서 그려진다.
   ============================================================ */

import dynamic from 'next/dynamic'

export const PreviewClient = dynamic(() => import('./PreviewClient'))
export const DailyFortunePushBanner = dynamic(
  () => import('@/components/push/DailyFortunePushBanner')
)
