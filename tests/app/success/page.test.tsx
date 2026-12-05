/**
 * /success — 결제 직후 화면의 팩 이름 줄. 팩 이름은 success.packs.<id> (i18n), 크레딧 수는
 * pricing.ts(SSOT)에서 붙인다. starter(첫 구매 한정 팩)만 라벨이 빠져 있어 키에서 만든
 * 대체 문구가 찍혔다 — 모든 팩이 사전 라벨 + SSOT 크레딧 수로 나오는지 고정한다.
 */
import React from 'react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import { vi, describe, it, expect, beforeEach } from 'vitest'
import { CREDIT_PACKS, type CreditPackType } from '@/lib/config/pricing'

type Dict = Record<string, unknown>
const dicts: Record<'en' | 'ko', Dict> = {
  en: JSON.parse(
    readFileSync(join(process.cwd(), 'src/i18n/locales/en/misc.json'), 'utf8')
  ) as Dict,
  ko: JSON.parse(
    readFileSync(join(process.cwd(), 'src/i18n/locales/ko/misc.json'), 'utf8')
  ) as Dict,
}

const i18n = vi.hoisted(() => ({ locale: 'en' as 'en' | 'ko' }))
const search = vi.hoisted(() => ({ value: '' }))

function lookup(locale: 'en' | 'ko', path: string): string {
  let cur: unknown = dicts[locale]
  for (const k of path.split('.')) {
    if (cur && typeof cur === 'object' && k in (cur as Dict)) cur = (cur as Dict)[k]
    else return `MISSING:${path}`
  }
  return typeof cur === 'string' ? cur : `MISSING:${path}`
}

vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({
    locale: i18n.locale,
    t: (path: string) => lookup(i18n.locale, path),
  }),
}))
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search.value),
}))
vi.mock('next-auth/react', () => ({
  // 게스트 상태 — 폴링은 돌지 않고 처리 중 화면 그대로(팩 이름 줄만 본다).
  useSession: () => ({ data: null, status: 'unauthenticated', update: () => Promise.resolve() }),
}))
vi.mock('@/components/ui/BackButton', () => ({ default: () => null }))

import SuccessPage from '@/app/success/page'

describe('/success pack label', () => {
  beforeEach(() => {
    i18n.locale = 'en'
    search.value = ''
    window.localStorage.clear()
  })

  it('names the starter pack with its SSOT credit count (en)', () => {
    search.value = 'session_id=cs_test_abcdef123456&pack=starter'
    render(<SuccessPage />)
    const credits = CREDIT_PACKS.starter.credits
    expect(screen.getByText(`Starter (${credits} credits)`)).toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/MISSING:/)
  })

  it('names the starter pack in Korean (ko)', () => {
    i18n.locale = 'ko'
    search.value = 'session_id=cs_test_abcdef123456&pack=starter'
    render(<SuccessPage />)
    const credits = CREDIT_PACKS.starter.credits
    expect(screen.getByText(`스타터 (${credits} 크레딧)`)).toBeInTheDocument()
  })

  it('every credit pack gets a dictionary label in both locales', () => {
    for (const locale of ['en', 'ko'] as const) {
      for (const id of Object.keys(CREDIT_PACKS) as CreditPackType[]) {
        i18n.locale = locale
        search.value = `session_id=cs_test_abcdef123456&pack=${id}`
        const { unmount } = render(<SuccessPage />)
        expect(document.body.textContent, `${locale} ${id}`).not.toMatch(/MISSING:/)
        const unit = locale === 'ko' ? '크레딧' : 'credits'
        expect(document.body.textContent).toContain(`(${CREDIT_PACKS[id].credits} ${unit})`)
        unmount()
      }
    }
  })
})
