'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import BirthInfoModal from '@/app/(main)/components/BirthInfoModal'
import {
  getStoredBirthInfo,
  buildReportBirthQuery,
  type StoredBirthInfo,
} from '@/app/(main)/birthInfoStorage'
import {
  birthRouteFailedRecently,
  clearBirthRouteFailure,
  sameBirthQuery,
} from './birthRouteFailure'
import type { FunnelEvent } from '@/lib/metrics/trackFunnel'
import { currentViewKey, trackFunnelOnce } from '@/lib/metrics/funnelOnce'

/** 자동 이동 대신 폼을 보여 주는 이유 — 폼 위에 한 줄로 알린다. */
type GateNotice = 'failed' | 'link' | null

/**
 * 로그인 없이 열람 가능한 생일 기반 페이지(통합 리포트·운흐름 캘린더·운명)가
 * 생년월일 입력을 못 받았을 때, 임의 샘플로 풀이를 띄우는 대신 이 게이트를
 * 보여준다 — "왜 임의로 나와, 생년월일을 물어봐야지" 회귀 방지.
 *
 *  1) localStorage 에 저장된 생일이 있으면 → 그 파라미터로 같은 페이지를 다시
 *     열어(자동 리다이렉트) 사용자는 폼을 볼 일이 없다. 서버 컴포넌트는
 *     localStorage 를 못 읽으므로 이 다리를 클라이언트에서 놓아야 한다.
 *  2) 없으면 → 생년월일 입력 폼(BirthInfoModal)을 바로 띄우고, 저장하는 즉시
 *     그 파라미터로 페이지를 연다. 저장본은 localStorage 에 남아 다음부터는
 *     자동 경로(1)를 탄다.
 *
 * 자동 이동(1)을 하지 않고 (저장된 값으로 채운) 폼을 보여 주는 경우 — 오류 화면에 갇히지 않게
 * (사이트 점검 FX-15):
 *  - 같은 페이지를 같은 출생 정보로 열다가 최근에 실패했다(birthRouteFailure).
 *  - 지금 주소가 이미 그 출생 정보인데도 게이트가 떴다(주소를 읽지 못함) — 같은 주소로 또 보내면
 *    "불러오는 중…"에서 멈춘다.
 */
export default function BirthGate({
  base,
  locale,
  title,
  subtitle,
  signedIn,
  formViewEvent,
}: {
  base: string
  locale: 'ko' | 'en'
  title?: string
  subtitle?: string
  /** 서버가 비로그인으로 판정했으면 false — 로그인 전용 목록 fetch(401)를 건너뛴다. */
  signedIn?: boolean
  /**
   * 폼이 실제로 보일 때 한 번 보내는 퍼널 이벤트(예: /calendar 의 'calendar.form_view'). 저장된 생일로
   * 바로 넘어가는 경우(폼을 안 봄)는 세지 않는다. 이름만 보낸다 — 출생 정보 없음.
   */
  formViewEvent?: FunnelEvent
}) {
  const router = useRouter()
  // 주소(쿼리)가 바뀌면 확인을 다시 한다. 저장본으로 router.replace 했는데 서버가 그 주소를 못 읽어
  // 다시 게이트를 보내면, 같은 자리의 같은 컴포넌트라 상태가 이어져 '불러오는 중…'에서 멈췄다
  // (실사이트 점검 R1b). 새 주소에선 sameBirthQuery 가 참이 되어 'link' 안내와 함께 폼이 뜬다.
  const searchKey = useSearchParams()?.toString() ?? ''
  const isKo = locale === 'ko'
  // 'checking' = localStorage 확인·리다이렉트 중, 'form' = 입력 폼 노출.
  const [phase, setPhase] = useState<'checking' | 'form'>('checking')
  const [notice, setNotice] = useState<GateNotice>(null)
  const redirected = useRef(false)

  const go = (info: StoredBirthInfo) => {
    if (redirected.current) return
    redirected.current = true
    router.replace(`${base}?${buildReportBirthQuery(info, locale)}`)
  }

  // 폼에서 직접 보낸 값 — 예전 실패 기록을 지우고 연다(또 실패하면 오류 화면이 다시 적는다).
  const submit = (info: StoredBirthInfo) => {
    clearBirthRouteFailure()
    redirected.current = false
    go(info)
  }

  useEffect(() => {
    const info = getStoredBirthInfo()
    const search = window.location.search
    if (info?.birthDate) {
      const target = buildReportBirthQuery(info, locale)
      if (birthRouteFailedRecently(base, target)) setNotice('failed')
      else if (sameBirthQuery(search, target)) setNotice('link')
      else {
        // 이미 보냈는데 주소가 아직 그대로면(이동 중) 기다린다 — 같은 주소로 두 번 보내지 않는다.
        go(info)
        return
      }
    }
    setPhase('form')
    // 마운트 때와 주소(쿼리)가 바뀔 때만 — go/router 는 안정적이므로 의존성 생략.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchKey])

  // 폼이 보였을 때만(자동 이동 중엔 아님) — 같은 화면에서 다시 그려져도 한 번.
  useEffect(() => {
    if (phase === 'form' && formViewEvent) trackFunnelOnce(formViewEvent, currentViewKey())
  }, [phase, formViewEvent])

  const noticeText =
    notice === 'failed'
      ? isKo
        ? '지난번엔 저장된 정보로 이 화면을 만들지 못했어요. 저희 쪽 문제였어요 — 정보를 확인하고 다시 보내 주세요.'
        : 'Last time we couldn’t build this page with your saved details — that was a problem on our side. Check them and try again.'
      : notice === 'link'
        ? isKo
          ? '이 링크의 생년월일 정보를 읽지 못했어요. 아래에서 확인해 주세요.'
          : 'We couldn’t read the birth details in this link. Please check them below.'
        : null

  if (phase === 'checking') {
    return (
      <main className="flex min-h-[60vh] items-center justify-center text-sm opacity-70">
        {isKo ? '불러오는 중…' : 'Loading…'}
      </main>
    )
  }

  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <h1 className="max-w-md text-lg font-semibold">
        {title ??
          (isKo
            ? '생년월일을 입력하면 바로 풀이가 나와요'
            : 'Enter your birth info to see your reading')}
      </h1>
      <p className="mt-2 max-w-md text-sm opacity-70">
        {subtitle ??
          (isKo
            ? '로그인 없이도 볼 수 있어요. 태어난 시간을 모르면 ‘시간 모름’을 선택하세요.'
            : 'No login needed. If you don’t know your birth time, check “time unknown”.')}
      </p>
      <BirthInfoModal
        open
        initial={null}
        locale={locale}
        onClose={() => router.push('/')}
        onSaved={submit}
        notice={noticeText ?? undefined}
        title={isKo ? '생년월일 입력' : 'Enter birth info'}
        submitLabel={isKo ? '입력하고 보기' : 'See my reading'}
        signedIn={signedIn}
      />
    </main>
  )
}
