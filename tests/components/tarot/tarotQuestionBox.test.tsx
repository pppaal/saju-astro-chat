/**
 * 타로 첫 화면의 질문 칸 — 사주 상담 채팅의 예시("How's my fortune today?")가 아니라
 * 타로 자기 문구가 보여야 한다.
 */
import React from 'react'
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/tarot',
}))
let locale: 'ko' | 'en' = 'en'
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale, t: (_key: string, fallback?: string) => fallback }),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
}))

import TarotChatScreen from '@/components/tarot/TarotChatScreen'

afterEach(() => cleanup())

describe('타로 질문 칸', () => {
  it.each([
    ['en', "What's on your mind?"],
    ['ko', '어떤 고민이 있으신가요?'],
  ] as const)('%s', (lang, text) => {
    locale = lang
    render(<TarotChatScreen />)
    expect(screen.getByRole<HTMLTextAreaElement>('textbox').placeholder).toBe(text)
  })
})
