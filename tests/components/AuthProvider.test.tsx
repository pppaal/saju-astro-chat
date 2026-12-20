/**
 * AuthProvider — next-auth 세션 값을 transition 으로 앱에 넘긴다.
 *
 * 느린 네트워크 첫 로드 깜빡임: next-auth SessionProvider 는 마운트 뒤 /api/auth/session 을 받아
 * loading → authenticated/unauthenticated 를 일반(급한) 업데이트로 바꾼다. 그 Provider 가 페이지
 * Suspense 경계(loading.tsx) 위에 있으면, 페이지 청크가 아직 안 와 dehydrated 인 경계의 서버
 * HTML 을 React 가 버리고 폴백을 띄웠다. AuthProvider 는 next-auth SessionProvider 를 앱 옆에
 * 두고, 앱이 읽는 next-auth SessionContext 에는 같은 값을 transition 으로 넘긴다.
 *
 * 여기서는 실제 next-auth/react(전역 mock 해제)를 쓰고 /api/auth/* 와 BroadcastChannel 만
 * 가짜로 둔다.
 *  1. 계약: status 는 'loading'(서버 HTML 도)으로 시작해, 로그인 세션이면 'authenticated' + 세션
 *     객체, null 이면 'unauthenticated'. update() · signIn/signOut(redirect:false) · 다른 탭의
 *     next-auth broadcast · 다른 탭의 'storage' 이벤트(SessionSync) 모두 다시 조회해 반영한다.
 *  2. transition: 세션이 바뀌어 Suspense 안의 소비자가 suspend 해도 이미 보이는 내용을 폴백으로
 *     바꾸지 않는다. 대조로 next-auth SessionProvider 를 바로 감싸면(이전 코드) 폴백이 뜬다.
 *  3. 하이드레이션 하네스(renderToString + hydrateRoot): 페이지 경계가 코드를 기다리는 동안
 *     세션 조회가 끝나도 서버 DOM 을 지우지 않고 폴백도 띄우지 않으며, 페이지가 오면 세션이
 *     적용된다. 이전 구성(SessionProvider 가 앱을 감쌈)은 같은 하네스에서 경계를 버린다.
 */
import React, { Suspense, lazy, use, useLayoutEffect } from 'react'
import { renderToString } from 'react-dom/server'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, render, screen, waitFor, cleanup } from '@testing-library/react'

// tests/setup.ts 의 전역 mock 대신 실제 next-auth/react 를 쓴다.
vi.mock('next-auth/react', async (importOriginal) => await importOriginal())

import { SessionProvider, signIn, signOut, useSession } from 'next-auth/react'
import AuthProvider from '@/components/AuthProvider'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ---------------------------------------------------------------------------
// 가짜 BroadcastChannel — 브라우저처럼 같은 이름의 *다른* 채널 객체에만 비동기로 전달한다.
// next-auth 는 탭 간 동기화(로그인 · 로그아웃 · getSession)를 이 채널로 한다.
type Listener = (event: { data: unknown }) => void
class FakeBroadcastChannel {
  static open = new Set<FakeBroadcastChannel>()
  onmessage: Listener | null = null
  onmessageerror: Listener | null = null
  private listeners = new Set<Listener>()
  constructor(readonly name: string) {
    FakeBroadcastChannel.open.add(this)
  }
  postMessage(data: unknown) {
    for (const ch of FakeBroadcastChannel.open) {
      if (ch === this || ch.name !== this.name) continue
      setTimeout(() => ch.listeners.forEach((l) => l({ data })), 0)
    }
  }
  addEventListener(type: string, l: Listener) {
    if (type === 'message') this.listeners.add(l)
  }
  removeEventListener(_type: string, l: Listener) {
    this.listeners.delete(l)
  }
  close() {
    FakeBroadcastChannel.open.delete(this)
  }
  dispatchEvent() {
    return false
  }
}
vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel)

// ---------------------------------------------------------------------------
// 가짜 /api/auth/* — 세션 쿠키 대신 server.session 이 현재 로그인 상태다.
type FakeSession = { user: { name: string; email: string }; expires: string }
const ADA: FakeSession = {
  user: { name: 'Ada', email: 'ada@example.com' },
  expires: '2099-01-01T00:00:00.000Z',
}
const server = {
  session: null as FakeSession | null,
  calls: [] as Array<{ method: string; path: string; body: unknown }>,
}

function json(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

function installFakeAuthApi() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost:3000')
    const method = (init?.method ?? 'GET').toUpperCase()
    let body: unknown = null
    if (typeof init?.body === 'string') {
      body = init.body.startsWith('{')
        ? JSON.parse(init.body)
        : Object.fromEntries(new URLSearchParams(init.body))
    } else if (init?.body instanceof URLSearchParams) {
      body = Object.fromEntries(init.body)
    }
    server.calls.push({ method, path: url.pathname, body })
    switch (url.pathname) {
      case '/api/auth/session': {
        const data = (body as { data?: { name?: string } } | null)?.data
        if (method === 'POST' && server.session && data?.name) {
          server.session = { ...server.session, user: { ...server.session.user, name: data.name } }
        }
        return json(server.session)
      }
      case '/api/auth/csrf':
        return json({ csrfToken: 'csrf-token' })
      case '/api/auth/providers':
        return json({
          credentials: {
            id: 'credentials',
            name: 'Credentials',
            type: 'credentials',
            signinUrl: '/api/auth/signin/credentials',
            callbackUrl: '/api/auth/callback/credentials',
          },
        })
      case '/api/auth/callback/credentials':
        server.session = ADA
        return json({ url: 'http://localhost:3000/' })
      case '/api/auth/signout':
        server.session = null
        return json({ url: 'http://localhost:3000/' })
      default:
        return new Response('not found', { status: 404 })
    }
  })
  globalThis.fetch = fetchMock as unknown as typeof fetch
  return fetchMock
}

const sessionGets = () =>
  server.calls.filter((c) => c.path === '/api/auth/session' && c.method === 'GET').length

// ---------------------------------------------------------------------------
const latest = { current: null as ReturnType<typeof useSession> | null }
function Probe() {
  const s = useSession()
  // 화면에 쓴 값과 같은 커밋에서 기록한다. useEffect 는 transition 커밋 뒤 늦게 돌아서
  // waitFor 가 새 화면을 본 순간에도 이전(loading) 값이 남아 있을 수 있었다.
  useLayoutEffect(() => {
    latest.current = s
  })
  return <p data-testid="status">{`${s.status}:${s.data?.user?.name ?? '-'}`}</p>
}
const shown = () => screen.getByTestId('status').textContent

beforeEach(() => {
  server.session = null
  server.calls = []
  latest.current = null
  installFakeAuthApi()
  window.localStorage.clear()
  window.sessionStorage.clear()
  window.history.replaceState({}, '', 'http://localhost:3000/')
})

afterEach(() => {
  cleanup()
})

describe('AuthProvider keeps the next-auth session contract', () => {
  it("status starts 'loading' (server HTML too) and becomes 'unauthenticated' for a null session", async () => {
    expect(
      renderToString(
        <AuthProvider>
          <Probe />
        </AuthProvider>
      )
    ).toContain('loading:-')

    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    )
    expect(shown()).toBe('loading:-')
    expect(latest.current?.data).toBeUndefined()
    await waitFor(() => expect(shown()).toBe('unauthenticated:-'))
    expect(latest.current?.data).toBeNull()
    expect(sessionGets()).toBeGreaterThanOrEqual(1)
  })

  it("a signed-in fetch gives 'authenticated' with the session object", async () => {
    server.session = ADA
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    )
    expect(shown()).toBe('loading:-')
    await waitFor(() => expect(shown()).toBe('authenticated:Ada'))
    expect(latest.current?.data).toEqual(ADA)
  })

  it('update() is a no-op while loading, then posts to the session endpoint and applies the result', async () => {
    server.session = ADA
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    )
    // next-auth 와 같다: 첫 조회가 끝나기 전 update() 는 아무것도 하지 않고 undefined.
    await expect(latest.current!.update({ name: 'Early' })).resolves.toBeUndefined()
    await waitFor(() => expect(shown()).toBe('authenticated:Ada'))

    let returned: unknown
    await act(async () => {
      returned = await latest.current!.update({ name: 'Grace' })
    })
    expect(returned).toEqual({ ...ADA, user: { ...ADA.user, name: 'Grace' } })
    await waitFor(() => expect(shown()).toBe('authenticated:Grace'))
    const post = server.calls.find((c) => c.path === '/api/auth/session' && c.method === 'POST')
    expect(post?.body).toEqual({ csrfToken: 'csrf-token', data: { name: 'Grace' } })
  })

  it('signOut / signIn with redirect:false refetch the session and the app follows', async () => {
    server.session = ADA
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    )
    await waitFor(() => expect(shown()).toBe('authenticated:Ada'))

    await act(async () => {
      await signOut({ redirect: false })
    })
    await waitFor(() => expect(shown()).toBe('unauthenticated:-'))

    await act(async () => {
      await signIn('credentials', { redirect: false })
    })
    await waitFor(() => expect(shown()).toBe('authenticated:Ada'))
  })

  it("another tab's next-auth broadcast (sign-out, then sign-in) triggers a refetch", async () => {
    server.session = ADA
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    )
    await waitFor(() => expect(shown()).toBe('authenticated:Ada'))
    // next-auth 자신의 getSession broadcast 로 인한 재조회까지 가라앉힌다.
    await sleep(20)

    const otherTab = new FakeBroadcastChannel('next-auth')
    server.session = null
    const before = sessionGets()
    otherTab.postMessage({ event: 'session', data: { trigger: 'signout' } })
    await waitFor(() => expect(shown()).toBe('unauthenticated:-'))
    expect(sessionGets()).toBeGreaterThan(before)

    server.session = ADA
    otherTab.postMessage({ event: 'session', data: { trigger: 'getSession' } })
    await waitFor(() => expect(shown()).toBe('authenticated:Ada'))
    otherTab.close()
  })

  it("another tab's 'storage' event (SessionSync) triggers a refetch", async () => {
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    )
    await waitFor(() => expect(shown()).toBe('unauthenticated:-'))
    await sleep(20)

    server.session = ADA
    const before = sessionGets()
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'auth:refresh',
        newValue: JSON.stringify({ tabId: 'other-tab', ts: Date.now(), status: 'authenticated' }),
      })
    )
    await waitFor(() => expect(shown()).toBe('authenticated:Ada'), { timeout: 3000 })
    expect(sessionGets()).toBeGreaterThan(before)
  })
})

// ---------------------------------------------------------------------------
// 실제 스케줄러로 돌린다 — act() 는 업데이트를 한꺼번에 비워 transition 과 하이드레이션 순서를
// 바꾼다.
function useRealScheduler() {
  let prevActEnv: unknown
  beforeEach(() => {
    const g = globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown }
    prevActEnv = g.IS_REACT_ACT_ENVIRONMENT
    g.IS_REACT_ACT_ENVIRONMENT = false
  })
  afterEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown }).IS_REACT_ACT_ENVIRONMENT = prevActEnv
  })
}

type ProviderComponent = React.ComponentType<{ children: React.ReactNode }>

// 이전 구성: next-auth SessionProvider 가 앱 전체를 감싼다.
function OldAuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus={false} refetchWhenOffline={false} refetchInterval={0}>
      {children}
    </SessionProvider>
  )
}

const never = new Promise<never>(() => {})

describe('the session update is a transition', () => {
  useRealScheduler()

  async function mountWithSuspender(Provider: ProviderComponent) {
    const renders: string[] = []
    // 세션이 정해지면 suspend 하는 소비자 — 급한 업데이트면 경계가 폴백으로 바뀌고,
    // transition 이면 이미 보이는 내용이 그대로 남는다.
    function Suspender() {
      const { status } = useSession()
      renders.push(status)
      if (status !== 'loading') use(never)
      return <main data-testid="page">page</main>
    }
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)
    root.render(
      <Provider>
        <Suspense fallback={<p data-testid="fallback">loading</p>}>
          <Suspender />
        </Suspense>
      </Provider>
    )
    await waitFor(() => expect(container.querySelector('[data-testid="page"]')).not.toBeNull())
    return {
      container,
      renders,
      page: () => container.querySelector<HTMLElement>('[data-testid="page"]'),
      dispose() {
        root.unmount()
        container.remove()
      },
    }
  }

  it('control: next-auth SessionProvider wrapping the app swaps visible content for the fallback', async () => {
    server.session = ADA
    const h = await mountWithSuspender(OldAuthProvider)
    try {
      await waitFor(() =>
        expect(h.container.querySelector('[data-testid="fallback"]')).not.toBeNull()
      )
      // React 는 숨긴 내용을 display:none 으로 남겨 둔다.
      expect(h.page()?.style.display).toBe('none')
    } finally {
      h.dispose()
    }
  })

  it.each([
    ['signed in', ADA, 'authenticated'],
    ['signed out', null, 'unauthenticated'],
  ] as const)(
    'AuthProvider (%s): the new status is rendered but the visible content is kept',
    async (_label, session, status) => {
      server.session = session
      const h = await mountWithSuspender(AuthProvider)
      try {
        await waitFor(() => expect(h.renders).toContain(status))
        await sleep(50)
        expect(h.container.querySelector('[data-testid="fallback"]')).toBeNull()
        expect(h.page()).not.toBeNull()
        expect(h.page()?.style.display).toBe('')
      } finally {
        h.dispose()
      }
    }
  )
})

// ---------------------------------------------------------------------------
// 하이드레이션 하네스(tests/contexts/ConsentRestore.test.tsx 와 같은 구성): 서버 HTML 위에
// hydrateRoot 를 건다. 페이지는 클라이언트에서 lazy 라 resolve 전까지 Suspense 경계가
// dehydrated 로 남는다(느린 네트워크에서 페이지 청크가 아직 안 온 상태). Mid 는 Next 의 레이아웃
// 라우터처럼 Provider 와 페이지 경계 사이에 있는 컴포넌트다.
function Mid({ children }: { children: React.ReactNode }) {
  return <section>{children}</section>
}

function ServerPage() {
  return <main data-testid="page">page</main>
}

function Header() {
  const { status, data } = useSession()
  return <header data-testid="header">{`${status}:${data?.user?.name ?? '-'}`}</header>
}

async function hydrateWithPendingPage(Provider: ProviderComponent) {
  const tree = (Page: React.ComponentType) => (
    <Provider>
      <Header />
      <Mid>
        <Suspense fallback={<p data-testid="fallback">loading</p>}>
          <Page />
        </Suspense>
      </Mid>
    </Provider>
  )
  const container = document.createElement('div')
  container.innerHTML = renderToString(tree(ServerPage))
  document.body.appendChild(container)
  const serverMain = container.querySelector('[data-testid="page"]')

  const events: string[] = []
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      r.removedNodes.forEach((n) => {
        if (n === serverMain) events.push('server page removed')
      })
      r.addedNodes.forEach((n) => {
        if (n instanceof Element && n.getAttribute('data-testid') === 'fallback') {
          events.push('fallback shown')
        }
      })
    }
  })
  mo.observe(container, { childList: true, subtree: true })

  let resolvePage!: () => void
  const pagePending = new Promise<void>((r) => (resolvePage = r))
  const LazyPage = lazy(() => pagePending.then(() => ({ default: ServerPage })))
  const recoverable: unknown[] = []
  const root = hydrateRoot(container, tree(LazyPage), {
    onRecoverableError: (e) => recoverable.push(e),
  })

  return {
    container,
    serverMain,
    events,
    recoverable,
    resolvePage,
    header: () => container.querySelector('[data-testid="header"]')?.textContent,
    dispose() {
      mo.disconnect()
      root.unmount()
      container.remove()
    },
  }
}

describe('AuthProvider keeps a server-rendered page boundary that is still loading its code', () => {
  useRealScheduler()

  it('control: next-auth SessionProvider wrapping the app discards the server HTML and shows the fallback', async () => {
    const h = await hydrateWithPendingPage(OldAuthProvider)
    try {
      await waitFor(() => expect(h.events).toContain('fallback shown'))
      expect(h.events).toContain('server page removed')
    } finally {
      h.resolvePage()
      await sleep(0)
      h.dispose()
    }
  })

  it.each([
    ['signed out', null, 'unauthenticated:-'],
    ['signed in', ADA, 'authenticated:Ada'],
  ] as const)(
    '%s: the session load waits for the page, no fallback, then applies',
    async (_label, session, expected) => {
      server.session = session
      const h = await hydrateWithPendingPage(AuthProvider)
      try {
        await waitFor(() => expect(sessionGets()).toBeGreaterThanOrEqual(1))
        // 대조 구성은 이 안에 경계를 버린다.
        await sleep(100)
        expect(h.events).toEqual([])
        expect(h.container.querySelector('[data-testid="fallback"]')).toBeNull()
        expect(h.container.querySelector('[data-testid="page"]')).toBe(h.serverMain)
        // 세션 조회는 끝났지만 앱에는 아직 'loading' — 페이지 경계가 하이드레이션된 뒤에 적용된다.
        expect(h.header()).toBe('loading:-')

        h.resolvePage()
        await waitFor(() => expect(h.header()).toBe(expected))
        expect(h.events).toEqual([])
        expect(h.container.querySelector('[data-testid="page"]')).toBe(h.serverMain)
        expect(h.recoverable).toEqual([])
      } finally {
        h.dispose()
      }
    }
  )
})
