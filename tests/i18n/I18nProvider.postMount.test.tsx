/**
 * I18nProvider 의 마운트 직후 갱신(hydrated · dictVersion) — transition 으로 건다.
 *
 * 홈 첫 로드 깜빡임: 루트 셸이 먼저 하이드레이션되고 페이지의 Suspense 경계(loading.tsx)는
 * 페이지 청크가 올 때까지 dehydrated 로 남는다. 그 사이 Provider 의 마운트 effect 가 일반
 * 업데이트로 컨텍스트 값을 바꾸면 React 는 그 경계의 서버 HTML 을 지우고 폴백(loading.tsx)을
 * 띄웠다가 청크가 오면 홈을 새로 그렸다. transition 업데이트는 경계를 버리지 않고, 경계가
 * 하이드레이션된 뒤에 적용된다. 브라우저 전체 흐름은 Playwright 프로브로 확인하고, 여기서는
 * 동작이 그대로인지, 경계를 버리지 않는지, 세 갱신이 transition 안에 있는지를 묶는다.
 *
 *  1. hydrated 는 첫 렌더(서버와 맞춰야 하는 렌더)에서 false, 마운트 뒤 true 가 된다.
 *     사전이 로드되면 번역이 나온다(그 전엔 fallback).
 *  2. 하이드레이션: 서버 HTML 의 Suspense 경계가 아직 코드(lazy)를 기다리는 동안 Provider 의
 *     마운트 갱신이 와도 서버 DOM 을 지우지 않고 폴백도 띄우지 않는다. 같은 하네스에서 일반
 *     업데이트를 거는 대조 Provider 는 경계를 버린다(하네스가 버그를 재현한다는 자기 검증).
 *  3. 소스 가드: setHydrated(true) 와 두 setDictVersion 갱신이 startTransition 안에 있다.
 */
import fs from 'node:fs'
import path from 'node:path'
import React, { Suspense, createContext, lazy, useContext, useEffect, useState } from 'react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'

// 작은 고정 사전 — 사전 로드 전후 문구를 구분할 수 있게.
const emptyDict = { default: {} }
const enCommonMod = { default: { home: { headline: 'Your day, read plainly' } } }

vi.mock('@/i18n/locales/en/common.json', () => enCommonMod)
vi.mock('@/i18n/locales/en/chat.json', () => emptyDict)
vi.mock('@/i18n/locales/en/services.json', () => emptyDict)
vi.mock('@/i18n/locales/en/tarot.json', () => emptyDict)
vi.mock('@/i18n/locales/en/calendar.json', () => emptyDict)
vi.mock('@/i18n/locales/en/compatibility.json', () => emptyDict)
vi.mock('@/i18n/locales/en/destinymap.json', () => emptyDict)
vi.mock('@/i18n/locales/en/features.json', () => emptyDict)
vi.mock('@/i18n/locales/en/misc.json', () => emptyDict)
vi.mock('@/lib/i18n/extensions', () => ({ allExtensions: {} }))

const ROOT = path.resolve(__dirname, '../..')
// 사전 로드 전 t('home.headline') — 키 끝을 사람말로 바꾼 값(toSafeFallbackText).
const BEFORE_DICT = 'Headline'
const AFTER_DICT = 'Your day, read plainly'

beforeEach(() => {
  document.cookie = 'locale=; max-age=0; path=/'
  // Provider 의 모듈 수준 사전 캐시를 테스트마다 비운다.
  vi.resetModules()
})

afterEach(() => {
  cleanup()
})

describe('I18nProvider hydrated flag and dictionary load', () => {
  it('hydrated starts false, becomes true after mount, and translations appear once dicts load', async () => {
    const { I18nProvider, useI18n } = await import('@/i18n/I18nProvider')
    const seen: Array<{ hydrated: boolean; text: string }> = []
    function Probe() {
      const { hydrated, t } = useI18n()
      const text = t('home.headline')
      seen.push({ hydrated, text })
      return (
        <div>
          <span data-testid="hydrated">{String(hydrated)}</span>
          <span data-testid="text">{text}</span>
        </div>
      )
    }
    render(
      <I18nProvider initialLocale="en">
        <Probe />
      </I18nProvider>
    )

    // 첫 렌더(서버와 맞춰야 하는 렌더)는 hydrated=false, 사전 전 문구.
    expect(seen[0]).toEqual({ hydrated: false, text: BEFORE_DICT })
    await waitFor(() => expect(screen.getByTestId('hydrated').textContent).toBe('true'))
    await waitFor(() => expect(screen.getByTestId('text').textContent).toBe(AFTER_DICT))
  })
})

// ---------------------------------------------------------------------------
// 하이드레이션 하네스: 서버 HTML(renderToString) 위에 hydrateRoot 를 건다. 페이지는 클라이언트
// 에서 lazy 라, resolve 전까지 Suspense 경계가 dehydrated 로 남는다(페이지 청크가 아직 안 온
// 상태). Mid 는 Next 의 레이아웃 라우터처럼 Provider 와 페이지 경계 사이에서 bail out 하는
// 컴포넌트 — 이게 있어야 컨텍스트 변경이 dehydrated 경계까지 전파된다(Provider 의 직접 자식인
// 경계는 React 가 따로 건너뛴다).
type ProviderComponent = React.ComponentType<{ children: React.ReactNode }>

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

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

  // 폴백이 한 번이라도 DOM 에 들어오거나 서버 <main> 이 빠지면 기록한다.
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

describe('I18nProvider keeps a server-rendered Suspense boundary that is still loading its code', () => {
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

  it('control: a plain post-mount context update discards the server HTML and shows the fallback', async () => {
    const PlainCtx = createContext({ hydrated: false })
    function PlainProvider({ children }: { children: React.ReactNode }) {
      const [hydrated, setHydrated] = useState(false)
      useEffect(() => {
        setHydrated(true)
      }, [])
      return <PlainCtx.Provider value={{ hydrated }}>{children}</PlainCtx.Provider>
    }
    function Shell() {
      return <header>{String(useContext(PlainCtx).hydrated)}</header>
    }

    const h = await hydrateWithPendingPage(PlainProvider, Shell)
    try {
      await waitFor(() => expect(h.events).toContain('fallback shown'))
      expect(h.events).toContain('server page removed')
      expect(h.container.querySelector('[data-testid="page"]')).toBeNull()
    } finally {
      h.resolvePage()
      await sleep(0)
      h.dispose()
    }
  })

  it('I18nProvider: post-mount updates wait for the boundary, which hydrates in place', async () => {
    const { I18nProvider, useI18n } = await import('@/i18n/I18nProvider')
    function Provider({ children }: { children: React.ReactNode }) {
      return <I18nProvider initialLocale="en">{children}</I18nProvider>
    }
    function Shell() {
      const { hydrated, t } = useI18n()
      return (
        <header>
          <span data-testid="shell-hydrated">{String(hydrated)}</span>
          <span data-testid="shell-text">{t('home.headline')}</span>
        </header>
      )
    }

    const h = await hydrateWithPendingPage(Provider, Shell)
    try {
      // 마운트 갱신(hydrated)과 사전 로드(dictVersion)가 끝날 시간을 준다 — 대조 Provider 는
      // 이 안에 경계를 버린다.
      await sleep(100)
      expect(h.events).toEqual([])
      expect(h.container.querySelector('[data-testid="fallback"]')).toBeNull()
      expect(h.container.querySelector('[data-testid="page"]')).toBe(h.serverMain)

      // 페이지 코드가 도착하면 경계가 제자리에서 하이드레이션되고, 미뤄 둔 갱신이 적용된다.
      h.resolvePage()
      const shellHydrated = () => h.container.querySelector('[data-testid="shell-hydrated"]')
      const shellText = () => h.container.querySelector('[data-testid="shell-text"]')
      await waitFor(() => expect(shellHydrated()?.textContent).toBe('true'))
      await waitFor(() => expect(shellText()?.textContent).toBe(AFTER_DICT))
      expect(h.events).toEqual([])
      expect(h.container.querySelector('[data-testid="page"]')).toBe(h.serverMain)
    } finally {
      h.dispose()
    }
  })
})

describe('I18nProvider source guard: post-mount updates are transitions', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/i18n/I18nProvider.tsx'), 'utf8')
  const count = (re: RegExp) => (src.match(re) ?? []).length

  it('setHydrated(true) runs inside startTransition', () => {
    expect(src).toMatch(/startTransition\(\(\) => setHydrated\(true\)\)/)
    // 다른 곳에서 일반 업데이트로 부르지 않는다.
    expect(count(/setHydrated\(/g)).toBe(count(/startTransition\(\(\) => setHydrated\(/g))
  })

  it('both setDictVersion bumps (initializeDicts and the active-locale load) run inside startTransition', () => {
    expect(count(/startTransition\(\(\) => setDictVersion\(/g)).toBe(2)
    expect(count(/setDictVersion\(/g)).toBe(2)
    expect(src).toMatch(
      /initializeDicts\(\)\.then\(\(\) => startTransition\(\(\) => setDictVersion\(/
    )
  })
})
