'use client'

// 이메일 6자리 코드 로그인 — 로그인 패널(GoogleLoginPanel) 안에서만 쓴다.
// 서버에 'email-code' provider 가 등록돼 있을 때만(AUTH_EMAIL_CODE=on 등) 패널이 보여 준다.
//
// 흐름: 이메일 입력 → POST /api/auth/email-code/request (계정 유무와 무관하게 같은 응답)
// → 6자리 코드 입력(one-time-code 자동완성, 6자리 되면 자동 제출) → signIn('email-code')
// → 성공하면 callbackUrl(쿼리 포함)로 전체 이동. 구글 로그인 후 돌아올 때와 같은 방식이라
// localStorage 에 남아 있던 생년월일·보내려던 질문 흐름이 그대로 이어진다.
// 오류 문구는 계정이 있는지 없는지를 드러내지 않는다.

import { signIn } from 'next-auth/react'
import { useEffect, useId, useRef, useState } from 'react'
import { EMAIL_CODE_PROVIDER_ID } from '@/lib/auth/emailCode/config'
import { SUPPORT_EMAIL } from '@/lib/config/contact'

const REQUEST_URL = '/api/auth/email-code/request'
const DEFAULT_COOLDOWN_SECONDS = 30
const CODE_LENGTH = 6
// 클라이언트 1차 형식 확인(최종 판정은 서버 normalizeEmail).
const EMAIL_SHAPE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]{2,}$/

interface EmailCodeLoginProps {
  locale: 'ko' | 'en'
  callbackUrl: string
  variant: 'dark' | 'light'
  /** true = 인앱 브라우저 등에서 주 로그인 수단(처음부터 펼침·채운 버튼). */
  primary: boolean
  /** 약관 동의 확인 — 미동의면 패널이 동의 칸을 강조하고 false. */
  requireConsent: () => boolean
}

type Step = 'email' | 'code'
type Busy = 'idle' | 'sending' | 'verifying' | 'redirecting'

function copyFor(isKo: boolean) {
  return isKo
    ? {
        open: '이메일로 계속하기',
        primaryHint: '이메일로 로그인하면 이 앱을 나가지 않아도 돼요.',
        emailLabel: '이메일',
        emailPlaceholder: 'you@example.com',
        send: '코드 받기',
        sending: '보내는 중…',
        codeLabel: '6자리 코드',
        sentTo: (email: string) =>
          `${email} 받은편지함에서 6자리 코드를 확인해 주세요. 1분쯤 걸릴 수 있고 스팸함에 들어갈 수도 있어요. 코드는 10분 동안 쓸 수 있어요.`,
        verify: '로그인',
        verifying: '확인 중…',
        redirecting: '로그인 완료 — 돌아가는 중…',
        resend: '코드 다시 받기',
        resent: '새 코드를 보냈어요. 가장 최근 메일의 코드를 입력해 주세요.',
        changeEmail: '다른 이메일 쓰기',
        invalidEmail: '올바른 이메일 주소를 입력해 주세요.',
        invalidCode:
          '코드가 맞지 않아요. 가장 최근 메일의 코드를 확인하거나 새 코드를 받아 주세요.',
        tooManyAttempts: '이 코드로 너무 많이 시도했어요. 새 코드를 받아 주세요.',
        attemptsExhausted: '오늘 이 이메일로 너무 많이 시도했어요. 내일 다시 시도해 주세요.',
        rateLimited: '이 네트워크에서 시도가 너무 많아요. 조금 기다린 뒤 다시 시도해 주세요.',
        signupLimited:
          '이 네트워크에서 오늘은 새 계정을 더 만들 수 없어요. 내일 다시 시도하거나 Google로 로그인해 주세요.',
        signupLimitedInApp:
          '이 네트워크에서 오늘은 새 계정을 더 만들 수 없어요. 내일 다시 시도하거나, 이 페이지를 브라우저에서 열어 Google로 로그인해 주세요.',
        accountConflict: `이 이메일은 다른 방법으로 로그인하는 계정에 연결돼 있어 코드로는 로그인할 수 없어요. 예전에 쓰던 방법으로 로그인하거나 ${SUPPORT_EMAIL} 로 문의해 주세요.`,
        mailboxInUse:
          '이 받은편지함은 다른 표기의 주소(점이나 +태그 차이 등)로 이미 가입돼 있어요. 전에 쓰던 주소로 로그인해 주세요.',
        generic: '문제가 생겼어요. 잠시 후 다시 시도해 주세요.',
      }
    : {
        open: 'Continue with email',
        primaryHint: 'Sign in with your email — you can stay in this app.',
        emailLabel: 'Email',
        emailPlaceholder: 'you@example.com',
        send: 'Send code',
        sending: 'Sending…',
        codeLabel: '6-digit code',
        sentTo: (email: string) =>
          `Check ${email} for a 6-digit code. It can take a minute and may land in spam. The code works for 10 minutes.`,
        verify: 'Sign in',
        verifying: 'Checking…',
        redirecting: 'Signed in — taking you back…',
        resend: 'Resend code',
        resent: 'We sent a new code. Use the code from the latest email.',
        changeEmail: 'Use a different email',
        invalidEmail: 'Enter a valid email address.',
        invalidCode: "That code didn't work. Check the latest email, or send a new code.",
        tooManyAttempts: 'Too many tries for this code. Send a new code to continue.',
        attemptsExhausted: 'Too many tries for this email today. Please try again tomorrow.',
        rateLimited: 'Too many attempts from this network. Please wait a while and try again.',
        signupLimited:
          "We can't create more new accounts from this network today. Try again tomorrow or continue with Google.",
        signupLimitedInApp:
          "We can't create more new accounts from this network today. Try again tomorrow, or open this page in your browser to continue with Google.",
        accountConflict: `This email belongs to an account that signs in another way, so a code can't sign you in. Sign in the way you did before, or email ${SUPPORT_EMAIL} for help.`,
        mailboxInUse:
          'This inbox already has an account under a different spelling of the address (for example with or without dots or a +tag). Sign in with the address you used before.',
        generic: 'Something went wrong. Please try again in a moment.',
      }
}

/** Auth.js 가 돌려준 이동 주소가 같은 출처일 때만 쓰고, 아니면 callbackUrl. */
function resolveTarget(url: string | null | undefined, fallback: string): string {
  const origin = window.location.origin
  for (const candidate of [url, fallback, '/']) {
    if (!candidate) continue
    try {
      const parsed = new URL(candidate, origin)
      if (parsed.origin === origin) return parsed.href
    } catch {
      /* 다음 후보 */
    }
  }
  return '/'
}

export default function EmailCodeLogin({
  locale,
  callbackUrl,
  variant,
  primary,
  requireConsent,
}: EmailCodeLoginProps) {
  const isKo = locale === 'ko'
  const isLight = variant === 'light'
  const c = copyFor(isKo)
  const idBase = useId()
  const emailId = `${idBase}-email`
  const codeId = `${idBase}-code`
  const messageId = `${idBase}-message`

  const [expanded, setExpanded] = useState(primary)
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [sentEmail, setSentEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState<Busy>('idle')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)
  const codeInputRef = useRef<HTMLInputElement>(null)
  const lastSubmittedRef = useRef<string | null>(null)

  useEffect(() => {
    if (primary) setExpanded(true)
  }, [primary])

  // 재전송 대기 카운트다운.
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setTimeout(() => setCooldown((s) => Math.max(0, s - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [cooldown])

  useEffect(() => {
    if (step === 'code') codeInputRef.current?.focus()
  }, [step])

  const requestCode = async (target: string, isResend: boolean) => {
    if (!requireConsent()) return
    const normalized = target.trim().toLowerCase()
    if (!EMAIL_SHAPE.test(normalized)) {
      setError(c.invalidEmail)
      return
    }
    setBusy('sending')
    setError(null)
    try {
      const res = await fetch(REQUEST_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email: normalized }),
      })
      if (res.status === 422 || res.status === 400) {
        setError(c.invalidEmail)
        return
      }
      if (res.status === 429) {
        // IP 한도(공유 네트워크 등) — 코드가 오지 않으니 기다리게 두지 않는다.
        setError(c.rateLimited)
        return
      }
      if (!res.ok) {
        setError(c.generic)
        return
      }
      const body = (await res.json().catch(() => null)) as {
        data?: { cooldownSeconds?: number }
      } | null
      const wait = body?.data?.cooldownSeconds
      setSentEmail(normalized)
      setStep('code')
      setCode('')
      lastSubmittedRef.current = null
      setCooldown(typeof wait === 'number' && wait > 0 ? wait : DEFAULT_COOLDOWN_SECONDS)
      setNotice(isResend ? c.resent : c.sentTo(normalized))
    } catch {
      setError(c.generic)
    } finally {
      setBusy((b) => (b === 'sending' ? 'idle' : b))
    }
  }

  const verifyCode = async (value: string) => {
    if (busy !== 'idle' || value.length !== CODE_LENGTH) return
    if (!requireConsent()) return
    lastSubmittedRef.current = value
    setBusy('verifying')
    setError(null)
    try {
      const res = await signIn(EMAIL_CODE_PROVIDER_ID, {
        email: sentEmail,
        code: value,
        redirect: false,
        callbackUrl,
      })
      if (res && !res.error) {
        setBusy('redirecting')
        setNotice(c.redirecting)
        // 전체 이동 — 구글 로그인 복귀와 같은 방식(대기 중인 질문·생년월일 흐름이 이어진다).
        window.location.assign(resolveTarget(res.url, callbackUrl))
        return
      }
      const errCode = res?.code
      const byCode: Record<string, string> = {
        too_many_attempts: c.tooManyAttempts,
        attempts_exhausted: c.attemptsExhausted,
        rate_limited: c.rateLimited,
        // 인앱 브라우저(primary)에서는 구글이 막혀 있으니 "브라우저에서 열기" 로 안내.
        signup_limited: primary ? c.signupLimitedInApp : c.signupLimited,
        account_conflict: c.accountConflict,
        mailbox_in_use: c.mailboxInUse,
      }
      const mapped =
        errCode && Object.prototype.hasOwnProperty.call(byCode, errCode) ? byCode[errCode] : null
      setError(mapped ?? (res?.error === 'CredentialsSignin' ? c.invalidCode : c.generic))
      setCode('')
      codeInputRef.current?.focus()
    } catch {
      setError(c.generic)
    } finally {
      setBusy((b) => (b === 'verifying' ? 'idle' : b))
    }
  }

  const inputClass =
    'w-full rounded-lg px-3 py-2.5 text-[16px] outline-none transition-shadow focus-visible:ring-2 ' +
    (isLight
      ? 'border border-stone-300 bg-white text-stone-900 placeholder:text-stone-400 focus-visible:ring-violet-500/60'
      : 'border border-white/20 bg-white/[0.06] text-white placeholder:text-white/40 focus-visible:ring-white/50')
  const primaryBtnClass =
    'flex w-full items-center justify-center rounded-lg px-3 py-2.5 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ' +
    (isLight
      ? 'bg-violet-600 text-white hover:bg-violet-700'
      : 'bg-violet-500 text-white hover:bg-violet-400')
  const secondaryBtnClass =
    'flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ' +
    (isLight
      ? 'border border-stone-300 text-stone-800 hover:bg-black/[0.04]'
      : 'border border-white/25 text-white/90 hover:bg-white/[0.06]')
  const linkBtnClass =
    'text-[12px] font-medium underline underline-offset-2 disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60 ' +
    (isLight ? 'text-sky-700' : 'text-cyan-300')
  const labelClass =
    'mb-1 block text-[12px] font-medium ' + (isLight ? 'text-stone-700' : 'text-white/80')
  const mutedClass = 'text-[12px] leading-relaxed ' + (isLight ? 'text-stone-600' : 'text-white/75')
  const errorClass =
    'rounded-md px-3 py-2 text-[12px] ' +
    (isLight
      ? 'border border-red-300 bg-red-50 text-red-700'
      : 'border border-red-400/20 bg-red-500/10 text-red-200')

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className={secondaryBtnClass}
        data-testid="email-code-open"
      >
        <svg viewBox="0 0 24 24" width={16} height={16} fill="none" aria-hidden="true">
          <rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" strokeWidth="1.8" />
          <path d="m4 7 8 6 8-6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        {c.open}
      </button>
    )
  }

  return (
    <div className="flex flex-col gap-2.5" data-testid="email-code-login">
      {primary && step === 'email' && <p className={mutedClass}>{c.primaryHint}</p>}

      {step === 'email' ? (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void requestCode(email, false)
          }}
          className="flex flex-col gap-2.5"
        >
          <div>
            <label htmlFor={emailId} className={labelClass}>
              {c.emailLabel}
            </label>
            <input
              id={emailId}
              type="email"
              name="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder={c.emailPlaceholder}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (error) setError(null)
              }}
              aria-invalid={error === c.invalidEmail}
              aria-describedby={error ? messageId : undefined}
              className={inputClass}
            />
          </div>
          <button type="submit" disabled={busy !== 'idle'} className={primaryBtnClass}>
            {busy === 'sending' ? c.sending : c.send}
          </button>
        </form>
      ) : (
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void verifyCode(code)
          }}
          className="flex flex-col gap-2.5"
        >
          {notice && (
            <p className={mutedClass} aria-live="polite">
              {notice}
            </p>
          )}
          <div>
            <label htmlFor={codeId} className={labelClass}>
              {c.codeLabel}
            </label>
            <input
              ref={codeInputRef}
              id={codeId}
              type="text"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={CODE_LENGTH}
              placeholder="123456"
              value={code}
              disabled={busy === 'redirecting'}
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH)
                setCode(digits)
                if (error) setError(null)
                // 6자리가 되면 자동 제출(같은 값으로 두 번은 안 보냄).
                if (digits.length === CODE_LENGTH && lastSubmittedRef.current !== digits) {
                  void verifyCode(digits)
                }
              }}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? messageId : undefined}
              className={inputClass + ' tracking-[0.4em]'}
            />
          </div>
          <button
            type="submit"
            disabled={busy !== 'idle' || code.length !== CODE_LENGTH}
            className={primaryBtnClass}
          >
            {busy === 'verifying' ? c.verifying : busy === 'redirecting' ? c.redirecting : c.verify}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <button
              type="button"
              className={linkBtnClass}
              disabled={cooldown > 0 || busy !== 'idle'}
              onClick={() => void requestCode(sentEmail, true)}
            >
              {cooldown > 0 ? `${c.resend} (${cooldown}s)` : c.resend}
            </button>
            <button
              type="button"
              className={linkBtnClass}
              disabled={busy !== 'idle'}
              onClick={() => {
                setStep('email')
                setCode('')
                setError(null)
                setNotice(null)
              }}
            >
              {c.changeEmail}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p id={messageId} role="alert" className={errorClass}>
          {error}
        </p>
      )}
    </div>
  )
}
