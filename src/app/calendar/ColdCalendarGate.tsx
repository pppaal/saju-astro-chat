/* ============================================================
   처음 온 /calendar(출생 정보 없음) — 달력을 먼저 보여 주고 묻는다(성장 계획 #4, 감사 F1).
   ───────────────────────────────────────────────────────────
   약속 한 줄('Your good and take-it-easy days this month, with the reason for each.') · 'Free, no
   sign-in.' · 예시 인물의 그 달('Example', 실제 엔진 출력 — sampleModel.ts) · 그 아래(넓은 화면은 옆)
   폼. 'See an example first' 는 예시 달력 전체(/calendar/preview)로 간다.

   - 예시 달은 Suspense 로 흘려 보낸다 — 폼(클라이언트)은 예시를 기다리지 않는다.
   - 예시를 못 만들면(엔진 오류) 이름표 · 링크만 — 폼은 늘 뜬다.
   - 쉬운 달력 킬 스위치(CALENDAR_V2=off)면 예시 달 없이 폼만.
   - 이 기기에 저장된 생일이 있으면 폼이 바로 내 달력으로 보낸다(BirthStart).
   - 폼이 서 있는 동안 화면 아래 안내 카드(쿠키 배너 등)는 비켜 선다(globals.css
     data-bottom-cards-aside) — 동의 상태는 그대로다.
   ============================================================ */

import { Suspense } from 'react'
import { ButtonLink } from '@/components/site/Button'
import { Section } from '@/components/site/Section'
import { SitePage } from '@/components/site/SitePage'
import { calendarV2Enabled } from '@/lib/config/calendarV2'
import { logger } from '@/lib/logger'
import type { PlainCalendarModel } from '@/lib/calendar-engine/plain/plainTypes'
import styles from './calendar.module.css'
import { ColdBirth } from './ColdBirth'
import { coldCalendarCopy } from './coldGateCopy'
import { FirstScreenReady } from './firstScreen'
import SamplePeek, { SamplePeekSkeleton } from './SamplePeek'
import { loadSampleCalendarModel } from './preview/sampleModel'

/** 폼이 있는 곳 — 제목 아래 버튼이 여기로 내려간다. */
const FORM_ID = 'birth'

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
  const { title, subtitle, form } = coldCalendarCopy(lang)
  const withSample = calendarV2Enabled()
  return (
    <SitePage
      locale={lang}
      action={null}
      title={title}
      lead={subtitle}
      intro={
        withSample && (
          <div className={styles.jump}>
            <ButtonLink href={`#${FORM_ID}`}>{form.jumpLabel}</ButtonLink>
          </div>
        )
      }
    >
      <div className={styles.cold}>
        {withSample && (
          <Suspense fallback={<SamplePeekSkeleton locale={lang} />}>
            <SampleMonthPeek lang={lang} />
          </Suspense>
        )}
        <div data-bottom-cards-aside="">
          <Section id={FORM_ID} title={form.title} lead={form.subtitle}>
            {/* 폼은 10KB(연도만 128줄) — 따로 보내야 제목과 예시 달이 기다리지 않는다(firstScreen.tsx). */}
            <Suspense fallback={<div className={styles.formSpace} />}>
              <ColdBirth locale={lang} button={form.submitLabel} />
            </Suspense>
          </Section>
        </div>
      </div>
      <FirstScreenReady />
    </SitePage>
  )
}
