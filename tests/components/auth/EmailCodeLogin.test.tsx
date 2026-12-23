/**
 * 이메일 6자리 코드 로그인 UI.
 * - 서버에 'email-code' provider 가 있을 때(getProviders) 로그인 패널에 나타난다.
 *   인앱 브라우저: 이메일이 주 수단(먼저·펼침), 구글 '브라우저로 열기' 안내는 보조, 상단 배너 신호 없음.
 *   일반 브라우저: 구글 아래 "Continue with email" 로 접혀 있다.
 * - 흐름: 이메일 → 코드 요청 → one-time-code 입력(6자리 자동 제출) → signIn('email-code')
 *   → 같은 페이지(callbackUrl, 쿼리 포함)로 복귀. 30초 뒤 재전송. 오류 문구는 계정 유무를 드러내지 않음.
 *
 * getProviders 결과는 패널의 모듈 레벨 캐시라서 "켜짐" 시나리오는 이 파일로 분리한다
 * (꺼짐 시나리오는 GoogleLoginPanel.inapp.test.tsx).
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react'

vi.mock('next-auth/react', () => ({
  signIn: vi.fn(),
  getProviders: vi.fn(async () => ({
    google: { id: 'google', name: 'Google', type: 'oidc' },
    'email-code': { id: 'email-code', name: 'Email code', type: 'credentials' },
  })),
}))

vi.mock('next/link', () => ({
  default: ({ children, ...rest }: { children: React.ReactNode }) => (
    <a {...(rest as React.AnchorHTMLAttributes<HTMLAnchorElement>)}>{children}</a>
  ),
}))

vi.mock('@/i18n/I18nProvider', () => ({
  I18nProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useI18n: () => ({
    locale: 'en',
    setLocale: vi.fn(),
    t: (_key: string, fallback?: string) => fallback ?? _key,
  }),
}))

import { signIn } from 'next-auth/react'
import GoogleLoginPanel from '@/components/auth/GoogleLoginPanel'
import EmailCodeLogin from '@/components/auth/EmailCodeLogin'
import { OLD_LOGIN_LOOK } from '@/components/auth/loginLooks'
import { LOGIN_INTENT_EVENT } from '@/lib/auth/loginIntent'

const INSTAGRAM_IOS_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 321.0.0.0 (iPhone14,5; iOS 17_4; en_US)'
const PLAIN_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'

function setUserAgent(ua: string): () => void {
  const original = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent')
  Object.defineProperty(window.navigator, 'userAgent', { value: ua, configurable: true })
  return () => {
    if (original) Object.defineProperty(window.navigator, 'userAgent', original)
  }
}

const ORIGIN = 'https://app.example.com'
function stubLocation(path: string) {
  const original = Object.getOwnPropertyDescriptor(window, 'location')
  const url = new URL(path, ORIGIN)
  const loc = {
    origin: ORIGIN,
    href: url.href,
    pathname: url.pathname,
    search: url.search,
    assign: vi.fn(),
  }
  Object.defineProperty(window, 'location', { value: loc, configurable: true, writable: true })
  return {
    loc,
    restore: () => {
      if (original) Object.defineProperty(window, 'location', original)
    },
  }
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}

function mockRequestOk() {
  vi.mocked(global.fetch).mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({
      success: true,
      data: { ok: true, cooldownSeconds: 30, expiresInMinutes: 10 },
    }),
  } as Response)
}

describe('GoogleLoginPanel with email-code sign-in on', () => {
  const intents: Event[] = []
  const onIntent = (e: Event) => intents.push(e)
  let restoreUa: () => void = () => {}

  beforeEach(() => {
    cleanup()
    intents.length = 0
    window.addEventListener(LOGIN_INTENT_EVENT, onIntent)
  })
  afterEach(() => {
    cleanup()
    restoreUa()
    window.removeEventListener(LOGIN_INTENT_EVENT, onIntent)
  })

  it('makes email the primary option inside an in-app browser and keeps Google secondary', async () => {
    restoreUa = setUserAgent(INSTAGRAM_IOS_UA)
    act(() => {
      render(<GoogleLoginPanel locale="en" />)
    })
    await flush()

    const emailBox = screen.getByTestId('email-code-login')
    const emailInput = screen.getByLabelText('Email')
    expect(emailInput).toHaveAttribute('type', 'email')
    expect(emailInput).toHaveAttribute('autocomplete', 'email')
    expect(screen.getByText(/you can stay in this app/i)).toBeInTheDocument()

    const google = screen.getByRole('button', { name: 'Continue with Google' })
    const warning = screen.getByTestId('inapp-browser-warning')
    // 순서: 이메일 → 구글 → '브라우저로 열기' 안내(경고가 alert 로 앞을 가로막지 않음)
    expect(emailBox.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(google.compareDocumentPosition(warning) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(warning).not.toHaveAttribute('role', 'alert')
    // 상단 "외부 브라우저로 열기" 배너를 띄우지 않는다(밖으로 나가면 입력해 둔 정보가 사라짐).
    expect(intents).toHaveLength(0)
  })

  it('keeps Google first in a normal browser with email collapsed below it', async () => {
    restoreUa = setUserAgent(PLAIN_SAFARI_UA)
    act(() => {
      render(<GoogleLoginPanel locale="en" />)
    })
    await flush()

    expect(screen.queryByTestId('inapp-browser-warning')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
    const google = screen.getByRole('button', { name: 'Continue with Google' })
    const open = screen.getByTestId('email-code-open')
    expect(open).toHaveTextContent('Continue with email')
    expect(google.compareDocumentPosition(open) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

    fireEvent.click(open)
    expect(screen.getByLabelText('Email')).toBeInTheDocument()
  })

  it('asks for terms consent before sending a code', async () => {
    restoreUa = setUserAgent(INSTAGRAM_IOS_UA)
    vi.mocked(global.fetch).mockClear()
    act(() => {
      render(<GoogleLoginPanel locale="en" />)
    })
    await flush()

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'jane@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await flush()
    expect(global.fetch).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('checkbox'))
    mockRequestOk()
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await flush()
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/email-code/request',
      expect.objectContaining({ method: 'POST' })
    )
  })
})

describe('EmailCodeLogin flow', () => {
  let location: ReturnType<typeof stubLocation>

  function renderFlow(callbackUrl = '/destiny-map/result?name=Jane&q=love', primary = true) {
    const requireConsent = vi.fn(() => true)
    act(() => {
      render(
        <EmailCodeLogin
          locale="en"
          callbackUrl={callbackUrl}
          look={OLD_LOGIN_LOOK.light}
          primary={primary}
          requireConsent={requireConsent}
        />
      )
    })
    if (!primary) fireEvent.click(screen.getByTestId('email-code-open'))
    return { requireConsent }
  }

  async function failVerifyWith(code: string) {
    vi.mocked(signIn).mockResolvedValue({
      ok: true,
      status: 200,
      error: 'CredentialsSignin',
      code,
      url: null,
    } as never)
    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '654321' } })
    await flush()
  }

  async function reachCodeStep(email = ' Jane@Example.com ') {
    mockRequestOk()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await flush()
  }

  beforeEach(() => {
    cleanup()
    vi.mocked(signIn).mockReset()
    vi.mocked(global.fetch).mockReset()
    location = stubLocation('/destiny-map/result?name=Jane&q=love')
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    location.restore()
  })

  it('rejects an obviously invalid email without calling the server', async () => {
    renderFlow()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'jane@' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.')
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('requests a code for the normalized email and shows a one-time-code input', async () => {
    renderFlow()
    await reachCodeStep()

    const [url, init] = vi.mocked(global.fetch).mock.calls[0]
    expect(url).toBe('/api/auth/email-code/request')
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({ email: 'jane@example.com' })

    const codeInput = screen.getByLabelText('6-digit code')
    expect(codeInput).toHaveAttribute('autocomplete', 'one-time-code')
    expect(codeInput).toHaveAttribute('inputmode', 'numeric')
    expect(codeInput).toHaveAttribute('maxlength', '6')
    expect(screen.getByText(/works for 10 minutes/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Resend code \(30s\)/ })).toBeDisabled()
  })

  it('signs in with the code and returns to the same page, query included', async () => {
    renderFlow()
    await reachCodeStep()
    vi.mocked(signIn).mockResolvedValue({
      ok: true,
      status: 200,
      error: undefined,
      code: undefined,
      url: `${ORIGIN}/destiny-map/result?name=Jane&q=love`,
    } as never)

    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '12 34 56' } })
    await flush()

    expect(signIn).toHaveBeenCalledTimes(1)
    expect(signIn).toHaveBeenCalledWith('email-code', {
      email: 'jane@example.com',
      code: '123456',
      redirect: false,
      callbackUrl: '/destiny-map/result?name=Jane&q=love',
    })
    expect(location.loc.assign).toHaveBeenCalledWith(
      `${ORIGIN}/destiny-map/result?name=Jane&q=love`
    )
  })

  it('never follows a cross-origin redirect from the sign-in response', async () => {
    renderFlow('/pricing?pack=standard')
    await reachCodeStep()
    vi.mocked(signIn).mockResolvedValue({
      ok: true,
      status: 200,
      url: 'https://evil.example.net/phish',
    } as never)
    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '123456' } })
    await flush()
    expect(location.loc.assign).toHaveBeenCalledWith(`${ORIGIN}/pricing?pack=standard`)
  })

  it.each([
    ['credentials', "That code didn't work. Check the latest email, or send a new code."],
    ['too_many_attempts', 'Too many tries for this code. Send a new code to continue.'],
    ['rate_limited', 'Too many attempts from this network. Please wait a while and try again.'],
    ['attempts_exhausted', 'Too many tries for this email today. Please try again tomorrow.'],
    ['account_conflict', 'This email belongs to an account that signs in another way'],
    ['mailbox_in_use', 'This inbox already has an account under a different spelling'],
  ])(
    'shows a clear message for %s without revealing whether the account exists',
    async (code, msg) => {
      renderFlow()
      await reachCodeStep()
      vi.mocked(signIn).mockResolvedValue({
        ok: true,
        status: 200,
        error: 'CredentialsSignin',
        code,
        url: null,
      } as never)
      fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '654321' } })
      await flush()
      expect(screen.getByRole('alert')).toHaveTextContent(msg)
      expect(screen.getByLabelText('6-digit code')).toHaveValue('')
      expect(location.loc.assign).not.toHaveBeenCalled()
    }
  )

  it('in an in-app browser, the sign-up limit message points to the browser, not the blocked Google button', async () => {
    renderFlow(undefined, true)
    await reachCodeStep()
    await failVerifyWith('signup_limited')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('open this page in your browser to continue with Google')
  })

  it('in a normal browser, the sign-up limit message offers Google directly', async () => {
    renderFlow(undefined, false)
    await reachCodeStep()
    await failVerifyWith('signup_limited')
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Try again tomorrow or continue with Google.')
    expect(alert).not.toHaveTextContent('open this page in your browser')
  })

  it('says so when the network is rate-limited instead of waiting for a code that is not coming', async () => {
    renderFlow()
    vi.mocked(global.fetch).mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({
        success: false,
        error: { code: 'RATE_LIMITED', message: 'rate_limited' },
      }),
    } as Response)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'jane@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('Too many attempts from this network.')
    // 코드 단계로 넘어가지 않는다("코드를 보냈어요" 안내 없음).
    expect(screen.queryByLabelText('6-digit code')).toBeNull()
    expect(screen.queryByText(/Check jane@example.com/)).toBeNull()
  })

  it('shows a generic message when the sign-in call itself fails', async () => {
    renderFlow()
    await reachCodeStep()
    vi.mocked(signIn).mockRejectedValue(new TypeError('Invalid URL'))
    fireEvent.change(screen.getByLabelText('6-digit code'), { target: { value: '654321' } })
    await flush()
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
  })

  it('lets the visitor resend only after 30 seconds', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    renderFlow()
    mockRequestOk()
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'jane@example.com' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send code' }))
    })
    expect(screen.getByRole('button', { name: /Resend code \(30s\)/ })).toBeDisabled()

    for (let i = 0; i < 29; i++) {
      act(() => {
        vi.advanceTimersByTime(1000)
      })
    }
    expect(screen.getByRole('button', { name: /Resend code \(1s\)/ })).toBeDisabled()
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    const resend = screen.getByRole('button', { name: 'Resend code' })
    expect(resend).toBeEnabled()

    await act(async () => {
      fireEvent.click(resend)
    })
    expect(global.fetch).toHaveBeenCalledTimes(2)
    expect(screen.getByText(/We sent a new code/)).toBeInTheDocument()
  })
})
