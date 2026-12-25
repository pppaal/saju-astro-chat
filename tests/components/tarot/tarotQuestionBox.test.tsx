/**
 * 타로 첫 화면의 질문 칸 — 사주 상담 채팅의 예시("How's my fortune today?")가 아니라
 * 타로 자기 문구가 보여야 한다. 공용 입력창은 진짜를 쓴다.
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, act } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
let locale: 'ko' | 'en' = 'en'
vi.mock('@/i18n/I18nProvider', () => ({
  useI18n: () => ({ locale, t: (_key: string, fallback?: string) => fallback }),
}))
vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
}))
vi.mock('@/components/ui/AppShell', () => ({
  AppShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

import TarotChatScreen from '@/components/tarot/TarotChatScreen'

/** 화면을 열고 글자가 다 쳐질 만큼 기다린 뒤 질문 칸에 보이는 말. */
async function shownText(): Promise<string> {
  render(<TarotChatScreen />)
  await act(async () => vi.advanceTimersByTime(10_000))
  return screen.getByRole<HTMLTextAreaElement>('textbox').placeholder
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('타로 질문 칸', () => {
  it.each([
    ['en', "What's on your mind?"],
    ['ko', '어떤 고민이 있으신가요?'],
  ] as const)('%s', async (lang, text) => {
    locale = lang
    expect(await shownText()).toBe(text)
  })
})
