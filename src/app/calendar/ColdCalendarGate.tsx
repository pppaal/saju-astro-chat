/* ============================================================
   처음 온 /calendar(출생 정보 없음) — 달력을 먼저 보여 주고 묻는다(성장 계획 #4, 감사 F1).
   ───────────────────────────────────────────────────────────
   예전: 낯선 사람이 무엇을 받는지 한 번도 못 보고 'Enter birth info' 대화창부터 만났다.
   이제: 약속 한 줄('Your good and take-it-easy days this month, with the reason for each.') ·
   'Free, no sign-in.' · 예시 인물의 그 달('Example', 실제 엔진 출력 — sampleModel.ts) · 그 아래 폼
   (날짜 먼저 · 이름은 선택이고 맨 아래 · 미국 도시 예시 · 'Kept on this device' · 성별을 묻는 이유).
   취소와 'See an example first' 는 예시 달력 전체(/calendar/preview)로 간다.

   - 예시 달은 Suspense 로 흘려 보낸다 — 폼(클라이언트)은 예시를 기다리지 않는다.
   - 예시를 못 만들면(엔진 오류) 이름표 · 링크만 — 폼은 늘 뜬다.
   - 쉬운 달력 킬 스위치(CALENDAR_V2=off)면 예시 달 없이 같은 문구의 폼만.
   - 이 기기에 저장된 생일이 있으면 BirthGate 가 바로 내 달력으로 보낸다(예전과 같음).
   ============================================================ */

import { Suspense } from 'react'
import BirthGate from '@/components/birth/BirthGate'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import { logger } from '@/lib/logger'
import type { PlainCalendarModel } from '@/lib/calendar-engine/plain/plainTypes'
import { COLD_CALENDAR_EXAMPLE_HREF, coldCalendarCopy } from './coldGateCopy'
import { FirstScreenReady } from './firstScreen'
import SamplePeek, { SamplePeekSkeleton } from './SamplePeek'
import { loadSampleCalendarModel } from './preview/sampleModel'

async function SampleMonthPeek({ lang }: { lang: 'ko' | 'en' }) {
  let model: PlainCalendarModel | null = null
  try {
    model = await loadSampleCalendarModel(lang)
  } catch (err) {
    logger.warn('[calendar] cold gate sample month failed', {
      error: err instanceof Error ? err.message : String(err),
    })
  }
  return <SamplePeek model={model} locale={lang} />
}

export default function ColdCalendarGate({ lang }: { lang: 'ko' | 'en' }) {
  const copy = coldCalendarCopy(lang)
  const sample = calendarV2Enabled() ? (
    <Suspense fallback={<SamplePeekSkeleton locale={lang} />}>
      <SampleMonthPeek lang={lang} />
    </Suspense>
  ) : undefined
  return (
    <>
      <BirthGate
        base="/calendar"
        locale={lang}
        signedIn={false}
        formViewEvent="calendar.form_view"
        title={copy.title}
        subtitle={copy.subtitle}
        form={copy.form}
        cancelHref={COLD_CALENDAR_EXAMPLE_HREF}
        sample={sample}
      />
      <FirstScreenReady />
    </>
  )
}
