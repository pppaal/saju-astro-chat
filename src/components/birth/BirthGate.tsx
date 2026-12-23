'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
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
import styles from './birthGate.module.css'

/** 자동 이동 대신 폼을 보여 주는 이유 — 폼 위에 한 줄로 알린다. */
type GateNotice = 'failed' | 'link' | null

/** 취소(Cancel)를 누르면 가는 곳 — 넘기지 않은 페이지는 예전처럼 홈. */
export const DEFAULT_GATE_CANCEL_HREF = '/'

/**
 * 폼 문구 · 칸 손질(모두 선택) — 넘기지 않으면 예전 그대로('Enter birth info' · 'See my reading' ·
 * 이름 먼저 · 'e.g. Seoul' · 성별 설명 없음). 처음 온 /calendar(성장 계획 #4)가 쓴다.
 */
export interface BirthGateFormCopy {
  /** 폼 카드 제목. */
  title?: string
  /** 폼 카드 제목 아래 한 줄(예: 'Kept on this device, not in an account.'). */
  subtitle?: string
  /** 보내기 버튼 글(예: 'See my calendar'). */
  submitLabel?: string
  /** 이름 칸을 맨 아래로(생년월일이 먼저). */
  nameLast?: boolean
  /** 출생 도시 예시(placeholder). */
  cityPlaceholder?: string
  /** 성별 칸 아래 '왜 묻는지' 한 줄. */
  genderNote?: string
  /**
   * 예시 먼저 화면(sample)에서만 — 제목 아래 '폼으로 내려가기' 버튼 글(예: 'See my calendar'). 폰에선
   * 예시 달 때문에 폼이 첫 화면 아래라 첫 화면에 할 일이 보이게 한다(넓은 화면은 폼이 옆이라 숨김).
   */
  jumpLabel?: string
}

/** 예시 먼저 화면의 폼 카드 id — 'See my calendar ↓' 가 여기로 내려간다. */
export const BIRTH_GATE_FORM_ID = 'birth-gate-form'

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
  sample,
  cancelHref = DEFAULT_GATE_CANCEL_HREF,
  form,
}: {
  base: string
  locale: 'ko' | 'en'
  /** 페이지 제목(폼 위). 생략하면 '생년월일을 입력하면 바로 풀이가 나와요'. */
  title?: string
  /** 제목 아래 한 줄. 생략하면 '로그인 없이도 볼 수 있어요…'. */
  subtitle?: string
  /**
   * 폼보다 먼저 보여 줄 예시(예: /calendar 의 'Example' 달 — 실제 엔진 출력). 넘기면 폼이 화면을 덮는
   * 대화창이 아니라 그 아래 페이지 안의 카드가 된다(예시를 가리지 않게). 그 카드가 떠 있는 동안 화면 아래
   * 안내 카드(쿠키 배너)는 대화창일 때처럼 비켜 선다(BirthInfoModal inline). 생략하면 예전 그대로(대화창).
   */
  sample?: ReactNode
  /** 취소를 누르면 가는 곳. 생략하면 홈('/'). */
  cancelHref?: string
  /** 폼 문구 · 칸 손질(BirthGateFormCopy). */
  form?: BirthGateFormCopy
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

  const showcase = sample !== undefined && sample !== null

  const modal = (
    <BirthInfoModal
      open
      initial={null}
      locale={locale}
      onClose={() => router.push(cancelHref)}
      onSaved={submit}
      notice={noticeText ?? undefined}
      title={form?.title ?? (isKo ? '생년월일 입력' : 'Enter birth info')}
      submitLabel={form?.submitLabel ?? (isKo ? '입력하고 보기' : 'See my reading')}
      signedIn={signedIn}
      inline={showcase}
      subtitle={form?.subtitle}
      nameLast={form?.nameLast}
      cityPlaceholder={form?.cityPlaceholder}
      genderNote={form?.genderNote}
    />
  )

  // 예시를 먼저 보여 주는 화면 — 제목 · 예시 · (확인이 끝나면) 폼. 확인 중에도 제목과 예시는 그대로
  // 그린다(서버 렌더 첫 화면이 '불러오는 중…' 한 줄이 아니게). 예시는 두 단계 모두 같은 자리라 다시
  // 마운트되지 않는다(안의 Suspense 가 한 번만 받는다).
  if (showcase) {
    return (
      <main className={styles.page} data-gate="showcase">
        {/* 이 화면은 전역 헤더가 숨는 /calendar 의 첫 화면(소셜 랜딩) — 누가 만든 페이지인지 한 줄(홈 링크). */}
        <Link className={styles.brand} href="/" prefetch={false} data-testid="gate-brand">
          <span className={styles.logo} aria-hidden="true">
            <svg viewBox="0 0 24 24" focusable="false">
              <circle cx="12" cy="12" r="4" fill="currentColor" />
              <path
                d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </span>
          DestinyPal
        </Link>
        <header className={styles.head}>
          <h1 className={styles.title}>
            {title ??
              (isKo
                ? '생년월일을 입력하면 바로 풀이가 나와요'
                : 'Enter your birth info to see your reading')}
          </h1>
          {subtitle ? <p className={styles.sub}>{subtitle}</p> : null}
          {form?.jumpLabel ? (
            <a className={styles.jump} href={`#${BIRTH_GATE_FORM_ID}`} data-testid="gate-jump">
              {form.jumpLabel}
              <span aria-hidden="true">↓</span>
            </a>
          ) : null}
        </header>
        <div className={styles.layout}>
          <div className={styles.sample}>{sample}</div>
          <div className={styles.form} id={BIRTH_GATE_FORM_ID}>
            {phase === 'checking' ? (
              <p className={styles.loading} role="status">
                {isKo ? '불러오는 중…' : 'Loading…'}
              </p>
            ) : (
              modal
            )}
          </div>
        </div>
      </main>
    )
  }

  // The headline and the sentence are in the first page the server sends: a slow phone and a robot that runs
  // no scripts both see what this page is. Only the form waits for the check.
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
      {phase === 'checking' ? (
        <p className="mt-6 text-sm opacity-70" role="status">
          {isKo ? '불러오는 중…' : 'Loading…'}
        </p>
      ) : (
        modal
      )}
    </main>
  )
}
