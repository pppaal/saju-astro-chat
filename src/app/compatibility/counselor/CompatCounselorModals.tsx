'use client'

// 궁합 상담사가 여는 큰 창 — 타로 / 클래리파이어 / 궁합 차트. (두 사람 정보 · 메뉴 · 이름 변경 ·
// 삭제는 두 상담사가 같이 쓰는 components/counselor/chat 의 것을 page.tsx 가 바로 연다.)

import { useEffect, useState } from 'react'
import dynamic from 'next/dynamic'
import type { TarotResultSummary } from '@/components/destiny-map/InlineTarotModal'
import type { useClarifierCard } from '@/hooks/useClarifierCard'
import { isBirthTimeUnknown } from '@/lib/saju/birthTimeAnchor'
import type { PersonData } from './types'

// 카드 78장과 차트 사전이 든 큰 창들이다. 첫 화면에 싣지 않고, 화면이 준비되면 미리 받아 둔다 —
// 누른 뒤에야 받으면 창이 늦게 떴다.
const InlineTarotModal = dynamic(() => import('@/components/destiny-map/InlineTarotModal'), {
  ssr: false,
})
const ClarifierCardModal = dynamic(() => import('@/components/tarot/ClarifierCardModal'), {
  ssr: false,
})
const CompatChartModal = dynamic(
  () => import('./CompatChartModal').then((file) => file.CompatChartModal),
  { ssr: false }
)
const GET_READY_AFTER_MS = 2000

function useWindowsReady() {
  useEffect(() => {
    const later = window.setTimeout(() => {
      // 못 받아도 여기서는 괜찮다 — 창을 열 때 다시 받는다.
      void Promise.allSettled([
        import('@/components/destiny-map/InlineTarotModal'),
        import('@/components/tarot/ClarifierCardModal'),
        import('./CompatChartModal'),
      ])
    }, GET_READY_AFTER_MS)
    return () => window.clearTimeout(later)
  }, [])
}

/** 처음 열릴 때 만들고, 그 뒤로는 닫혀도 둔다 — 닫는 일은 창이 스스로 한다. */
function useOpenedOnce(open: boolean): boolean {
  const [opened, setOpened] = useState(open)
  if (open && !opened) setOpened(true)
  return open || opened
}

interface CompatCounselorModalsProps {
  locale: 'ko' | 'en'
  persons: PersonData[]
  // 🃏 타로
  showTarotModal: boolean
  onCloseTarot: () => void
  onTarotComplete: (result: TarotResultSummary) => void
  // 🃏 클래리파이어
  clarifierModalProps: ReturnType<typeof useClarifierCard>['modalProps']
  // 궁합 차트
  showChartModal: boolean
  onCloseChart: () => void
  person1Saju: Record<string, unknown> | null
  person2Saju: Record<string, unknown> | null
  person1Astro: Record<string, unknown> | null
  person2Astro: Record<string, unknown> | null
}

export function CompatCounselorModals({
  locale,
  persons,
  showTarotModal,
  onCloseTarot,
  onTarotComplete,
  clarifierModalProps,
  showChartModal,
  onCloseChart,
  person1Saju,
  person2Saju,
  person1Astro,
  person2Astro,
}: CompatCounselorModalsProps) {
  const isKo = locale === 'ko'
  const tarot = useOpenedOnce(showTarotModal)
  const card = useOpenedOnce(clarifierModalProps.isOpen)
  const chart = useOpenedOnce(showChartModal)
  useWindowsReady()
  return (
    <>
      {tarot && (
        <InlineTarotModal
          isOpen={showTarotModal}
          onClose={onCloseTarot}
          onComplete={onTarotComplete}
          lang={locale}
          profile={{
            name: persons[0]?.name,
            birthDate: persons[0]?.date,
            birthTime: persons[0]?.time,
            city: persons[0]?.city,
            // 궁합 모달이라 단일 profile 만 받는 InlineTarotModal 시그니처 한계
            // — 두 번째 사람 컨텍스트는 결과 카드가 채팅으로 들어간 후
            // 본 채팅의 LLM 호출이 자동으로 커플 컨텍스트로 follow-up.
          }}
          initialConcern={
            isKo
              ? `${persons[0]?.name || '나'}와 ${persons[1]?.name || '상대'}, 우리 관계는 어떻게 흘러갈까?`
              : `${persons[0]?.name || 'Me'} and ${persons[1]?.name || 'partner'} — where is our relationship heading?`
          }
          origin="compat"
        />
      )}

      {card && <ClarifierCardModal {...clarifierModalProps} />}

      {chart && (
        <CompatChartModal
          open={showChartModal}
          onClose={onCloseChart}
          person1Saju={person1Saju}
          person2Saju={person2Saju}
          person1Astro={person1Astro}
          person2Astro={person2Astro}
          // 시각 미상 — 서버 라우트(buildPersonSeed)와 동일 tri-state SSOT. 차트가
          // 상담사처럼 날조된 시주 cross 를 만들지 않게 facts 경로에 전달.
          // (명시 플래그 false + '00:00' = 실제 자정 출생 → 시주 유효.)
          timeUnknownA={isBirthTimeUnknown(persons[0]?.time, persons[0]?.timeUnknown)}
          timeUnknownB={isBirthTimeUnknown(persons[1]?.time, persons[1]?.timeUnknown)}
          // 도시 미상 — 좌표가 없으면 page 가 타임존 기준점으로 차트를 계산한다(서버
          // buildPersonSeed 의 usedDefaultLocation 과 같은 판정). ASC·MC·하우스를 가린다.
          cityUnknownA={persons[0]?.latitude == null || persons[0]?.longitude == null}
          cityUnknownB={persons[1]?.latitude == null || persons[1]?.longitude == null}
          nameA={persons[0]?.name || ''}
          nameB={persons[1]?.name || ''}
          genderA={persons[0]?.gender}
          genderB={persons[1]?.gender}
          lang={locale}
        />
      )}
    </>
  )
}
