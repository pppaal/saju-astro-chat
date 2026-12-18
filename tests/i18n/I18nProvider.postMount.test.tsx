/**
 * I18nProvider 의 마운트 직후 갱신(hydrated · dictVersion) — transition 으로 건다.
 *
 * 홈 첫 로드 깜빡임: 루트 셸이 먼저 하이드레이션되고 페이지의 Suspense 경계(loading.tsx)는
 * 페이지 청크가 올 때까지 dehydrated 로 남는다. 그 사이 Provider 의 마운트 effect 가 일반
 * 업데이트로 컨텍스트 값을 바꾸면 React 는 그 경계의 서버 HTML 을 지우고 폴백(loading.tsx)을
 * 띄웠다가 청크가 오면 홈을 새로 그렸다. transition 업데이트는 경계를 버리지 않고, 경계가
 * 하이드레이션된 뒤에 적용된다. 실제 깜빡임은 브라우저(청크 지연)에서만 재현돼 Playwright
 * 프로브로 확인한다 — 여기서는 동작이 그대로인지와, 세 갱신이 transition 안에 있는지를 묶는다.
 *
 *  1. hydrated 는 첫 렌더(서버와 맞춰야 하는 렌더)에서 false, 마운트 뒤 true 가 된다.
 *     사전이 로드되면 번역이 나온다(그 전엔 fallback).
 *  2. 소스 가드: setHydrated(true) 와 두 setDictVersion 갱신이 startTransition 안에 있다.
 */
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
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
