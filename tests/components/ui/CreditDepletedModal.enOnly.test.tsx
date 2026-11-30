/**
 * 크레딧 소진 모달(CreditDepletedModal) — 영어 사이트에서 한글이 새지 않는다(S0a, owner decision 20).
 *
 * 예전엔 credits.* 키가 사전에 아예 없어서, 영어 방문자도 t() 의 한국어 폴백
 * ("크레딧이 소진되었습니다" · "나중에" …)을 그대로 봤다. 지금은
 *  - credits.* · common.later/close 가 ko/en 쌍으로 사전에 있고(misc.json · common.json),
 *  - 사전이 아직 안 왔을 때의 폴백(t 의 두 번째 인자)도 영어다.
 * 결제 흐름 자체(스타터 원클릭 · /pricing 이동 · 반환 URL)는 이 테스트 밖이며 바뀌지 않았다.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, waitFor, cleanup, act } from '@testing-library/react'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import React from 'react'

import enCommon from '@/i18n/locales/en/common.json'
import enMisc from '@/i18n/locales/en/misc.json'
import koCommon from '@/i18n/locales/ko/common.json'
import koMisc from '@/i18n/locales/ko/misc.json'
import { CREDIT_PACKS } from '@/lib/config/pricing'

// 폴백만 쓰는 모드 — 사전이 아직 안 온 첫 렌더와 같다(t 가 두 번째 인자를 돌려준다).
const mode = vi.hoisted(() => ({ fallbackOnly: false }))
vi.mock('@/i18n/I18nProvider', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/i18n/I18nProvider')>()
  return {
    ...actual,
    useI18n: () => {
      const ctx = actual.useI18n()
      if (!mode.fallbackOnly) return ctx
      return { ...ctx, t: (_key: string, fallback?: string) => fallback ?? '' }
    },
  }
})
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/destiny-counselor',
}))

import CreditDepletedModal from '@/components/ui/CreditDepletedModal'
import { I18nProvider, useI18n } from '@/i18n/I18nProvider'

const HANGUL = /[가-힣ㄱ-ㆎ]/
const STARTER = CREDIT_PACKS.starter

type Eligibility = 'eligible' | 'not-eligible'

function stubEligibility(kind: Eligibility) {
  const pack =
    kind === 'eligible'
      ? {
          id: STARTER.id,
          credits: STARTER.credits,
          currency: 'USD',
          amount: STARTER.pricing.usd,
          krw: STARTER.pricing.krw,
          usd: STARTER.pricing.usd,
        }
      : null
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('/api/me/starter-eligibility')) {
        return new Response(JSON.stringify({ success: true, data: { eligible: !!pack, pack } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response('{}', { status: 404 })
    })
  )
}

/** 영어 사전이 로드됐는지 — credits.purchase 가 사전 값으로 풀리면 준비 완료. */
function DictReady() {
  const { t } = useI18n()
  return <span data-testid="dict-ready">{t('credits.purchase', '__not_loaded__')}</span>
}

function visibleTextAndLabels(): string {
  const dialog = screen.getByRole('dialog')
  const labels = Array.from(dialog.querySelectorAll('[aria-label]')).map(
    (el) => el.getAttribute('aria-label') ?? ''
  )
  return [dialog.textContent ?? '', ...labels].join(' ')
}

async function renderModal(props: { type?: 'depleted' | 'low'; remainingCredits?: number }) {
  render(
    <I18nProvider initialLocale="en">
      <DictReady />
      <CreditDepletedModal isOpen onClose={() => {}} {...props} />
    </I18nProvider>
  )
  await screen.findByRole('dialog')
}

beforeEach(() => {
  mode.fallbackOnly = false
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('CreditDepletedModal — English dictionary (KO disabled)', () => {
  async function waitDict() {
    await waitFor(() => expect(screen.getByTestId('dict-ready').textContent).toBe('Buy credits'))
  }

  it('depleted, no starter offer: English copy only', async () => {
    stubEligibility('not-eligible')
    await renderModal({ type: 'depleted', remainingCredits: 0 })
    await waitDict()

    const text = visibleTextAndLabels()
    expect(screen.getByRole('heading', { name: "You're out of credits" })).toBeInTheDocument()
    expect(text).toContain('Credits left')
    expect(text).toContain('0credits')
    expect(screen.getByRole('button', { name: /Buy credits/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Later' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    expect(HANGUL.test(text)).toBe(false)
  })

  it('depleted with the starter offer: badge, pack size and CTA in English', async () => {
    stubEligibility('eligible')
    await renderModal({ type: 'depleted', remainingCredits: 0 })
    await waitDict()
    await screen.findByText('First purchase only')

    const text = visibleTextAndLabels()
    expect(text).toContain('Starter pack')
    expect(text).toContain(`${STARTER.credits} credits`)
    expect(
      screen.getByRole('button', { name: `$${STARTER.pricing.usd.toFixed(2)} Start now` })
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /See all packs/ })).toBeInTheDocument()
    expect(HANGUL.test(text)).toBe(false)
  })

  it('low balance: the count is filled in and the unit is singular for 1', async () => {
    stubEligibility('not-eligible')
    await renderModal({ type: 'low', remainingCredits: 1 })
    await waitDict()

    const text = visibleTextAndLabels()
    expect(
      screen.getByRole('heading', { name: "You're running low on credits" })
    ).toBeInTheDocument()
    expect(text).toContain('You have 1 left.')
    expect(text).not.toContain('{count}')
    expect(text).toContain('1credit')
    expect(text).not.toContain('1credits')
    expect(HANGUL.test(text)).toBe(false)
  })
})

describe('CreditDepletedModal — fallbacks before the dictionary arrives', () => {
  it.each([
    ['depleted', 0, 'eligible'],
    ['depleted', 0, 'not-eligible'],
    ['low', 2, 'not-eligible'],
  ] as const)('%s (%i left, %s) renders no Hangul', async (type, remainingCredits, kind) => {
    mode.fallbackOnly = true
    stubEligibility(kind)
    await renderModal({ type, remainingCredits })
    if (kind === 'eligible') await screen.findByText('First purchase only')
    await act(async () => {})

    const text = visibleTextAndLabels()
    expect(text).not.toContain('{count}')
    expect(HANGUL.test(text)).toBe(false)
  })
})

describe('CreditDepletedModal — every key it reads is a ko/en pair', () => {
  const source = readFileSync(
    resolve(process.cwd(), 'src/components/ui/CreditDepletedModal.tsx'),
    'utf8'
  )
  const keys = [...new Set([...source.matchAll(/\bt\(\s*'([^']+)'/g)].map((m) => m[1]))]

  const merge = (...dicts: Record<string, unknown>[]) => {
    const out: Record<string, unknown> = {}
    for (const d of dicts) {
      for (const [k, v] of Object.entries(d)) {
        const prev = out[k]
        out[k] =
          prev && typeof prev === 'object' && v && typeof v === 'object'
            ? { ...(prev as object), ...(v as object) }
            : v
      }
    }
    return out
  }
  const lookup = (dict: Record<string, unknown>, path: string): unknown =>
    path
      .split('.')
      .reduce<unknown>(
        (cur, k) =>
          cur && typeof cur === 'object' ? (cur as Record<string, unknown>)[k] : undefined,
        dict
      )
  // 모달이 읽는 네임스페이스(common · credits)만 합친다 — common 은 두 파일에 걸쳐 있다.
  const en = merge(enCommon, enMisc)
  const ko = merge(koCommon, koMisc)

  it('reads the expected keys', () => {
    expect(keys).toEqual(
      expect.arrayContaining([
        'credits.depleted.title',
        'credits.low.description',
        'credits.starter.meta',
        'common.later',
        'common.close',
      ])
    )
  })

  it.each(keys)('%s exists in en (no Hangul) and ko', (key) => {
    const enValue = lookup(en, key)
    const koValue = lookup(ko, key)
    expect(typeof enValue).toBe('string')
    expect(typeof koValue).toBe('string')
    expect(HANGUL.test(enValue as string)).toBe(false)
  })

  it('placeholders match between en and ko', () => {
    for (const key of keys) {
      const enValue = String(lookup(en, key))
      const koValue = String(lookup(ko, key))
      expect(enValue.includes('{count}'), key).toBe(koValue.includes('{count}'))
    }
  })
})
