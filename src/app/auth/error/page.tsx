'use client'

/**
 * /auth/error — @auth/core 가 로그인 실패 시 ?error=<type> 으로 보내는 오류 페이지. v9 종이 페이지
 * (S2): 상단 바(V9TopBar) + SkipTarget(K1), 판 하나에 mono 눈썹 · <h1> 하나 · 설명 · 다시 로그인(먹
 * 알약) · 홈으로(선 알약) · 오류 코드. 문구는 signinCopy 의 AUTH_ERRORS(ko/en 한 쌍) — 흔한
 * 'Configuration' 은 대개 일시적 문제라 '잠시 후 다시 시도' 톤으로 쓴다(설명은 signinCopy).
 *
 * useSearchParams 를 쓰는 판만 Suspense 안 — 상단 바는 서버에서 그린다.
 */

import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import {
  AUTH_ERROR_PAGE,
  PAGE,
  authErrorCopy,
  displayableErrorCode,
  pick,
  type Lang,
} from '@/components/auth/signinCopy'
import s from '@/components/auth/signin.module.css'
import SkipTarget from '@/components/ui/SkipTarget'
import V9Button from '@/components/v9/V9Button'
import V9TopBar from '@/components/v9/V9TopBar'
import { useI18n } from '@/i18n/I18nProvider'

function AuthErrorCard({ lang }: { lang: Lang }) {
  const searchParams = useSearchParams()
  const errorParam = searchParams?.get('error') ?? ''
  const callbackUrl = searchParams?.get('callbackUrl') || '/'
  const copy = authErrorCopy(errorParam)
  const code = displayableErrorCode(errorParam)
  const retryHref = `/auth/signin?callbackUrl=${encodeURIComponent(callbackUrl)}`

  return (
    <section className={s.card} aria-labelledby="auth-error-title">
      <div className={s.cardHead}>
        <span>{pick(AUTH_ERROR_PAGE.eyebrow, lang)}</span>
      </div>
      <h1 id="auth-error-title" className={s.pageTitle}>
        {pick(copy.title, lang)}
      </h1>
      <p className={s.pageBodyText}>{pick(copy.body, lang)}</p>

      <div className={s.actions}>
        <V9Button variant="dark" href={retryHref}>
          {pick(AUTH_ERROR_PAGE.retry, lang)}
        </V9Button>
        <V9Button variant="line" href="/">
          {pick(AUTH_ERROR_PAGE.home, lang)}
        </V9Button>
      </div>

      {code ? (
        <p className={s.code}>
          {pick(AUTH_ERROR_PAGE.code, lang)}: {code}
        </p>
      ) : null}
    </section>
  )
}

export default function AuthErrorPage() {
  const { locale } = useI18n()
  const lang: Lang = locale.toLowerCase().startsWith('ko') ? 'ko' : 'en'
  return (
    <div className={s.page} lang={lang}>
      <V9TopBar title={pick(PAGE.bar, lang)} locale={lang} backHref="/" />
      {/* 상단 바는 <main> 안 — 건너뛰기 링크의 목적지는 그 바 뒤(K1). */}
      <SkipTarget />
      <div className={s.pageBody}>
        <Suspense fallback={null}>
          <AuthErrorCard lang={lang} />
        </Suspense>
      </div>
    </div>
  )
}
