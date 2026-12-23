/**
 * 영어 전용(owner decision 20, KO_ENABLED=false 기본값) — 클라이언트 UI 쪽 회귀.
 *
 * - I18nProvider 는 영어 전용 중 locale 쿠키 · localStorage 를 쓰지도 덮어쓰지도 않는다.
 *   (locale=en 을 심으면 KO 를 다시 켰을 때 그 방문자가 영어에 묶인다 — proxy 와 같은 규칙.)
 * - 전역 크레딧 모달(CreditDepletedModal)은 한국어를 한 글자도 내보내지 않는다. 예전엔
 *   t(key, '<한국어 fallback>') 의 key 가 EN 사전에 없어 fallback 한국어가 그대로 나갔다.
 * - 크레딧 모달·보상 모달·상담 사이드바가 쓰는 t() key 는 en/ko 사전 둘 다에 있다
 *   (ko 에 없으면 KO 재활성화 때 EN 사전으로 떨어져 한국어 사용자에게 영어가 나간다).
 */

import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { CREDIT_PACKS } from '@/lib/config/pricing'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}))

const HANGUL = /[가-힣]/
const ROOT = path.resolve(__dirname, '../..')

function clearLocaleCookie() {
  document.cookie = 'locale=; max-age=0; path=/'
}

beforeEach(() => {
  clearLocaleCookie()
  try {
    localStorage.removeItem('locale')
  } catch {}
})

afterEach(() => {
  cleanup()
  clearLocaleCookie()
})

describe('I18nProvider — EN-only never persists a locale', () => {
  it('keeps a legacy locale=ko cookie as-is and writes neither locale=en nor localStorage', async () => {
    document.cookie = 'locale=ko; path=/'
    const { I18nProvider, useI18n } = await import('@/i18n/I18nProvider')
    function Probe() {
      const { locale } = useI18n()
      return <span data-testid="locale">{locale}</span>
    }
    render(
      <I18nProvider initialLocale="ko">
        <Probe />
      </I18nProvider>
    )
    await waitFor(() => expect(screen.getByTestId('locale').textContent).toBe('en'))
    // effects ran (html lang synced) — persistence would have happened by now
    await waitFor(() => expect(document.documentElement.lang).toBe('en'))
    expect(document.cookie).toMatch(/(?:^|;\s*)locale=ko(?:;|$)/)
    expect(document.cookie).not.toMatch(/(?:^|;\s*)locale=en(?:;|$)/)
    expect(localStorage.getItem('locale')).toBeNull()
  })

  it('writes no locale cookie for a first-time visitor', async () => {
    const { I18nProvider, useI18n } = await import('@/i18n/I18nProvider')
    function Probe() {
      const { locale } = useI18n()
      return <span data-testid="locale">{locale}</span>
    }
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>
    )
    await waitFor(() => expect(document.documentElement.lang).toBe('en'))
    expect(document.cookie).not.toMatch(/(?:^|;\s*)locale=/)
    expect(localStorage.getItem('locale')).toBeNull()
  })
})

describe('CreditDepletedModal — no Korean under the default switch', () => {
  const starter = CREDIT_PACKS.starter

  async function renderModal(
    props: { type: 'depleted' | 'low'; requiredCredits?: number; remainingCredits: number },
    eligible: boolean
  ) {
    ;(global.fetch as ReturnType<typeof vi.fn>).mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          eligible,
          pack: eligible
            ? { credits: starter.credits, krw: starter.pricing.krw, usd: starter.pricing.usd }
            : null,
        },
      }),
    })
    const { I18nProvider, useI18n } = await import('@/i18n/I18nProvider')
    const { default: CreditDepletedModal } = await import('@/components/ui/CreditDepletedModal')
    // 사전 로드 확인용 — fallback 없이 부르면 사전 전엔 키를 사람말로 바꾼 'Title' 이 나온다.
    function DictReady() {
      const { t } = useI18n()
      return <span data-testid="dict">{t('credits.depleted.title')}</span>
    }
    render(
      <I18nProvider initialLocale="ko">
        <DictReady />
        <CreditDepletedModal isOpen onClose={() => {}} {...props} />
      </I18nProvider>
    )
    await waitFor(() => expect(screen.getByTestId('dict').textContent).toBe('Not enough credits'))
  }

  it('depleted modal with the starter offer', async () => {
    await renderModal({ type: 'depleted', requiredCredits: 1, remainingCredits: 0 }, true)
    await waitFor(() => expect(document.body.textContent).toContain('Starter pack'))
    const text = document.body.textContent ?? ''
    expect(text).toContain("You're out of credits")
    expect(text).toContain('See all packs')
    expect(text).toContain('Later')
    expect(text).toContain(`${starter.credits} credits`)
    expect(text).not.toMatch(HANGUL)
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('low-credit modal without the starter offer', async () => {
    await renderModal({ type: 'low', remainingCredits: 3 }, false)
    await waitFor(() => expect(document.body.textContent).toContain('You have 3 credits left'))
    const text = document.body.textContent ?? ''
    expect(text).toContain('You can keep going with what you have')
    expect(text).toContain('Buy credits')
    expect(text).not.toMatch(HANGUL)
    expect(text).not.toContain('{count}')
    expect(text).not.toContain('⚠')
  })

  // '무료 질문 1개 남음' 안내가 여는 모드 — 단수형, 막힌 것처럼 말하지 않는다.
  it('low-credit modal with exactly 1 credit left: singular, calm, no warning icon', async () => {
    await renderModal({ type: 'low', remainingCredits: 1 }, true)
    await waitFor(() => expect(document.body.textContent).toContain('You have 1 credit left'))
    const text = document.body.textContent ?? ''
    expect(text).not.toContain('1 credits')
    // 잔액 표시의 단위도 단수(숫자와 단위가 붙은 span 이라 textContent 에선 '1credit').
    expect(text).toContain('1credit')
    expect(text).not.toContain('1credits')
    expect(text).not.toMatch(/running low|top up to keep/i)
    expect(text).not.toContain('⚠')
    expect(text).not.toMatch(HANGUL)
  })
})

describe('credit modals + counselor sidebar — every t() key exists in en and ko', () => {
  const FILES = [
    'common',
    'chat',
    'services',
    'tarot',
    'calendar',
    'compatibility',
    'destinymap',
    'features',
    'misc',
  ]
  type Dict = Record<string, unknown>
  function deepMerge(target: Dict, source: Dict): Dict {
    for (const k of Object.keys(source)) {
      const t = target[k]
      const s = source[k]
      if (
        t &&
        typeof t === 'object' &&
        !Array.isArray(t) &&
        s &&
        typeof s === 'object' &&
        !Array.isArray(s)
      ) {
        target[k] = deepMerge({ ...(t as Dict) }, s as Dict)
      } else {
        target[k] = s
      }
    }
    return target
  }
  function loadDict(locale: 'en' | 'ko'): Dict {
    return FILES.reduce<Dict>(
      (acc, f) =>
        deepMerge(
          acc,
          JSON.parse(
            fs.readFileSync(path.join(ROOT, `src/i18n/locales/${locale}/${f}.json`), 'utf8')
          ) as Dict
        ),
      {}
    )
  }
  function lookup(dict: Dict, key: string): unknown {
    let cur: unknown = dict
    for (const part of key.split('.')) {
      if (cur && typeof cur === 'object' && part in (cur as Dict)) cur = (cur as Dict)[part]
      else return undefined
    }
    return cur
  }

  const en = loadDict('en')
  const ko = loadDict('ko')
  const COMPONENTS = [
    'src/components/ui/CreditDepletedModal.tsx',
    'src/components/ui/CreditRewardModal.tsx',
    'src/components/destiny-map/CounselorSidebar.tsx',
  ]

  for (const file of COMPONENTS) {
    it(`${path.basename(file)}: t() keys resolve in both dictionaries, fallbacks are not Korean`, () => {
      const src = fs.readFileSync(path.join(ROOT, file), 'utf8')
      const calls = [...src.matchAll(/\bt\(\s*'([A-Za-z0-9_.]+)'\s*(?:,\s*(['"`])([\s\S]*?)\2)?/g)]
      expect(calls.length).toBeGreaterThan(0)
      for (const [, key, , fallback] of calls) {
        if (fallback !== undefined) expect(fallback, `${file} ${key} fallback`).not.toMatch(HANGUL)
        // 한국어 fallback 을 쓰던 키들 — 사전 양쪽에 있어야 한다
        if (
          key.startsWith('credits.') ||
          key === 'common.later' ||
          key === 'common.close' ||
          key === 'destinyMap.counselor.noPastChats'
        ) {
          expect(typeof lookup(en, key), `en ${key}`).toBe('string')
          expect(typeof lookup(ko, key), `ko ${key}`).toBe('string')
          expect(lookup(en, key) as string, `en ${key}`).not.toMatch(HANGUL)
        }
      }
    })
  }
})
