/**
 * carryDraft — 인앱 브라우저 → 외부 브라우저로 옮길 때 쓰던 질문을 ?draft= 로 싣는다(FX-03).
 *  - 상담사 페이지(운명·궁합)에서만, 저장된 마지막 사용자 질문만, 짧게.
 *  - ?q=(자동 전송)나 이미 draft 가 있으면 건드리지 않는다.
 */
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import {
  CARRY_DRAFT_MAX,
  draftKindForPath,
  pendingQuestion,
  withCarriedDraft,
} from '@/lib/counselor/carryDraft'

function savePending(kind: 'destiny' | 'compat', messages: unknown[], savedAt = Date.now()) {
  localStorage.setItem(`pending_chat:${kind}`, JSON.stringify({ savedAt, payload: { messages } }))
}

const origin = window.location.origin

describe('carryDraft', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => localStorage.clear())

  it('maps only the two counselor pages', () => {
    expect(draftKindForPath('/destiny-counselor')).toBe('destiny')
    expect(draftKindForPath('/destiny-counselor/')).toBe('destiny')
    expect(draftKindForPath('/compatibility/counselor')).toBe('compat')
    expect(draftKindForPath('/compatibility/free')).toBeNull()
    expect(draftKindForPath('/pricing')).toBeNull()
  })

  it('reads the last user question, skipping assistant turns', () => {
    savePending('destiny', [
      { role: 'user', content: 'First question' },
      { role: 'assistant', content: 'An answer' },
      { role: 'user', content: 'Will I find a better job next year?' },
      { role: 'assistant', content: '' },
    ])
    expect(pendingQuestion('destiny')).toBe('Will I find a better job next year?')
    expect(pendingQuestion('compat')).toBe('')
  })

  it('adds draft= to a relative counselor URL and keeps other params', () => {
    savePending('destiny', [{ role: 'user', content: 'Will I find a better job next year?' }])
    const out = withCarriedDraft('/destiny-counselor?birthDate=1990-05-15&lang=en')
    expect(out.startsWith('/destiny-counselor?')).toBe(true)
    const u = new URL(out, origin)
    expect(u.searchParams.get('draft')).toBe('Will I find a better job next year?')
    expect(u.searchParams.get('birthDate')).toBe('1990-05-15')
    expect(u.searchParams.get('lang')).toBe('en')
  })

  it('keeps absolute URLs absolute (compat page)', () => {
    savePending('compat', [{ role: 'user', content: 'Where do we clash?' }])
    const out = withCarriedDraft(`${origin}/compatibility/counselor?persons=abc`)
    expect(out.startsWith(`${origin}/compatibility/counselor?`)).toBe(true)
    expect(new URL(out).searchParams.get('draft')).toBe('Where do we clash?')
  })

  it(`caps the question at ${CARRY_DRAFT_MAX} characters and strips control characters`, () => {
    savePending('destiny', [{ role: 'user', content: `Line one\nline two ${'x'.repeat(400)}` }])
    const draft = new URL(withCarriedDraft('/destiny-counselor'), origin).searchParams.get('draft')
    expect(draft).not.toBeNull()
    expect(draft!.length).toBeLessThanOrEqual(CARRY_DRAFT_MAX)
    expect(draft).not.toMatch(/\n/)
    expect(draft!.startsWith('Line one line two')).toBe(true)
  })

  it('leaves the URL alone with no saved question, on other pages, or when q/draft is already there', () => {
    expect(withCarriedDraft('/destiny-counselor?lang=en')).toBe('/destiny-counselor?lang=en')
    savePending('destiny', [{ role: 'user', content: 'Will I find a better job next year?' }])
    expect(withCarriedDraft('/pricing')).toBe('/pricing')
    expect(withCarriedDraft('/destiny-counselor?q=Hi')).toBe('/destiny-counselor?q=Hi')
    expect(withCarriedDraft('/destiny-counselor?draft=Mine')).toBe('/destiny-counselor?draft=Mine')
    expect(withCarriedDraft('https://example.com/destiny-counselor')).toBe(
      'https://example.com/destiny-counselor'
    )
  })

  it('ignores an expired saved question', () => {
    savePending(
      'destiny',
      [{ role: 'user', content: 'Old question' }],
      Date.now() - 3 * 60 * 60 * 1000
    )
    expect(withCarriedDraft('/destiny-counselor')).toBe('/destiny-counselor')
  })
})
