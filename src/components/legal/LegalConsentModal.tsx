'use client'

import { Fragment, useCallback, useEffect, useId, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { useI18n } from '@/i18n/I18nProvider'
import { logger } from '@/lib/logger'
import { CONSENT, pick, templateParts } from '@/components/auth/signinCopy'
import Notice from '@/components/v9/Notice'
import V9Button from '@/components/v9/V9Button'
import V9Sheet from '@/components/v9/V9Sheet'
import fields from '@/components/v9/v9Fields.module.css'
import styles from './LegalConsentModal.module.css'

// 첫 로그인 후 (또는 LEGAL_VERSION bump 후) 시트를 띄워서
// 약관·개인정보 동의 + 만 14세 이상 self-attest 를 강제로 받는다.
// - PIPA 22조의2 (14세 미만 처리 제한) 방어
// - 전상법 §13 ②항 (이용 계약 전 약관 명시 동의 입증 책임) 방어
//
// v9 막는 시트(V9Sheet blocking, S2) — 닫기 버튼 · Esc · 막 누르기가 없다 (강제 동의).
// 동의해야만 사라지고, 그 결과는 UserSettings 에 timestamp 로 남는다.
// tests/a11y/modalDialogs.test.ts 의 BLOCKING_MODALS 가 이 파일을 막는 모달로 지킨다.
//
// 비로그인 사용자에게는 안 띄운다 (로그인이 가입 시점이므로).
export default function LegalConsentModal() {
  const { status } = useSession()
  const { locale } = useI18n()
  const lang: 'ko' | 'en' = locale === 'ko' ? 'ko' : 'en'
  const subtitleId = useId()

  const [needsConsent, setNeedsConsent] = useState(false)
  const [checked, setChecked] = useState({ terms: false, privacy: false, age: false })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // 로그인 직후 동의 상태를 조회. 게이트하기 전까지 시트는 안 보인다 (깜빡임 방지).
  useEffect(() => {
    if (status !== 'authenticated') {
      setNeedsConsent(false)
      return
    }
    let cancelled = false
    fetch('/api/me/legal-consent')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (cancelled) return
        const data = (json?.data ?? json) as { needsConsent?: boolean } | null
        if (data?.needsConsent) setNeedsConsent(true)
      })
      .catch((err) => {
        if (!cancelled) logger.warn('[legal-consent] status fetch failed', err)
      })
    return () => {
      cancelled = true
    }
  }, [status])

  const allChecked = checked.terms && checked.privacy && checked.age

  const handleSubmit = useCallback(async () => {
    if (!allChecked || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      const res = await fetch('/api/me/legal-consent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          acceptedTerms: true,
          acceptedPrivacy: true,
          ageConfirmed: true,
        }),
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      setNeedsConsent(false)
    } catch (err) {
      logger.warn('[legal-consent] submit failed', err)
      setError(pick(CONSENT.error, lang))
    } finally {
      setSubmitting(false)
    }
  }, [allChecked, submitting, lang])

  const policyLink = (href: string, label: string): ReactNode => (
    <Link href={href} target="_blank" rel="noopener noreferrer" className={styles.link}>
      {label}
    </Link>
  )
  const agreeTo = (link: ReactNode) =>
    templateParts(pick(CONSENT.agreeTo, lang)).map((part, i) => (
      <Fragment key={i}>{'text' in part ? part.text : link}</Fragment>
    ))

  const row = (key: keyof typeof checked, body: ReactNode) => (
    <label className={styles.row}>
      <input
        type="checkbox"
        className={`${fields.checkbox} ${styles.box}`}
        checked={checked[key]}
        onChange={(e) => setChecked((c) => ({ ...c, [key]: e.target.checked }))}
        disabled={submitting}
      />
      <span className={styles.text}>
        <span className={styles.req}>{pick(CONSENT.required, lang)}</span> {body}
      </span>
    </label>
  )

  return (
    <V9Sheet
      open={needsConsent}
      blocking
      locale={lang}
      eyebrow={pick(CONSENT.eyebrow, lang)}
      title={pick(CONSENT.title, lang)}
      titleSize="lg"
      describedBy={subtitleId}
      footer={
        <V9Button
          variant="dark"
          onClick={() => void handleSubmit()}
          disabled={!allChecked}
          loading={submitting}
          loadingLabel={pick(CONSENT.submitting, lang)}
        >
          {pick(CONSENT.submit, lang)}
        </V9Button>
      }
    >
      <p id={subtitleId} className={styles.subtitle}>
        {pick(CONSENT.subtitle, lang)}
      </p>

      <div className={styles.rows}>
        {row('terms', agreeTo(policyLink('/policy/terms', pick(CONSENT.termsLink, lang))))}
        {row('privacy', agreeTo(policyLink('/policy/privacy', pick(CONSENT.privacyLink, lang))))}
        {row('age', pick(CONSENT.age, lang))}
      </div>

      {error ? (
        <div role="alert" className={styles.error}>
          <Notice locale={lang} label={pick(CONSENT.errorLabel, lang)} announce={false}>
            {error}
          </Notice>
        </div>
      ) : null}
    </V9Sheet>
  )
}
