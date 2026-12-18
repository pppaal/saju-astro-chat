/**
 * 쿠키 배너의 t() fallback 문구 = 영어 사전(en/misc.json consent.*) 값.
 *
 * 첫 방문의 배너는 영어 사전이 아직 로드되는 동안 먼저 뜬다 — 그동안 t() 는 fallback 을
 * 돌려준다. fallback 이 사전과 다르면 배너가 옛 문구('Cookie preferences' / 'Reject' /
 * 'Accept')로 떴다가 곧 현재 문구('Help us improve' / 'No thanks' / 'OK')로 바뀐다.
 * 사전 문구를 바꿀 때 fallback 도 같이 바꾸도록 여기서 묶는다.
 */
import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

// 사전 로드 전 상태: t() 가 fallback 을 그대로 돌려준다(I18nProvider 와 같은 규칙 —
// 사전이 없으면 fallback, fallback 도 없으면 키).
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({
    t: (key: string, fallback?: string) => fallback ?? key,
    locale: 'en',
  }),
}))

vi.mock('@/contexts/ConsentContext', () => ({
  useConsent: () => ({ status: 'pending', grant: vi.fn(), deny: vi.fn() }),
}))

vi.mock('@/components/consent/consentBanner.module.css', () => ({
  default: new Proxy({}, { get: (_, prop) => String(prop) }),
}))

import { ConsentBanner } from '@/components/consent/ConsentBanner'

const ROOT = path.resolve(__dirname, '../../..')
const BANNER_SRC = fs.readFileSync(
  path.join(ROOT, 'src/components/consent/ConsentBanner.tsx'),
  'utf8'
)
const EN_MISC = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'src/i18n/locales/en/misc.json'), 'utf8')
) as { consent: Record<string, string> }
const EN_CONSENT = EN_MISC.consent

afterEach(() => {
  cleanup()
})

describe('ConsentBanner fallback text matches the en dictionary', () => {
  it('the en dictionary has the four banner strings', () => {
    for (const key of ['title', 'description', 'reject', 'accept']) {
      expect(typeof EN_CONSENT[key], `en consent.${key}`).toBe('string')
      expect(EN_CONSENT[key].trim().length, `en consent.${key}`).toBeGreaterThan(0)
    }
  })

  it('every t("consent.*", fallback) in the source equals the en value when one exists', () => {
    const calls = [
      ...BANNER_SRC.matchAll(/\bt\(\s*'consent\.([A-Za-z0-9_]+)'\s*,\s*(['"`])([\s\S]*?)\2\s*\)/g),
    ]
    const keys = calls.map(([, key]) => key)
    // 네 문구 모두 fallback 을 가진 t() 로 불려야 이 비교가 의미가 있다.
    expect(keys).toEqual(expect.arrayContaining(['title', 'description', 'reject', 'accept']))
    for (const [, key, , fallback] of calls) {
      const enValue = EN_CONSENT[key]
      if (typeof enValue === 'string') {
        expect(fallback, `consent.${key} fallback`).toBe(enValue)
      }
    }
  })

  it('renders the en copy before the dictionary has loaded', () => {
    render(<ConsentBanner />)

    expect(document.getElementById('consent-banner-title')?.textContent).toBe(EN_CONSENT.title)
    // 설명 문단 = 설명 + 공백 + 개인정보 처리방침 링크
    const desc = document.getElementById('consent-banner-desc')?.textContent ?? ''
    expect(desc.startsWith(`${EN_CONSENT.description} `)).toBe(true)
    expect(screen.getByRole('button', { name: EN_CONSENT.reject })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: EN_CONSENT.accept })).toBeInTheDocument()

    // 옛 fallback 문구는 더 이상 나오지 않는다.
    const text = document.body.textContent ?? ''
    expect(text).not.toContain('Cookie preferences')
    expect(screen.queryByRole('button', { name: 'Reject' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Accept' })).toBeNull()
  })
})
