'use client'

/**
 * /auth/signin — v9 종이 페이지(S2, 브리프 §3.3). 로그인 시트와 같은 블록(값 한 줄 + 판독 띠 +
 * 약관 동의 + Google)을 한 장의 판 위에 둔다. 페이지 제목 <h1> 은 하나 — 'Sign in to DestinyPal'(메타
 * title 과 같은 말). 상단 바(V9TopBar)는 루트 레이아웃의 <main> 안이라 바로 뒤에 SkipTarget(K1).
 * ?error= 로 돌아오면 패널 맨 위에 알림 줄(Notice). 문구는 signinCopy(ko/en 한 쌍).
 *
 * useSearchParams 를 쓰는 패널만 Suspense 안 — 상단 바 · 제목 · 값 한 줄은 서버에서 그린다.
 */

import { getProviders } from 'next-auth/react'
import { useSearchParams } from 'next/navigation'
import { Suspense, useEffect, useState } from 'react'
import KkachiMark from '@/components/branding/KkachiMark'
import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'
import SignInOffer from '@/components/auth/SignInOffer'
import { PAGE, pick, type Lang } from '@/components/auth/signinCopy'
import s from '@/components/auth/signin.module.css'
import SkipTarget from '@/components/ui/SkipTarget'
import V9TopBar from '@/components/v9/V9TopBar'
import { useI18n } from '@/i18n/I18nProvider'

type Providers = Awaited<ReturnType<typeof getProviders>>

export default function SignInPage() {
  const { locale } = useI18n()
  const lang: Lang = locale.toLowerCase().startsWith('ko') ? 'ko' : 'en'
  return (
    <div className={s.page} lang={lang}>
      <V9TopBar title={pick(PAGE.bar, lang)} locale={lang} backHref="/" />
      {/* 상단 바는 <main> 안 — 건너뛰기 링크의 목적지는 그 바 뒤(K1). */}
      <SkipTarget />
      <div className={s.pageBody}>
        <section className={s.card} aria-labelledby="signin-page-title">
          <div className={s.cardHead}>
            <KkachiMark size={24} />
            <span>{pick(PAGE.eyebrow, lang)}</span>
          </div>
          <h1 id="signin-page-title" className={s.pageTitle}>
            {pick(PAGE.title, lang)}
          </h1>
          <SignInOffer locale={lang} />
          <Suspense fallback={null}>
            <SignInPanel lang={lang} />
          </Suspense>
        </section>
      </div>
    </div>
  )
}

function SignInPanel({ lang }: { lang: Lang }) {
  const searchParams = useSearchParams()
  const callbackUrl = searchParams?.get('callbackUrl') || '/'
  const error = searchParams?.get('error')
  const [providers, setProviders] = useState<Providers>(null)

  useEffect(() => {
    void getProviders().then(setProviders)
  }, [])

  return (
    <GoogleLoginPanel
      variant="v9"
      locale={lang}
      callbackUrl={callbackUrl}
      providersReady={Boolean(providers?.google)}
      errorMessage={error ? pick(PAGE.errorDefault, lang) : undefined}
    />
  )
}
