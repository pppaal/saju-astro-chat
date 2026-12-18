/**
 * 재방문자의 저장된 동의 선택 복원 — 페이지를 버리지 않고, 배너도 띄우지 않는다.
 *
 * ConsentProvider 는 루트 레이아웃에서 페이지 Suspense 경계(loading.tsx)보다 위에 있다. 저장된
 * 선택('destinypal-consent')을 마운트 effect 의 일반 업데이트로 복원하면, 페이지 청크가 아직 안
 * 와 dehydrated 인 경계의 서버 HTML 을 React 가 버리고 폴백을 띄웠다(재방문자 홈 깜빡임).
 * 복원은 transition 으로 걸어 경계가 하이드레이션된 뒤에 적용된다. 그동안 status 가 'pending'
 * 으로 남으므로 배너는 저장값을 직접 확인해 재방문자에게 뜨지 않는다.
 *
 *  1. 저장소 helper: 같은 키, 같은 허용값('granted' | 'denied'), 못 읽으면 선택 없음.
 *  2. 배너: 선택이 없는 방문자에게 뜬다. 저장된 선택이 있으면 status 가 아직 'pending' 이어도
 *     뜨지 않는다(한 프레임도). OK / No thanks 는 'granted' / 'denied' 를 저장한다.
 *  3. 분석(GA · Clarity): 'granted' 가 적용되기 전에는 붙지 않는다 — 복원이 미뤄진 동안에도.
 *  4. 하이드레이션 하네스(renderToString + hydrateRoot): 페이지 경계가 코드를 기다리는 동안
 *     복원이 와도 서버 DOM 을 지우지 않고 폴백도 띄우지 않는다. 같은 하네스에서 일반 업데이트로
 *     복원하는 대조 Provider(이전 코드)는 경계를 버린다(하네스 자기 검증).
 *  5. 소스 가드: 복원만 startTransition 안에 있고, grant · deny 는 일반 업데이트다.
 */
import fs from 'node:fs'
import path from 'node:path'
import React, { Suspense, createContext, lazy, useContext, useEffect, useState } from 'react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react'

vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
    locale: 'en',
  }),
}))

vi.mock('@/components/consent/consentBanner.module.css', () => ({
  default: new Proxy({}, { get: (_, prop) => String(prop) }),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('next/script', () => ({
  default: (props: { id?: string; src?: string }) => (
    <div data-testid="script" data-id={props.id ?? ''} data-src={props.src ?? ''} />
  ),
}))

import { ConsentProvider, useConsent } from '@/contexts/ConsentContext'
import {
  CONSENT_STORAGE_KEY,
  readStoredConsent,
  writeStoredConsent,
} from '@/contexts/consentStorage'
import { ConsentBanner } from '@/components/consent/ConsentBanner'
import { GoogleAnalytics } from '@/components/analytics/GoogleAnalytics'
import { MicrosoftClarity } from '@/components/analytics/MicrosoftClarity'

const ROOT = path.resolve(__dirname, '../..')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const bannerEl = (root: ParentNode = document) => root.querySelector('[data-bottom-card="consent"]')
const scriptCount = (root: ParentNode = document) =>
  root.querySelectorAll('[data-testid="script"]').length

/** 배너가 한 번이라도 DOM 에 들어오면 기록한다(한 프레임짜리 깜빡임도 잡는다). */
function watchBanner(target: Node) {
  const added: string[] = []
  const mo = new MutationObserver((records) => {
    for (const r of records) {
      r.addedNodes.forEach((n) => {
        if (
          n instanceof Element &&
          (n.matches('[data-bottom-card="consent"]') ||
            n.querySelector('[data-bottom-card="consent"]'))
        ) {
          added.push('banner added')
        }
      })
    }
  })
  mo.observe(target, { childList: true, subtree: true })
  return { added, stop: () => mo.disconnect() }
}

function StatusProbe() {
  return <span data-testid="status">{useConsent().status}</span>
}

function Analytics() {
  return (
    <>
      <GoogleAnalytics gaId="G-TEST123" />
      <MicrosoftClarity clarityId="abc123" />
    </>
  )
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

describe('consent storage helper', () => {
  it('reads only the two accepted values under the same key', () => {
    expect(CONSENT_STORAGE_KEY).toBe('destinypal-consent')
    expect(readStoredConsent()).toBeNull()
    window.localStorage.setItem('destinypal-consent', 'granted')
    expect(readStoredConsent()).toBe('granted')
    window.localStorage.setItem('destinypal-consent', 'denied')
    expect(readStoredConsent()).toBe('denied')
    window.localStorage.setItem('destinypal-consent', 'pending')
    expect(readStoredConsent()).toBeNull()
    window.localStorage.setItem('destinypal-consent', 'GRANTED')
    expect(readStoredConsent()).toBeNull()
  })

  it('writes the choice under the same key', () => {
    writeStoredConsent('denied')
    expect(window.localStorage.getItem('destinypal-consent')).toBe('denied')
    writeStoredConsent('granted')
    expect(window.localStorage.getItem('destinypal-consent')).toBe('granted')
  })

  it('treats unreadable storage as no stored choice and never throws on write', () => {
    const get = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError')
    })
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })
    try {
      expect(readStoredConsent()).toBeNull()
      expect(() => writeStoredConsent('granted')).not.toThrow()
    } finally {
      get.mockRestore()
      set.mockRestore()
    }
  })
})

describe('ConsentBanner visibility', () => {
  it('a fresh visitor (no stored choice) sees the banner', async () => {
    render(
      <ConsentProvider>
        <ConsentBanner />
      </ConsentProvider>
    )
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
    expect(bannerEl()).not.toBeNull()
  })

  it('an unrecognised stored value counts as no choice — the banner shows', async () => {
    window.localStorage.setItem('destinypal-consent', 'maybe')
    render(
      <ConsentProvider>
        <ConsentBanner />
      </ConsentProvider>
    )
    await waitFor(() => expect(screen.getByRole('dialog')).toBeInTheDocument())
  })

  it.each(['granted', 'denied'] as const)(
    'a returning visitor (%s) never sees the banner, not even for one frame',
    async (stored) => {
      window.localStorage.setItem('destinypal-consent', stored)
      const w = watchBanner(document.body)
      try {
        render(
          <ConsentProvider>
            <ConsentBanner />
            <StatusProbe />
          </ConsentProvider>
        )
        await waitFor(() => expect(screen.getByTestId('status').textContent).toBe(stored))
        await sleep(20)
        expect(bannerEl()).toBeNull()
        expect(w.added).toEqual([])
      } finally {
        w.stop()
      }
    }
  )

  it('OK stores granted and No thanks stores denied; the banner closes', async () => {
    const first = render(
      <ConsentProvider>
        <ConsentBanner />
        <StatusProbe />
      </ConsentProvider>
    )
    fireEvent.click(await screen.findByRole('button', { name: 'OK' }))
    await waitFor(() => expect(window.localStorage.getItem('destinypal-consent')).toBe('granted'))
    expect(screen.getByTestId('status').textContent).toBe('granted')
    expect(screen.queryByRole('dialog')).toBeNull()
    first.unmount()

    window.localStorage.clear()
    render(
      <ConsentProvider>
        <ConsentBanner />
        <StatusProbe />
      </ConsentProvider>
    )
    fireEvent.click(await screen.findByRole('button', { name: 'No thanks' }))
    await waitFor(() => expect(window.localStorage.getItem('destinypal-consent')).toBe('denied'))
    expect(screen.getByTestId('status').textContent).toBe('denied')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('analytics gating with the real provider', () => {
  it('fresh visitor: nothing loads until OK, then GA and Clarity load', async () => {
    render(
      <ConsentProvider>
        <Analytics />
        <ConsentBanner />
      </ConsentProvider>
    )
    await screen.findByRole('dialog')
    expect(scriptCount()).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    // GA: gtag.js + inline config, Clarity: one inline script.
    await waitFor(() => expect(scriptCount()).toBe(3))
  })

  it('fresh visitor who says No thanks: nothing loads', async () => {
    render(
      <ConsentProvider>
        <Analytics />
        <ConsentBanner />
      </ConsentProvider>
    )
    fireEvent.click(await screen.findByRole('button', { name: 'No thanks' }))
    await waitFor(() => expect(window.localStorage.getItem('destinypal-consent')).toBe('denied'))
    await sleep(20)
    expect(scriptCount()).toBe(0)
  })

  it('returning visitor who said no: nothing loads after the restore', async () => {
    window.localStorage.setItem('destinypal-consent', 'denied')
    render(
      <ConsentProvider>
        <Analytics />
        <StatusProbe />
      </ConsentProvider>
    )
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('denied'))
    await sleep(20)
    expect(scriptCount()).toBe(0)
  })

  it('returning visitor who said yes: GA and Clarity load once the restore applies', async () => {
    window.localStorage.setItem('destinypal-consent', 'granted')
    render(
      <ConsentProvider>
        <Analytics />
        <StatusProbe />
      </ConsentProvider>
    )
    await waitFor(() => expect(screen.getByTestId('status').textContent).toBe('granted'))
    expect(scriptCount()).toBe(3)
  })
})

// ---------------------------------------------------------------------------
// 하이드레이션 하네스(tests/i18n/I18nProvider.postMount.test.tsx 와 같은 구성): 서버 HTML
// (renderToString) 위에 hydrateRoot 를 건다. 페이지는 클라이언트에서 lazy 라 resolve 전까지
// Suspense 경계가 dehydrated 로 남는다(페이지 청크가 아직 안 온 상태). Mid 는 Next 의 레이아웃
// 라우터처럼 Provider 와 페이지 경계 사이에서 bail out 하는 컴포넌트다.
type ProviderComponent = React.ComponentType<{ children: React.ReactNode }>

function Mid({ children }: { children: React.ReactNode }) {
  return <section>{children}</section>
}

function ServerPage() {
  return <main data-testid="page">page</main>
}

async function hydrateWithPendingPage(Provider: ProviderComponent, Shell: React.ComponentType) {
  const tree = (Page: React.ComponentType) => (
    <Provider>
      <Shell />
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
        if (
          n instanceof Element &&
          (n.matches('[data-bottom-card="consent"]') ||
            n.querySelector('[data-bottom-card="consent"]'))
        ) {
          events.push('banner shown')
        }
      })
    }
  })
  mo.observe(container, { childList: true, subtree: true })

  let resolvePage!: () => void
  const pagePending = new Promise<void>((r) => (resolvePage = r))
  const LazyPage = lazy(() => pagePending.then(() => ({ default: ServerPage })))
  const root = hydrateRoot(container, tree(LazyPage), { onRecoverableError: () => {} })

  return {
    container,
    serverMain,
    events,
    resolvePage,
    dispose() {
      mo.disconnect()
      root.unmount()
      container.remove()
    },
  }
}

function RealShell() {
  return (
    <header>
      <StatusProbe />
      <Analytics />
      <ConsentBanner />
    </header>
  )
}

describe('ConsentProvider keeps a server-rendered page boundary that is still loading its code', () => {
  let prevActEnv: unknown
  beforeEach(() => {
    // 실제 스케줄러로 돌린다 — act() 는 업데이트를 한꺼번에 비워 하이드레이션 순서를 바꾼다.
    const g = globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown }
    prevActEnv = g.IS_REACT_ACT_ENVIRONMENT
    g.IS_REACT_ACT_ENVIRONMENT = false
  })
  afterEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: unknown }).IS_REACT_ACT_ENVIRONMENT = prevActEnv
  })

  it('control: the old plain restore discards the server HTML and shows the fallback', async () => {
    window.localStorage.setItem('destinypal-consent', 'denied')
    const PlainCtx = createContext<string>('pending')
    function PlainConsentProvider({ children }: { children: React.ReactNode }) {
      const [status, setStatus] = useState('pending')
      useEffect(() => {
        const stored = window.localStorage.getItem('destinypal-consent')
        if (stored === 'granted' || stored === 'denied') setStatus(stored)
      }, [])
      return <PlainCtx.Provider value={status}>{children}</PlainCtx.Provider>
    }
    function Shell() {
      return <header>{useContext(PlainCtx)}</header>
    }

    const h = await hydrateWithPendingPage(PlainConsentProvider, Shell)
    try {
      await waitFor(() => expect(h.events).toContain('fallback shown'))
      expect(h.events).toContain('server page removed')
    } finally {
      h.resolvePage()
      await sleep(0)
      h.dispose()
    }
  })

  it.each(['denied', 'granted'] as const)(
    'returning visitor (%s): the restore waits for the page, no fallback, no banner, no early analytics',
    async (stored) => {
      window.localStorage.setItem('destinypal-consent', stored)
      const h = await hydrateWithPendingPage(ConsentProvider, RealShell)
      const status = () => h.container.querySelector('[data-testid="status"]')?.textContent
      try {
        // 대조 Provider 는 이 안에 경계를 버린다.
        await sleep(100)
        expect(h.events).toEqual([])
        expect(h.container.querySelector('[data-testid="fallback"]')).toBeNull()
        expect(h.container.querySelector('[data-testid="page"]')).toBe(h.serverMain)
        // 복원이 미뤄진 동안 status 는 아직 'pending' — 그래도 배너는 없고 분석도 붙지 않는다.
        expect(status()).toBe('pending')
        expect(bannerEl(h.container)).toBeNull()
        expect(scriptCount(h.container)).toBe(0)

        // 페이지 코드가 오면 경계가 제자리에서 하이드레이션되고 저장된 선택이 적용된다.
        h.resolvePage()
        await waitFor(() => expect(status()).toBe(stored))
        expect(h.events).toEqual([])
        expect(h.container.querySelector('[data-testid="page"]')).toBe(h.serverMain)
        expect(bannerEl(h.container)).toBeNull()
        expect(scriptCount(h.container)).toBe(stored === 'granted' ? 3 : 0)
      } finally {
        h.dispose()
      }
    }
  )

  it('fresh visitor: the banner appears without waiting for the page, and the page is kept', async () => {
    const h = await hydrateWithPendingPage(ConsentProvider, RealShell)
    try {
      await waitFor(() => expect(bannerEl(h.container)).not.toBeNull())
      // 배너의 표시 상태는 배너 자신의 상태라 페이지 경계를 건드리지 않는다.
      expect(h.container.querySelector('[data-testid="fallback"]')).toBeNull()
      expect(h.container.querySelector('[data-testid="page"]')).toBe(h.serverMain)
      expect(h.events).toEqual(['banner shown'])
      expect(scriptCount(h.container)).toBe(0)
    } finally {
      h.resolvePage()
      await sleep(0)
      h.dispose()
    }
  })
})

describe('source guard: only the restore is a transition', () => {
  const ctxSrc = fs.readFileSync(path.join(ROOT, 'src/contexts/ConsentContext.tsx'), 'utf8')
  const bannerSrc = fs.readFileSync(
    path.join(ROOT, 'src/components/consent/ConsentBanner.tsx'),
    'utf8'
  )

  it('the stored-choice restore runs inside startTransition', () => {
    expect(ctxSrc).toMatch(/startTransition\(\(\) => setStatus\(stored\)\)/)
    expect((ctxSrc.match(/startTransition\(/g) ?? []).length).toBe(1)
  })

  it('grant and deny stay plain (urgent) updates', () => {
    expect(ctxSrc).toMatch(/grant: \(\) => setStatus\('granted'\)/)
    expect(ctxSrc).toMatch(/deny: \(\) => setStatus\('denied'\)/)
  })

  it('the banner checks the stored choice itself before showing', () => {
    expect(bannerSrc).toMatch(/readStoredConsent\(\) === null/)
  })
})
